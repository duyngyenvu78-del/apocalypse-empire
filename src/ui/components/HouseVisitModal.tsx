import { useEffect, useMemo, useRef, useState } from 'react';
import { RESOURCES } from '@/data/resources';
import { lookOf } from '@/data/characters';
import { QUICK_REPLIES, type HouseDef } from '@/data/survivorHouses';
import { appearanceOf, plainAppearance } from '@/systems/appearance';
import { FRIENDLY_AT, GIFT, INVITE_AT, RELATION_LABEL, relationOf } from '@/systems/houses';
import { emptyHouse } from '@/core/stateUtils';
import { useActions, useGame } from '@/store/gameStore';
import { dayKeyOf } from '@/systems/clock';
import type { Resources } from '@/core/types';
import { CharacterCanvas } from './CharacterCanvas';

const costText = (r: Partial<Resources>) => Object.entries(r).map(([id, n]) => `${RESOURCES[id as keyof Resources].icon}${n}`).join(' ');
const hhmm = (t: number) => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

/** Khung giao tiếp với chủ nhà: tab "Nói chuyện & Xin vào" và (khi được mở cửa) tab "Bên trong nhà". */
export function HouseVisitModal({ house, onClose }: { house: HouseDef; onClose: () => void }) {
  const act = useActions();
  const stored = useGame((g) => g.houses[house.id]);
  const rel = useMemo(() => stored ?? { ...emptyHouse(), affinity: house.startAffinity }, [stored, house.startAffinity]);
  const me = useGame((g) => g);
  const resources = useGame((g) => g.resources);
  const relation = relationOf(me, house);
  const [tab, setTab] = useState<'talk' | 'inside'>('talk');
  const [text, setText] = useState('');
  const logEnd = useRef<HTMLDivElement>(null);
  const day = dayKeyOf();
  const owner = useMemo(() => plainAppearance(lookOf(house.charId, ''), house.id, house.gender, '#8fd4ff', undefined, '', house.charId), [house]);
  const hero = appearanceOf(me);
  const isPlayer = house.kind === 'player';

  useEffect(() => { act.houseVisit(house); }, [act, house]);
  useEffect(() => { logEnd.current?.scrollIntoView({ block: 'end' }); }, [rel.log.length, tab]);
  // Mất quyền vào nhà thì quay lại tab nói chuyện.
  useEffect(() => { if (!rel.access && tab === 'inside') setTab('talk'); }, [rel.access, tab]);

  const send = (t: string) => { if (t.trim()) { act.houseSay(house, t); setText(''); } };
  const hint = house.kind === 'survivor' && rel.log.length === 0 ? house.intro : null;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal hv" role="dialog" aria-label={house.name} onClick={(e) => e.stopPropagation()}>
        <div className="row between">
          <b>{house.icon} {house.name}</b>
          <button className="btn sm" aria-label="Đóng" onClick={onClose}>✕</button>
        </div>
        <div className="seg" style={{ marginTop: 8 }}>
          <button className={tab === 'talk' ? 'on' : ''} onClick={() => setTab('talk')}>💬 Nói chuyện & Xin vào</button>
          <button className={tab === 'inside' ? 'on' : ''} disabled={!rel.access} onClick={() => setTab('inside')}>{rel.access ? '🏠 Bên trong nhà' : '🔒 Bên trong nhà'}</button>
        </div>

        <div className="hv-head">
          <div className="hv-ava"><CharacterCanvas A={owner} crop="bust" /></div>
          <div className="grow">
            <b>{house.owner}</b> <span className="muted small">· {house.role}</span>
            <div className="hv-aff" title={`Thiện cảm ${rel.affinity}/100`}>
              <div className="bar grow"><i style={{ width: `${rel.affinity}%`, background: rel.affinity >= FRIENDLY_AT ? undefined : 'linear-gradient(#8a93a0,#5a636f)' }} /><span>❤ Thiện cảm {rel.affinity}/100</span></div>
            </div>
            <span className={`hv-rel ${relation}`}>{RELATION_LABEL[relation]}</span>
            {rel.friend && <span className="hv-rel friendly" style={{ marginLeft: 6 }}>🤝 Bạn bè</span>}
          </div>
        </div>

        {tab === 'talk' && (
          <>
            <div className="hv-log" aria-live="polite">
              {hint && <div className="hv-sys">{hint}</div>}
              {rel.log.length === 0 && !hint && <div className="hv-sys">Chưa có tin nhắn. Hãy chào chủ nhà!</div>}
              {rel.log.map((m, i) => (
                <div key={`${m.at}-${i}`} className={`hv-msg ${m.from}`}><span>{m.from === 'me' ? 'Bạn' : house.owner} · {hhmm(m.at)}</span><p>{m.text}</p></div>
              ))}
              <div ref={logEnd} />
            </div>
            <div className="hv-quick">
              {QUICK_REPLIES.map((q) => {
                const gift = q.icon === '🍖' ? { k: 'food', ...GIFT.food } : q.icon === '💊' ? { k: 'medicine', ...GIFT.medicine } : null;
                const lack = !!gift && resources[gift.k as 'food' | 'medicine'] < gift.cost;
                return <button key={q.text} className="btn sm" disabled={lack} title={gift ? `Tốn ${gift.cost} · +${gift.gain} thiện cảm` : undefined} onClick={() => send(q.text)}>{q.icon} {q.text}{gift ? ` (−${gift.cost})` : ''}</button>;
              })}
            </div>
            <form className="hv-compose" onSubmit={(e) => { e.preventDefault(); send(text); }}>
              <input value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder={isPlayer ? 'Để lại tin nhắn cho chủ nhà…' : 'Nhắn cho chủ nhà: "xin vào", "trao đổi", "tặng thức ăn"…'} aria-label="Tin nhắn" />
              <button className="btn primary" type="submit" disabled={!text.trim()}>Gửi</button>
            </form>
            {isPlayer && (
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <button className="btn sm grow" disabled={rel.friend} onClick={() => act.houseFriend(house)}>{rel.friend ? '🤝 Đã là bạn bè' : '🤝 Gửi lời mời kết bạn'}</button>
                <button className="btn sm grow" disabled={rel.access} onClick={() => send('Cho tôi xin vào trú nhờ được không?')}>🛖 Xin vào trú nhờ</button>
              </div>
            )}
            {!rel.access && <p className="muted small" style={{ margin: '6px 0 0' }}>Gợi ý: nói chuyện lịch sự, tặng thức ăn/thuốc để tăng thiện cảm. Cần ≥ {house.entryAt} để chủ nhà mở cửa.</p>}
            {rel.access && <button className="btn primary block" style={{ marginTop: 8 }} onClick={() => setTab('inside')}>🚪 Bước vào nhà</button>}
          </>
        )}

        {tab === 'inside' && rel.access && (
          <>
            <div className="hv-room" aria-label="Bên trong nhà">
              <div className="hv-furn">{house.furniture.map((f, i) => <span key={i} style={{ animationDelay: `${i * 0.4}s` }}>{f}</span>)}</div>
              <div className="hv-who owner"><CharacterCanvas A={owner} /></div>
              <div className="hv-who me"><CharacterCanvas A={hero} flip /></div>
              <div className="hv-floor" />
            </div>
            <p className="muted small" style={{ margin: '6px 0' }}>{house.lore}</p>
            <div className="hv-acts">
              <button className="btn primary block" disabled={rel.restDay === day} onClick={() => act.houseRest(house)}>{rel.restDay === day ? '😴 Hôm nay đã nghỉ' : '😴 Nghỉ ngơi · hồi đầy ❤ +1 ⚡ (miễn phí)'}</button>
              {house.trade && <button className="btn block" disabled={rel.tradeDay === day} onClick={() => act.houseTrade(house)}>🔄 {house.trade.label}{rel.tradeDay === day ? ' · đã đổi hôm nay' : ` · cần ${costText(house.trade.give)}`}</button>}
              {house.quest && <button className="btn gold block" disabled={rel.questDone} onClick={() => act.houseQuest(house)}>{rel.questDone ? '✅ Nhiệm vụ đã xong' : `📜 ${house.quest.text} (cần ${costText(house.quest.need)} → +${house.quest.gold}🪙)`}</button>}
              {house.kind === 'survivor' && <button className="btn block" disabled={rel.invited || rel.affinity < INVITE_AT} onClick={() => act.houseInvite(house)}>{rel.invited ? '🧍 Đã về căn cứ của bạn' : rel.affinity < INVITE_AT ? `🧍 Mời về căn cứ (cần thiện cảm ${INVITE_AT}+)` : '🧍 Mời về hỗ trợ căn cứ'}</button>}
            </div>
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={() => setTab('talk')}>💬 Quay lại nói chuyện</button>
          </>
        )}
      </div>
    </div>
  );
}
