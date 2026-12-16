import type { GameState } from "@/core/types";
import { useEffect, useRef, useState } from 'react';
import { MACHINES, machineDamage, machineRange, machineUpgradeCost, machineUpgradeGold } from '@/data/machines';
import { combatOf, outfitOf } from '@/systems/gear';
import { appearanceOf } from '@/systems/appearance';
import { useUiStore } from '@/store/uiStore';
import { BaseScene } from '@/game/baseScene';
import { useActions, useGame } from '@/store/gameStore';
import { plotStatus } from '@/systems/farming';
import { STATUS_LABEL, machineViews } from '@/systems/machines';
import { fenceSideMax, isNightAt, nightActive, nightActiveBy, repairCost } from '@/systems/clock';
import { BALANCE, nightPlan } from '@/core/balance';
import { hasResources } from '@/core/stateUtils';
import { CostList } from './CostList';
import { getDpr, localSize, mapClientPoint } from '../format';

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
  const fenceSides = useGame((g) => g.fenceSides);
  const sideCap = useGame(fenceSideMax);
  const gold = useGame((g) => g.gold);
  const full = useGame((g) => g); // đã render lại mỗi giây theo đồng hồ; cần để tính vũ khí thực (nâng cấp, bộ)
  const look = useGame((g) => g.cosmetics.equipped);
  const charId = useGame((g) => g.equippedCharacter);
  const outfitId = useGame((g) => g.equippedOutfit);
  const fenceSkin = useGame((g) => g.equippedFenceSkin);
  const houseSkin = useGame((g) => g.equippedHouseSkin);
  const fenceLv = useGame((g) => g.fenceLv);
  const houseLv = useGame((g) => g.houseLv);
  const machines = useGame((g) => g.machines);
  const buildings = useGame((g) => g.buildings);
  const act = useActions();
  const [sel, setSel] = useState<number | null>(null);
  const [near, setNear] = useState<{ side: number | null; plot: number | null }>({ side: null, plot: null });

  if (!scene.current) scene.current = new BaseScene();
  // Dữ liệu game đưa vào cảnh mỗi lần render; không cần khởi động lại vòng lặp.
  scene.current.plots = plots.map((p) => plotStatus(p).status);
  const cbt = combatOf(full);
  scene.current.weapon = cbt.weapon;
  scene.current.moveBonus = cbt.move;
  scene.current.outfit = outfitOf(full);
  scene.current.hero = appearanceOf(full);
  scene.current.buildings = buildings;
  scene.current.onBuilding = () => useUiStore.getState().setBaseSub('bld');
  scene.current.day = day;
  scene.current.setClock(cycleT);
  scene.current.nightActive = active;
  scene.current.attacking = attacking;
  scene.current.fenceSides = fenceSides;
  scene.current.sideMax = sideCap;
  scene.current.onNear = setNear;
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
  scene.current.fenceLv = fenceLv;
  scene.current.houseLv = houseLv;
  scene.current.setLook(charId, look.base, fenceSkin, houseSkin, outfitId);

  useEffect(() => {
    const canvas = cv.current!, box = wrap.current!, s = scene.current!;
    const ctx = canvas.getContext('2d')!;
    const fit = () => {
      const r = localSize(box);
      const dpr = getDpr();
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
    // Ẩn tab: dừng vòng lặp (đồng hồ game vẫn chạy ở store); hiện lại: chạy tiếp, không giật dt.
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (document.hidden) { held.clear(); s.setMove(0, 0); return; }
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    document.addEventListener('visibilitychange', onVis);

    // Bàn phím: WASD / mũi tên. Bỏ qua khi đang gõ chữ hoặc có phím tắt hệ thống.
    const held = new Set<string>();
    const dirKey: Record<string, string> = { w: 'u', arrowup: 'u', s: 'd', arrowdown: 'd', a: 'l', arrowleft: 'l', d: 'r', arrowright: 'r' };
    const push = () => s.setMove((held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0), (held.has('d') ? 1 : 0) - (held.has('u') ? 1 : 0));
    const onKey = (e: KeyboardEvent) => {
      const d = dirKey[e.key.toLowerCase()];
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (!d || e.ctrlKey || e.metaKey || e.altKey || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      e.preventDefault();
      if (e.type === 'keydown') held.add(d); else held.delete(d);
      push();
    };
    const onBlur = () => { held.clear(); push(); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    window.addEventListener('blur', onBlur);

    const noGesture = (e: Event) => e.preventDefault(); // Safari iOS: chặn pinch-zoom
    document.addEventListener('gesturestart', noGesture);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      window.removeEventListener('blur', onBlur);
      clearInterval(sync);
      ro.disconnect();
      document.removeEventListener('gesturestart', noGesture);
    };
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const p = mapClientPoint(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    scene.current!.pointerDown(p.x, p.y);
  };

  const view = sel === null || !machines.open.includes(sel) ? undefined : scene.current.machines.find((v) => v.m.slot === sel);
  const info = (() => {
    if (!view) return null;
    const { m, status } = view, d = MACHINES[m.kind];
    const maxed = m.level >= BALANCE.machines.maxLevel, upGold = machineUpgradeGold(d, m.level), upCost = machineUpgradeCost(d, m.level);
    return (
      <div className="machine-card" onPointerDown={(e) => e.stopPropagation()} onTouchStart={(e) => e.stopPropagation()}>
        <b>{d.icon} {d.name} · Cấp {m.level}</b> — {STATUS_LABEL[status]}<br />
        {d.damage > 0 && <>Sát thương {machineDamage(d, m.level)} · Tầm {Math.round(machineRange(d, m.level))} · {d.interval}s/phát<br /></>}
        {d.supply && <>{d.supply.resource === 'ammo' ? '🟡 Đạn' : '⛽ Nhiên liệu'}: {Math.floor(m.supply)}/{d.supply.cap}</>}
        {d.needsPower && <>Cần điện: {status === 'nopower' ? 'THIẾU ĐIỆN' : 'đủ'}<br /></>}
        <div style={{ display: 'flex', gap: 6, marginTop: 4 }} onPointerDown={(e) => e.stopPropagation()}>
          <button className="btn gold sm grow" disabled={!!m.upgrade || maxed || gold < upGold || !hasResources(full.resources, upCost)} onClick={() => act.upgradeMachine(m.id)}>
            {maxed ? 'Cấp tối đa' : m.upgrade ? '⏳ Đang nâng cấp' : `⬆️ Nâng cấp L${m.level + 1} · 🪙${upGold}`}
          </button>
          <button className="btn sm" disabled={!!m.upgrade} onClick={() => { act.dismantleMachine(m.id); setSel(null); scene.current!.selSlot = null; }}>🧰 Tháo ra</button>
          <button className="btn sm" onClick={() => { setSel(null); scene.current!.selSlot = null; }}>Đóng</button>
        </div>
        {!maxed && !m.upgrade && Object.keys(upCost).length > 0 && <CostList cost={upCost} have={full.resources} />}
      </div>
    );
  })();

  const sideName = ['trên', 'phải', 'dưới', 'trái'];
  const repairSide = near.side;
  const repairNeed = repairSide === null ? 0 : repairCost(full, repairSide);
  const harvestPlot = near.plot;
  const quick = (repairSide !== null || harvestPlot !== null) && (
    <div style={{ position: 'absolute', zIndex: 20, right: 8, bottom: 22, display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end' }}>
      {harvestPlot !== null && (
        <button className="btn primary" onPointerDown={(e) => e.stopPropagation()} onClick={() => { scene.current!.startWork('harvest'); act.harvest(harvestPlot); }}>
          🌾 Thu hoạch
        </button>
      )}
      {repairSide !== null && (
        <button className="btn primary" disabled={gold < 1} onPointerDown={(e) => e.stopPropagation()} onClick={() => { scene.current!.startWork(); act.repairFence(repairSide); }}>
          🧱 Sửa rào {sideName[repairSide]} (🪙 {Math.min(repairNeed, gold)})
        </button>
      )}
    </div>
  );

  return (
    <div className="base-canvas" ref={wrap}>
      {info}
      {quick}
      <canvas ref={cv} onPointerDown={onPointerDown} />
      <div className="canvas-hint">{isNightAt(cycleT) ? '🌙 Đêm: chạm để di chuyển · chạm quái để đánh · máy móc tự bắn' : '☀️ Chạm để di chuyển (WASD) · chạm zombie để đánh (tốn ⚡1) · chạm ô ✅ để đặt máy'}</div>
    </div>
  );
}
