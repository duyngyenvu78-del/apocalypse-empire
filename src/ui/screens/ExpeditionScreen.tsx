import { getCharacter } from '@/data/characters';
import { RAID, maxHpOf } from '@/core/balance';
import { useEffect } from 'react';
import { CRITICAL_HP_PCT } from '@/data/shop';
import { adsLeft } from '@/systems/ads';
import { SPECIAL_INFO } from '@/data/monsters';
import { LOCATIONS } from '@/data/locations';
import { WEAPONS, getWeapon } from '@/data/weapons';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { ProgressBar } from '../components/ProgressBar';
import { resourceLine } from '../format';

const OUTCOME_TITLE = {
  complete: '🏆 Hoàn thành địa điểm!',
  retreat: '🎒 Rút lui an toàn',
  fled: '🏃 Bỏ chạy thoát thân',
  dead: '💀 Bạn đã gục ngã',
} as const;

export function ExpeditionScreen() {
  const run = useGame((g) => g.run)!;
  const hp = useGame((g) => g.hp);
  const day = useGame((g) => g.day);
  const chId = useGame((g) => g.equippedCharacter);
  const medicine = useGame((g) => g.resources.medicine);
  const ammo = useGame((g) => g.resources.ammo);
  const equipped = useGame((g) => g.equipped);
  const healLeft = useGame((g) => adsLeft(g, 'heal'));
  const owned = useGame((g) => g.weapons);
  const act = useActions();
  const loc = LOCATIONS[run.locationId];
  const max = maxHpOf(day);
  const weapon = getWeapon(equipped);
  const e = run.enemy;
  const fx = run.fx;
  const items = WEAPONS.filter((w) => w.slot === 'consumable' && owned[w.id] > 0 && (w.heal > 0 ? hp < max : run.phase === 'combat'));

  const auto = !!run.auto && run.phase === 'combat';
  // Boss cuối công trình: tự động theo luật lượt hiện có (tạm dừng khi ẩn tab; uống thuốc khi máu thấp).
  useEffect(() => {
    if (!auto) return;
    const id = setInterval(() => {
      if (document.hidden) return;
      const g = useGameStore.getState().game;
      if (g.hp < maxHpOf(g.day) * RAID.bossAutoHealBelow && g.resources.medicine > 0) act.useMedicine(); else act.attack();
    }, RAID.bossTickMs);
    return () => clearInterval(id);
  }, [auto, act]);

  if (run.phase === 'result') {
    const reward = run.reward;
    const dead = run.outcome === 'dead';
    return (
      <div className="content">
        <div className="card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 56 }}>{dead ? '💀' : loc.icon}</div>
          <h3>{OUTCOME_TITLE[run.outcome!]}</h3>
          <div className="muted">{loc.name} · hạ {run.kills} quái · đến phòng {run.room}/{run.totalRooms}</div>
        </div>
        <div className="card">
          <h3>{dead ? 'Mất sạch chiến lợi phẩm' : `Thu được${run.doubled ? ' (×2)' : ''}`}</h3>
          {!dead && reward && (
            <>
              <div style={{ fontSize: 18, lineHeight: 1.8 }}>
                🪙 {reward.gold * (run.doubled ? 2 : 1)} {resourceLine(Object.fromEntries(Object.entries(reward.loot).map(([k, v]) => [k, (v ?? 0) * (run.doubled ? 2 : 1)])))}
              </div>
              {reward.weapons.length > 0 && (
                <div>⚔️ {reward.weapons.map((id) => getWeapon(id).name).join(', ')}{run.doubled ? ' (×2)' : ''}</div>
              )}
            </>
          )}
          {dead && <div className="muted">Bạn mất 10% Vàng, kiệt sức (hết năng lượng hôm nay). Hãy hồi phục và quay lại mạnh hơn.</div>}
        </div>
        {!dead && !run.doubled && (
          <button className="btn ad block" style={{ marginBottom: 8 }} onClick={() => void act.watchAd('doubleLoot')}>
            📺 Xem quảng cáo – nhân đôi chiến lợi phẩm
          </button>
        )}
        <button className="btn primary block" onClick={act.closeRun}>Về căn cứ</button>
      </div>
    );
  }

  return (
    <div className="arena">
      <div className="arena-view">
        <div className="room-pips">{loc.icon} {loc.name} · Phòng {run.room}/{run.totalRooms}</div>
        <div className="loot-strip">🪙{run.gold} {resourceLine(run.loot)}</div>

        {e ? (
          <div className="fighter enemy">
            <div className="tags">
              {e.boss && <span className="tag boss">TRÙM</span>}
              {e.elite && <span className="tag elite">👑 TINH ANH</span>}
              {e.special && <span className="tag">{SPECIAL_INFO[e.special].label}</span>}
            </div>
            <div key={`e${fx.seq}`} className={`sprite ${fx.toEnemy || fx.miss ? 'hit' : 'idle'}`}>{e.icon}</div>
            {fx.toEnemy !== undefined && <div key={`d${fx.seq}`} className={`float ${fx.crit ? 'crit' : 'dmg'}`}>{fx.crit ? '💥' : ''}−{fx.toEnemy}</div>}
            {fx.miss && <div key={`m${fx.seq}`} className="float miss">Né!</div>}
            <b>{e.name} <span className="muted">Lv.{day}</span></b>
            <div style={{ width: '100%' }}>
              <ProgressBar value={e.hp} max={e.maxHp} kind="enemy" label={`${e.hp}/${e.maxHp}`} />
            </div>
            {e.stunned && <span className="small">💫 Choáng</span>}
          </div>
        ) : (
          <div className="fighter enemy" style={{ opacity: 0.8 }}>
            <div className="sprite idle">🚪</div>
            <b>Phòng đã dọn sạch</b>
          </div>
        )}

        <div className="fighter me">
          <div key={`p${fx.seq}`} className={`sprite ${fx.toPlayer ? 'hit' : ''}`}>{getCharacter(chId)?.icon ?? '🧍'}</div>
          {fx.toPlayer !== undefined && <div key={`h${fx.seq}`} className="float hurt">−{fx.toPlayer}</div>}
          {fx.heal !== undefined && <div key={`hl${fx.seq}`} className="float heal">+{fx.heal}</div>}
          <div style={{ width: '100%' }}>
            <ProgressBar value={hp} max={max} kind="hp" label={`❤️ ${hp}/${max}${run.poison.turns > 0 ? ' ☣️' : ''}`} />
          </div>
          <span className="small muted">
            {weapon.icon} {weapon.name}{weapon.usesAmmo ? ` · 🟡 ${ammo}` : ''}
          </span>
        </div>
      </div>

      {items.length > 0 && (
        <div className="row" style={{ flexWrap: 'wrap', gap: 6, justifyContent: 'center', margin: '6px 0' }}>
          {items.map((w) => <button key={w.id} className="btn sm" onClick={() => act.useItem(w.id)}>{w.icon} {w.name} ×{owned[w.id]}</button>)}
        </div>
      )}

      <div className="log">
        {run.log.slice(-4).map((l, i) => <div key={run.log.length - 4 + i}>{l}</div>)}
      </div>

      {run.phase === 'combat' ? (
        <div className="actions">
          {auto
            ? <button className="btn danger" disabled>🤖 Tự động chiến đấu…</button>
            : <button className="btn danger" onClick={act.attack}>⚔️ Tấn công</button>}
          <button className="btn" disabled={medicine < 1 || hp >= max} onClick={act.useMedicine}>💊 Thuốc ({medicine})</button>
          <button className="btn ghost" onClick={act.flee}>🏃 Bỏ chạy</button>
          {hp <= max * CRITICAL_HP_PCT && healLeft > 0 && (
            <button className="btn ad" style={{ gridColumn: '1 / -1' }} onClick={() => void act.watchAd('heal')}>
              📺 Nguy kịch – xem quảng cáo hồi 50% máu
            </button>
          )}
        </div>
      ) : (
        <div className="actions two">
          <button className="btn primary" disabled={run.room >= run.totalRooms} onClick={act.proceed}>
            ➡️ Đi sâu hơn<br /><span className="small">loot nhiều hơn, quái mạnh hơn</span>
          </button>
          <button className="btn" onClick={act.retreat}>🎒 Rút lui an toàn</button>
          <button className="btn ghost" style={{ gridColumn: '1 / -1', minHeight: 40 }} disabled={medicine < 1 || hp >= max} onClick={act.useMedicine}>
            💊 Dùng thuốc ({medicine})
          </button>
        </div>
      )}
    </div>
  );
}
