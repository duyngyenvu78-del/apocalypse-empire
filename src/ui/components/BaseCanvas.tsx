import type { GameState } from "@/core/types";
import { useEffect, useRef } from 'react';
import { getWeapon } from '@/data/weapons';
import { BaseScene } from '@/game/baseScene';
import { useActions, useGame } from '@/store/gameStore';
import { plotStatus } from '@/systems/farming';
import { machineViews } from '@/systems/machines';

/** Bản đồ căn cứ vẽ bằng Canvas. Bấm (Pointer Events) vào quái để tấn công. */
export function BaseCanvas({ onSlot }: { onSlot?: (slot: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BaseScene | null>(null);
  const plots = useGame((g) => g.plots);
  const day = useGame((g) => g.day);
  const equipped = useGame((g) => g.equipped);
  const look = useGame((g) => g.cosmetics.equipped);
  const machines = useGame((g) => g.machines);
  const act = useActions();

  if (!scene.current) scene.current = new BaseScene();
  // Dữ liệu game đưa vào cảnh mỗi lần render; không cần khởi động lại vòng lặp.
  scene.current.plots = plots.map((p) => plotStatus(p, day).status);
  scene.current.weapon = getWeapon(equipped);
  scene.current.day = day;
  scene.current.slots = machines.slots;
  scene.current.machines = machineViews({ machines } as GameState);
  scene.current.onSlot = onSlot ?? null;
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
      s.update((now - last) / 1000);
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

  return (
    <div className="base-canvas" ref={wrap}>
      <canvas ref={cv} onPointerDown={onPointerDown} />
      <div className="canvas-hint">Chạm zombie để tấn công · chạm ô + để đặt máy</div>
    </div>
  );
}
