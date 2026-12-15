import type { GameState } from "@/core/types";
import { useEffect, useRef, useState } from 'react';
import { MACHINES, machineDamage, machineRange } from '@/data/machines';
import { combatOf } from '@/systems/gear';
import { useUiStore } from '@/store/uiStore';
import { BaseScene } from '@/game/baseScene';
import { useActions, useGame } from '@/store/gameStore';
import { plotStatus } from '@/systems/farming';
import { STATUS_LABEL, machineViews } from '@/systems/machines';
import { fenceMax, isNightAt, nightActive, nightActiveBy } from '@/systems/clock';
import { BALANCE, nightPlan } from '@/core/balance';

/** Bản đồ căn cứ vẽ bằng Canvas. Bấm (Pointer Events) vào quái để tấn công. */
export function BaseCanvas({ onSlot, guideSlot = false }: { onSlot?: (slot: number) => void; guideSlot?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BaseScene | null>(null);
  const plots = useGame((g) => g.plots);
  const day = useGame((g) => g.day);
  const cycleT = useGame((g) => g.cycle.t);
  const active = useGame((g) => nightActive(g.cycle.night));
  const night = useGame((g) => g.cycle.night);
  const attacking = useGame((g) => !!g.cycle.night?.attacking);
  const fenceHp = useGame((g) => g.fenceHp);
  const fenceCap = useGame(fenceMax);
  const full = useGame((g) => g); // đã render lại mỗi giây theo đồng hồ; cần để tính vũ khí thực (nâng cấp, bộ)
  const look = useGame((g) => g.cosmetics.equipped);
  const machines = useGame((g) => g.machines);
  const buildings = useGame((g) => g.buildings);
  const act = useActions();
  const [sel, setSel] = useState<number | null>(null);

  if (!scene.current) scene.current = new BaseScene();
  // Dữ liệu game đưa vào cảnh mỗi lần render; không cần khởi động lại vòng lặp.
  scene.current.plots = plots.map((p) => plotStatus(p).status);
  scene.current.weapon = combatOf(full).weapon;
  scene.current.buildings = buildings;
  scene.current.onBuilding = () => useUiStore.getState().setBaseSub('bld');
  scene.current.day = day;
  scene.current.setClock(cycleT);
  scene.current.nightActive = active;
  scene.current.attacking = attacking;
  scene.current.fenceHp = fenceHp;
  scene.current.fenceMax = fenceCap;
  scene.current.onKill = act.killReward;
  scene.current.onEngage = act.engage;
  scene.current.onNightHit = act.hitNight;
  scene.current.open = machines.open;
  scene.current.nightBy = nightActiveBy(night);
  scene.current.forecast = !isNightAt(cycleT) && BALANCE.cycle.daySec - cycleT <= BALANCE.night.dirs.forecastSec ? nightPlan(day) : null;
  scene.current.machines = machineViews({ machines, buildings } as GameState);
  scene.current.onSlot = onSlot ?? null;
  scene.current.guideSlot = guideSlot;
  scene.current.onSelect = setSel;
  scene.current.setLook(look.character, look.base);

  useEffect(() => {
    const canvas = cv.current!, box = wrap.current!, s = scene.current!;
    const ctx = canvas.getContext('2d')!;
    const fit = () => {
      const r = box.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      s.resize(r.width, r.height, dpr);
    };
    fit();
    // Mỗi giây: ghi tiêu hao đạn/nhiên liệu vào save và hoàn tất nâng cấp đã đủ giờ.
    const sync = setInterval(() => act.tickMachines(s.takeUsage()), 1000);
    const ro = new ResizeObserver(fit);
    ro.observe(box);

    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      if (!useUiStore.getState().tutorialOpen) s.update((now - last) / 1000); // hướng dẫn: quái đứng yên
      last = now;
      s.draw(ctx);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const noGesture = (e: Event) => e.preventDefault(); // Safari iOS: chặn pinch-zoom
    document.addEventListener('gesturestart', noGesture);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(sync);
      ro.disconnect();
      document.removeEventListener('gesturestart', noGesture);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    scene.current!.pointerDown(e.clientX - r.left, e.clientY - r.top);
  };

  const view = sel === null || !machines.open.includes(sel) ? undefined : scene.current.machines.find((v) => v.m.slot === sel);
  const info = (() => {
    if (!view) return null;
    const { m, status } = view, d = MACHINES[m.kind];
    return (
      <div className="canvas-hint" style={{ left: 8, right: 8, bottom: 22, background: '#000c', padding: '6px 8px', borderRadius: 8, fontSize: 12, lineHeight: 1.4 }}>
        <b>{d.icon} {d.name} · Cấp {m.level}</b> — {STATUS_LABEL[status]}<br />
        {d.damage > 0 && <>Sát thương {machineDamage(d, m.level)} · Tầm {Math.round(machineRange(d, m.level))} · {d.interval}s/phát<br /></>}
        {d.supply && <>{d.supply.resource === 'ammo' ? '🟡 Đạn' : '⛽ Nhiên liệu'}: {Math.floor(m.supply)}/{d.supply.cap}</>}
        {d.needsPower && <>Cần điện: {status === 'nopower' ? 'THIẾU ĐIỆN' : 'đủ'}</>}
      </div>
    );
  })();

  return (
    <div className="base-canvas" ref={wrap}>
      {info}
      <canvas ref={cv} onPointerDown={onPointerDown} />
      <div className="canvas-hint">{isNightAt(cycleT) ? '🌙 Đêm: chạm quái để đánh · máy móc tự bắn' : '☀️ Chạm zombie để đánh (tốn ⚡1) · chạm ô ✅ để đặt máy'}</div>
    </div>
  );
}
