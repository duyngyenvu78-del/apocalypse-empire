import { useEffect, useState } from 'react';
import type { QuestReward } from '@/core/balance';
import { CHESTS } from '@/core/balance';
import { RESOURCES } from '@/data/resources';
import { useActions, useGame } from '@/store/gameStore';
import { achViews, claimableCount, milestoneViews, questViews, weeklyViews } from '@/systems/quests';
import { weekStartOf } from '@/systems/clock';
import { fmt } from '../format';
import { Glyph, Money } from '../components/Icon';
import { ProgressBar } from '../components/ProgressBar';
import { CrateCard } from '../components/CampPanel';
import { currentObjective } from '@/systems/onboarding';

const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Banner chương (tên + tiến độ) và dải 7 ngày trong tuần, ngày hôm nay sáng lên. */
function ChapterBanner({ now }: { now: number }) {
  const g = useGame((s) => s);
  const obj = currentObjective(g);
  const today = (new Date(now).getDay() + 6) % 7;
  return (
    <div className="q-banner">
      <div className="qb-top">
        <b className="qb-title">{obj ? `Chương mở đầu · ${obj.def.title}` : 'Chương mở đầu hoàn tất'}</b>
        {obj && <span className="chip">{obj.index}/{obj.total}</span>}
      </div>
      <ProgressBar kind="grow" value={obj ? obj.index : 1} max={obj ? obj.total : 1} />
      <div className="q-week" aria-label="Tuần này">
        {DAYS.map((d, i) => <span key={d} className={i === today ? 'today' : i < today ? 'past' : ''}>{d}</span>)}
      </div>
    </div>
  );
}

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

interface CardProps { icon: string; title: string; reward: QuestReward; progress: number; target: number; done: boolean; claimed: boolean; onClaim: () => void; fmtVal?: (n: number) => string }
function QuestCard({ icon, title, reward, progress, target, done, claimed, onClaim, fmtVal = fmt }: CardProps) {
  const [details, setDetails] = useState(false);
  return (
    <div className={`quest-card ${done && !claimed ? 'ready' : ''} ${claimed ? 'claimed' : ''}`}>
      <div className="icon-lg"><Glyph g={icon} size={28} /></div>
      <div className="qc-main">
        <b>{title}</b>
        <ProgressBar value={progress} max={target} kind="grow" />
      </div>
      <span className="qc-reward"><Reward r={reward} /></span>
      <button className="quest-info" aria-label={`Chi tiết ${title}`} aria-expanded={details} onClick={() => setDetails((value) => !value)}>i</button>
      <button className={`btn sm qc-btn ${done && !claimed ? 'primary' : 'ghost'}`} disabled={!done || claimed} onClick={onClaim}>
        {claimed ? '✔' : done ? 'Nhận' : `${Math.min(100, Math.floor((progress / target) * 100))}%`}
      </button>
      {details && <div className="quest-details"><span>{title}: {fmtVal(progress)} / {fmtVal(target)}</span></div>}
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
  const daily = questViews(g, now), weekly = weeklyViews(g, now), ach = achViews(g), ms = milestoneViews(g, now);
  const midnight = new Date(now); midnight.setHours(24, 0, 0, 0);
  const leftDay = midnight.getTime() - now, leftWeek = weekStartOf(now) + 7 * 86400_000 - now;
  const doneN = daily.filter((q) => q.done).length;
  const total = claimableCount(g, now);
  const count = (v: { done: boolean; claimed: boolean }[]) => v.filter((x) => x.done && !x.claimed).length;
  const achSorted = [...ach].sort((a, b) => Number(a.claimed) - Number(b.claimed) || Number(b.done) - Number(a.done) || b.progress / b.def.target - a.progress / a.def.target);

  return (
    <>
      <ChapterBanner now={now} />
      <div className="seg">
        <button className={tab === 'day' ? 'on' : ''} onClick={() => setTab('day')}>🌅 Ngày{count(daily) + count(ms) > 0 && <i className="dot" />}</button>
        <button className={tab === 'week' ? 'on' : ''} onClick={() => setTab('week')}>📅 Tuần{count(weekly) > 0 && <i className="dot" />}</button>
        <button className={tab === 'ach' ? 'on' : ''} onClick={() => setTab('ach')}>🏅 Thành tựu{count(ach) > 0 && <i className="dot" />}</button>
      </div>
      <button className="btn primary block" style={{ marginBottom: 12 }} disabled={total === 0} onClick={() => act.claimAllQuests()}>
        🎁 Nhận hết{total > 0 ? ` (${total})` : ''}
      </button>

      {tab === 'day' && (
        <>
          <CrateCard />
          <div className="card q-head">
            <div className="row between">
              <h2 className="section" style={{ margin: 0 }}>Rương hoạt động</h2>
              <span className="chip">⏳ {countdown(leftDay)}</span>
            </div>
            <div className="ms-track">
              <div className="ms-fill" style={{ width: `${(doneN / daily.length) * 100}%` }} />
              {ms.map((m) => (
                <button key={m.at} className={`ms-node ${m.done ? 'done' : ''} ${m.claimed ? 'claimed' : ''}`} style={{ left: `${(m.at / daily.length) * 100}%` }}
                  disabled={!m.done || m.claimed} onClick={() => act.claimQuest(`m_${m.at}`)} title={m.claimed ? 'Đã nhận' : `Hoàn thành ${m.at} nhiệm vụ`}>
                  <span>{m.claimed ? '✔' : m.icon}</span>
                  <small>{m.at}</small>
                </button>
              ))}
            </div>
            <div className="muted small" style={{ marginTop: 2 }}>✔ <b>{doneN}/{daily.length}</b> nhiệm vụ</div>
          </div>
          <div className="quest-grid">
            {daily.map((q) => <QuestCard key={q.def.id} icon={q.def.icon} title={q.def.title} reward={q.def.reward} progress={q.progress} target={q.def.target} done={q.done} claimed={q.claimed} onClaim={() => act.claimQuest(q.def.id)} />)}
          </div>
        </>
      )}

      {tab === 'week' && (
        <>
          <div className="card q-head row between">
            <div><h2 className="section" style={{ margin: 0 }}>Hằng tuần</h2></div>
            <span className="chip">⏳ {countdown(leftWeek)}</span>
          </div>
          <div className="quest-grid">
            {weekly.map((q) => <QuestCard key={q.def.id} icon={q.def.icon} title={q.def.title} reward={q.def.reward} progress={q.progress} target={q.def.target} done={q.done} claimed={q.claimed} onClaim={() => act.claimQuest(q.def.id)} />)}
          </div>
        </>
      )}

      {tab === 'ach' && (
        <>
          <div className="card q-head row between">
            <div><h2 className="section" style={{ margin: 0 }}>Thành tựu</h2></div>
            <span className="badge" style={{ color: 'var(--accent)' }}>{ach.filter((a) => a.claimed).length}/{ach.length}</span>
          </div>
          <div className="quest-grid">
            {achSorted.map((q) => <QuestCard key={q.def.id} icon={q.def.icon} title={q.def.title} reward={q.def.reward} progress={q.progress} target={q.def.target} done={q.done} claimed={q.claimed} onClaim={() => act.claimQuest(q.def.id)} />)}
          </div>
        </>
      )}
    </>
  );
}
