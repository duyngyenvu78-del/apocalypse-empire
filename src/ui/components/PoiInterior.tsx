import { CHAT } from '@/core/balance';
import { INTERIORS } from '@/data/interiors';
import { RESOURCES } from '@/data/resources';
import { POI_KIND, type Poi, zoneAt } from '@/data/worldMap';
import { chatService } from '@/services';
import type { ChatIdentity } from '@/services/remote/types';
import { useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { dangerOf, guardiansOf, skullsOf } from '@/systems/worldmap';
import { Modal } from './Modal';

interface Props {
  poi: Poi;
  /** Đã tới nơi: hiện nút "Vào trong" (kết thúc chuyến đi). Không có = chỉ xem trước. */
  arrived?: boolean;
  onEnter?: () => void;
  onClose: () => void;
}

/** Bảng "Bên trong địa điểm": khu vực, quái canh giữ, phần thưởng + nút rủ liên minh. */
export function PoiInterior({ poi, arrived, onEnter, onClose }: Props) {
  const day = useGame((g) => g.day);
  const profile = useGame((g) => g.profile);
  const cos = useGame((g) => g.cosmetics.equipped);
  const charId = useGame((g) => g.equippedCharacter);
  const bestDay = useGame((g) => g.bestDay);
  const allianceId = useGame((g) => g.territory.allianceId);
  const toast = useUiStore((s) => s.toast);
  const openChat = useUiStore((s) => s.openChat);
  const def = POI_KIND[poi.kind];
  const zone = zoneAt(poi.x, poi.y);
  const areas = INTERIORS[poi.kind] ?? [];
  const guards = guardiansOf(poi, day);
  const total = guards.reduce((n, g) => n + g.count, 0);
  const loot = [...new Set(def.loot.map((l) => l.resource))].map((id) => RESOURCES[id]);
  const skulls = skullsOf(dangerOf(poi, day));

  const invite = () => {
    if (!allianceId) { toast('Bạn chưa có liên minh. Vào tab Xã hội để lập hoặc gia nhập.', 'error'); return; }
    const rewards = loot.map((r) => r.icon).join('') + (def.gold[1] > 0 ? '🪙' : '') + (def.weaponDropChance >= 0.08 ? '⚔️' : '');
    const text = `${CHAT.invitePrefix} ${poi.icon ?? def.icon} ${poi.name} Lv${poi.level} (${zone.name}) · ${total} quái · thưởng ${rewards}. Ai đi cùng?`;
    const me: ChatIdentity = { playerId: profile.playerId, name: profile.name, frameId: cos.frame, characterId: charId, level: bestDay, role: allianceId.startsWith('me_') ? 'Chỉ huy' : 'Thành viên' };
    chatService.send(me, 'alliance', allianceId, text)
      .then(() => { toast('Đã gửi lời rủ vào kênh Liên minh'); onClose(); openChat('alliance'); })
      .catch((e: Error) => toast(e.message, 'error'));
  };

  return (
    <Modal title={`${poi.icon ?? def.icon} ${poi.name} · Lv${poi.level}`} onClose={arrived ? undefined : onClose}>
      <p className="muted">{arrived ? 'Đoàn đã tới nơi. ' : ''}{zone.name} · <span className="danger-skulls">{'☠'.repeat(skulls)}</span></p>

      <b>🏗️ Bên trong</b>
      {areas.map((a) => (
        <p key={a.name}><b>{a.icon} {a.name}</b><br /><span className="muted small">{a.desc}</span></p>
      ))}

      <b>👹 Quái canh giữ ({total})</b>
      <p>{guards.map((g) => `${g.icon} ${g.name} ×${g.count}`).join(' · ')}</p>

      <b>🎁 Phần thưởng sau khi hạ quái</b>
      <p>
        {loot.map((r) => `${r.icon} ${r.name}`).join(' · ')}
        {def.gold[1] > 0 && ' · 🪙 Vàng'}
        {def.weaponDropChance > 0 && ` · ⚔️ Vũ khí (${Math.round(def.weaponDropChance * 100)}%)`}
      </p>

      <div className="col" style={{ gap: 8 }}>
        {arrived && <button className="btn primary block" onClick={onEnter}>⚔️ Vào trong chiến đấu</button>}
        <button className="btn block" onClick={invite}>🏴 Rủ liên minh đánh</button>
        {!arrived && <button className="btn ghost block" onClick={onClose}>Đóng</button>}
      </div>
    </Modal>
  );
}
