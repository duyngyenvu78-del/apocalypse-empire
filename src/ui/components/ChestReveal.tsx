import { useEffect, useState } from 'react';
import { CHESTS } from '@/core/balance';
import { RESOURCES } from '@/data/resources';
import { getWeapon } from '@/data/weapons';
import { TIERS } from '@/core/balance';
import { useUiStore } from '@/store/uiStore';
import { playSfx } from '@/audio/audio';
import type { Drop } from '@/systems/chests';
import { fmt } from '../format';
import { ChestArt, GearIcon } from './Icon';
import type { ReactNode } from 'react';

function label(d: Drop): { icon: ReactNode; name: string; color?: string } {
  if (d.kind === 'weapon') { const w = getWeapon(d.id); return { icon: <GearIcon tpl={w.tpl} slot={w.slot} tier={w.tier} size={40} />, name: w.name, color: d.tier ? TIERS[d.tier].color : undefined }; }
  if (d.kind === 'gold') return { icon: '🪙', name: 'Vàng' };
  if (d.kind === 'gems') return { icon: '💎', name: 'Kim cương' };
  const r = RESOURCES[d.id as keyof typeof RESOURCES];
  return { icon: r.icon, name: r.name };
}

/** Hiệu ứng mở rương: rương rung → bung nắp → từng món bay ra lần lượt (món hiếm sáng rực). Chạm để bỏ qua. */
export function ChestReveal() {
  const reveal = useUiStore((s) => s.reveal);
  const show = useUiStore((s) => s.showReveal);
  const [step, setStep] = useState(0); // 0 = đang rung, 1+ = số món đã lộ
  useEffect(() => {
    if (!reveal) return;
    setStep(0);
    playSfx('chest');
    const total = reveal.drops.length;
    const ts: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= total; i++) ts.push(setTimeout(() => { setStep(i); playSfx('pickup'); }, 900 + i * 260));
    return () => ts.forEach(clearTimeout);
  }, [reveal]);
  if (!reveal) return null;
  const def = reveal.chest ? CHESTS[reveal.chest] : null;
  const opened = step > 0;
  const best = reveal.drops.find((d) => d.kind === 'weapon');
  return (
    <div className="reveal-bg" onClick={() => (opened ? show(null) : setStep(reveal.drops.length))}>
      <div className="reveal-box" onClick={(e) => e.stopPropagation()}>
        <div className={`reveal-chest ${opened ? 'open' : 'shake'}`}><ChestArt color={def?.color ?? (reveal.chest === null ? '#7bd36b' : '#e0b23c')} size={110} open={opened} /></div>
        {opened && <div className="reveal-rays" style={{ background: `radial-gradient(circle, ${def?.color ?? '#e0b23c'}66, transparent 65%)` }} />}
        <h3>{reveal.title}</h3>
        <div className="reveal-grid">
          {reveal.drops.map((d, i) => {
            const l = label(d);
            return (
              <div key={i} className={`reveal-item ${i < step ? 'in' : ''} ${d.kind === 'weapon' ? 'big' : ''}`} style={l.color ? { borderColor: l.color, boxShadow: `0 0 14px ${l.color}88` } : undefined}>
                <span className="ri-ico">{l.icon}</span>
                <b style={l.color ? { color: l.color } : undefined}>{l.name}</b>
                <small>{d.kind === 'weapon' && d.tier ? TIERS[d.tier].label : `×${fmt(d.n)}`}</small>
              </div>
            );
          })}
        </div>
        {best && step >= reveal.drops.length && <p className="muted small">Đã thêm vào Túi đồ.</p>}
        <button className="btn primary block" disabled={step < reveal.drops.length} onClick={() => show(null)}>{step < reveal.drops.length ? '…' : 'Tuyệt vời!'}</button>
      </div>
    </div>
  );
}
