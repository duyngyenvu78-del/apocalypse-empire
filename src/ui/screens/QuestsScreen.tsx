import { useEffect, useState } from 'react';
import { useUiStore, type TabId } from '@/store/uiStore';
import type { QuestReward } from '@/core/balance';
import { CHESTS } from '@/core/balance';
import { RESOURCES } from '@/data/resources';
import { useActions, useGame } from '@/store/gameStore';
import { achViews, claimableCount, milestoneViews, questViews, weeklyMilestoneViews, weeklyViews, type MilestoneView } from '@/systems/quests';
import { secToNextDay, weekStartOf } from '@/systems/clock';
import { fmt } from '../format';
import { Glyph, Money } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { CrateCard } from '../components/CampPanel';

/** Hook: số mục đã xong chưa nhận (chấm đỏ trên tab). */
export function useClaimableQuests(): number {
  const g = useGame((s) => s);
  return claimableCount(g);
}

function Reward({ r }: { r: QuestReward }) {
  const rest = Object.entries(r.resources ?? {}).map(([id, n]) => `${RESOURCES[id as keyof typeof RESOURCES].icon}${n}`).join(' ');
  return (
    <span className="q-reward">
      {r.gold ? <Money kind="gold" value={fmt(r.gold)} size={15} /> : null}
      {r.gems ? <Money kind="gem" value={r.gems} size={15} /> : null}
      {rest && <span>{rest}</span>}
      {r.chest && <span className="q-chest" style={{ color: CHESTS[r.chest].color }}>{CHESTS[r.chest].icon} {CHESTS[r.chest].name}</span>}
    </span>
  );
}

/** Nhiệm vụ → màn cần tới để làm tiếp. */
type BaseSub = 'farm' | 'work' | 'mach' | 'bld';
const GO: Record<string, { tab: TabId; sub?: BaseSub }> = {
  kills: { tab: 'map' }, expeditions: { tab: 'map' }, raids: { tab: 'map' }, level: { tab: 'map' },
  upgrades: { tab: 'base', sub: 'bld' }, struct: { tab: 'base', sub: 'bld' },
  harvest: { tab: 'base', sub: 'farm' }, plants: { tab: 'base', sub: 'farm' },
  crafts: { tab: 'base', sub: 'work' },
  spend: { tab: 'shop' }, days: { tab: 'idle' }, nights: { tab: 'idle' }, bestDay: { tab: 'idle' },
};

interface CardProps { icon: string; title: string; metric: string; reward: QuestReward; progress: number; target: number; done: boolean; claimed: boolean; onClaim: () => void }
function QuestCard({ icon, title, metric, reward, progress, target, done, claimed, onClaim }: CardProps) {
  const ready = done && !claimed;
  const go = () => {
    const to = GO[metric] ?? { tab: 'base' as TabId };
    const ui = useUiStore.getState();
    if (to.sub) ui.setBaseSub(to.sub);
    ui.setTab(to.tab);
  };
  return (
    <div className={`quest-card ${ready ? 'ready' : ''} ${claimed ? 'claimed' : ''}`}>
      <div className="icon-lg"><Glyph g={icon} size={28} /></div>
      <div className="qc-main">
        <b title={title}>{title}</b>
        <ProgressBar value={progress} max={target} kind="grow" />
      </div>
      <span className="qc-prog">{fmt(progress)}/{fmt(target)}</span>
      <span className="qc-reward"><Reward r={reward} /></span>
      {claimed
        ? <button className="btn sm qc-btn ghost" disabled>✔</button>
        : ready
          ? <button className="btn sm qc-btn qc-claim" onClick={onClaim}>Nhận</button>
          : <button className="btn sm qc-btn" onClick={go}>Đi</button>}
    </div>
  );
}

/** Thanh mốc thưởng (ngày hoặc tuần) kèm đồng hồ reset. */
function MilestoneBar({ label, clock, done, total, ms, onClaim }: { label: string; clock: string; done: number; total: number; ms: MilestoneView[]; onClaim: (at: number) => void }) {
  return (
    <div className="card q-head">
      <div className="row between">
        <b className="ms-label">{label} · {done}/{total}</b>
        <span className="chip">⏳ {clock}</span>
      </div>
      <div className="ms-track">
        <div className="ms-fill" style={{ width: `${Math.min(100, (done / total) * 100)}%` }} />
        {ms.map((m) => (
          <button key={m.at} className={`ms-node ${m.done ? 'done' : ''} ${m.claimed ? 'claimed' : ''}`} style={{ left: `${(m.at / total) * 100}%` }}
            disabled={!m.done || m.claimed} onClick={() => onClaim(m.at)} title={m.claimed ? 'Đã nhận' : `Hoàn thành ${m.at} nhiệm vụ`}>
            <span>{m.claimed ? '✔' : m.icon}</span>
            <small>{m.at}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

const countdown = (ms: number): string => {
  const m = Math.max(0, Math.ceil(ms / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d} ngày ${h}g` : `${h}g ${m % 60}p`;
};

export function QuestsScreen() {
  const g = useGame((s) => s);
  const act = useActions();
  const [now, setNow] = useState(Date.now());
  const [tab, setTab] = useState<'day' | 'week' | 'ach'>('day');
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000); // tự làm mới khi qua ngày
    return () => clearInterval(t);
  }, []);
  const daily = questViews(g, now), weekly = weeklyViews(g, now), ach = achViews(g), ms = milestoneViews(g, now), wms = weeklyMilestoneViews(g, now);
  // Đồng hồ reset theo giờ Việt Nam (GAME_TIMEZONE): ngày 0h, tuần 0h thứ Hai.
  const leftDay = secToNextDay(now) * 1000, leftWeek = weekStartOf(now) + 7 * 86400_000 - now;
  const total = claimableCount(g, now);
  const count = (v: { done: boolean; claimed: boolean }[]) => v.filter((x) => x.done && !x.claimed).length;
  const achSorted = [...ach].sort((a, b) => Number(a.claimed) - Number(b.claimed) || Number(b.done) - Number(a.done) || b.progress / b.def.target - a.progress / a.def.target);
  const list = (items: { def: { id: string; title: string; icon: string; metric: string; target: number; reward: QuestReward }; progress: number; done: boolean; claimed: boolean }[]) => (
    <div className="quest-grid">
      {items.map((q) => <QuestCard key={q.def.id} icon={q.def.icon} title={q.def.title} metric={q.def.metric} reward={q.def.reward} progress={q.progress} target={q.def.target} done={q.done} claimed={q.claimed} onClaim={() => act.claimQuest(q.def.id)} />)}
    </div>
  );

  return (
    <>
      <MilestoneBar label="Mốc ngày" clock={countdown(leftDay)} done={daily.filter((q) => q.done).length} total={daily.length} ms={ms} onClaim={(at) => act.claimQuest(`m_${at}`)} />
      <MilestoneBar label="Mốc tuần" clock={countdown(leftWeek)} done={weekly.filter((q) => q.done).length} total={weekly.length} ms={wms} onClaim={(at) => act.claimQuest(`wm_${at}`)} />
      <div className="seg">
        <button className={tab === 'day' ? 'on' : ''} onClick={() => setTab('day')}>🌅 Ngày{count(daily) + count(ms) > 0 && <i className="dot" />}</button>
        <button className={tab === 'week' ? 'on' : ''} onClick={() => setTab('week')}>📅 Tuần{count(weekly) + count(wms) > 0 && <i className="dot" />}</button>
        <button className={tab === 'ach' ? 'on' : ''} onClick={() => setTab('ach')}>🏅 Thành tựu{count(ach) > 0 && <i className="dot" />}</button>
      </div>
      <button className="btn primary block" style={{ marginBottom: 12 }} disabled={total === 0} onClick={() => act.claimAllQuests()}>
        🎁 Nhận hết{total > 0 ? ` (${total})` : ''}
      </button>
      {tab === 'day' && <>{list(daily)}<CrateCard /></>}
      {tab === 'week' && list(weekly)}
      {tab === 'ach' && list(achSorted)}
    </>
  );
}
