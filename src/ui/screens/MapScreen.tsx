import { isBossDay } from '@/core/balance';
import { LOCATION_LIST } from '@/data/locations';
import { RESOURCES } from '@/data/resources';
import { MONSTERS, SPECIAL_INFO } from '@/data/monsters';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';

export function MapScreen() {
  const day = useGame((g) => g.day);
  const energy = useGame((g) => g.energy);
  const act = useActions();
  const setTab = useUiStore((s) => s.setTab);
  const unlocked = MONSTERS.filter((m) => m.minDay <= day);
  const next = MONSTERS.find((m) => m.minDay > day);

  return (
    <>
      <h2 className="section">Mối đe dọa Ngày {day}</h2>
      <div className="card">
        <div className="monster-strip">
          {unlocked.map((m) => (
            <span key={m.id} className={`monster-pill ${m.minDay === day ? 'new' : ''}`} title={m.special ? SPECIAL_INFO[m.special].desc : ''}>
              {m.icon} {m.name}
            </span>
          ))}
        </div>
        <p className="muted" style={{ marginBottom: 0 }}>
          {isBossDay(day) ? '☠️ Hôm nay có TRÙM ở phòng cuối mỗi địa điểm!' : 'Quái mạnh lên mỗi ngày; có tinh anh 👑 rớt nhiều đồ.'}
          {next && ` Ngày ${next.minDay}: ${next.icon} ${next.name} xuất hiện.`}
        </p>
      </div>

      <h2 className="section">Địa điểm tìm đồ (mỗi chuyến −1 ⚡)</h2>
      {LOCATION_LIST.map((loc) => {
        const locked = day < loc.minDay;
        return (
          <div key={loc.id} className={`card loc ${locked ? 'locked' : ''}`}>
            <div className="icon-lg">{loc.icon}</div>
            <div className="grow">
              <div className="row between">
                <b>{loc.name}</b>
                <span className="danger-skulls">{'☠'.repeat(Math.round(loc.danger * 2 - 1))}</span>
              </div>
              <div className="muted">{loc.desc}</div>
              <div className="muted" style={{ margin: '4px 0 8px' }}>
                {loc.rooms} phòng · Loot: {[...new Set(loc.loot.map((l) => RESOURCES[l.resource].icon))].join(' ')}
                {loc.weaponDropChance >= 0.08 && ' ⚔️'}
              </div>
              {locked ? (
                <div className="small" style={{ color: 'var(--warn)' }}>🔒 Mở khóa ở Ngày {loc.minDay}</div>
              ) : (
                <button
                  className="btn primary block"
                  disabled={energy < 1}
                  onClick={() => act.startExpedition(loc.id)}
                >
                  {energy < 1 ? 'Hết thể lực' : 'Xuất phát  ⚡−1'}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {energy < 1 && (
        <button className="btn ad block" onClick={() => setTab('shop')}>📺 Hết thể lực? Xem quảng cáo để nhận thêm</button>
      )}
    </>
  );
}
