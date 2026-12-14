import { useEffect, useState } from 'react';
import { POI_KIND, type Poi } from '@/data/worldMap';
import { chatService } from '@/services';
import type { Friend } from '@/services/remote/types';
import { useGame } from '@/store/gameStore';
import { tripEnergy } from '@/systems/worldmap';
import { Avatar } from './Avatar';
import { Modal } from './Modal';

/** Chọn đi Solo hoặc rủ thành viên liên minh đang online đi cùng (mỗi người +7% tỉ lệ thắng). */
export function SquadPicker({ poi, onGo, onCancel }: { poi: Poi; onGo: (squad: string[]) => void; onCancel: () => void }) {
  const allianceId = useGame((g) => g.territory.allianceId);
  const [roster, setRoster] = useState<Friend[]>([]);
  const [ids, setIds] = useState<string[]>([]);
  const def = POI_KIND[poi.kind];
  useEffect(() => { if (allianceId) void chatService.allianceRoster(allianceId).then(setRoster); }, [allianceId]);
  const toggle = (id: string) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  return (
    <Modal title={`${poi.icon ?? def.icon} ${poi.name}: chọn đoàn`} onClose={onCancel}>
      <button className={`btn block ${ids.length === 0 ? 'primary' : ''}`} onClick={() => setIds([])}>🧍 Solo (1 người)</button>
      <p className="muted small">Hoặc rủ đồng đội liên minh đang online đi cùng:</p>
      {!allianceId && <p className="small">Bạn chưa có liên minh. Vào tab Xã hội để lập hoặc gia nhập.</p>}
      <div className="col" style={{ gap: 6 }}>
        {roster.map((m) => (
          <button key={m.id} className={`btn block ${ids.includes(m.id) ? 'primary' : ''}`} disabled={!m.online} onClick={() => toggle(m.id)}
            style={{ display: 'flex', alignItems: 'center', gap: 8, textAlign: 'left' }}>
            <Avatar frameId={m.frameId} characterId={m.characterId} size={32} />
            <span className="grow">{m.name} <span className="muted small">Lv{m.level}</span></span>
            <span className="small">{!m.online ? '⚫ Offline' : ids.includes(m.id) ? '✅ Đi cùng' : '🟢 Online'}</span>
          </button>
        ))}
      </div>
      <div className="col" style={{ gap: 8, marginTop: 10 }}>
        <button className="btn primary block" onClick={() => onGo(ids)}>🚶 Xuất phát · {1 + ids.length} người · ⚡−{tripEnergy(poi)}</button>
        <button className="btn ghost block" onClick={onCancel}>Hủy</button>
      </div>
    </Modal>
  );
}
