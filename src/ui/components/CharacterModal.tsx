import { useState } from 'react';
import { CHARACTERS, characterLevel, getOutfit } from '@/data/characters';
import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { playerLevel } from '@/systems/progress';
import { Avatar } from './Avatar';
import { CharacterCanvas } from './CharacterCanvas';
import { BodyPicker } from './BodyPicker';
import { appearanceOf } from '@/systems/appearance';
import { Modal } from './Modal';

/** Màn Chọn nhân vật: xem trước, kỹ năng, khóa/mở theo cấp. Nhân vật miễn phí; bộ đồ đang mặc áp lên bản xem trước. */
export function CharacterModal() {
  const open = useUiStore((s) => s.charOpen);
  const setOpen = useUiStore((s) => s.setCharOpen);
  const act = useActions();
  const lv = useGame(playerLevel);
  const cur = useGame((g) => g.equippedCharacter);
  const outfit = useGame((g) => g.equippedOutfit);
  const game = useGame((g) => g);
  const [sel, setSel] = useState<string | null>(null);
  if (!open) return null;
  const c = CHARACTERS.find((x) => x.id === (sel ?? cur))!;
  const need = characterLevel(c.id), locked = lv < need, on = cur === c.id;
  return (
    <Modal title="Chọn nhân vật" onClose={() => setOpen(false)}>
      <div className="char-grid">
        {CHARACTERS.map((x) => {
          const lk = lv < characterLevel(x.id);
          return (
            <button key={x.id} className={`char-card ${x.id === c.id ? 'sel' : ''} ${lk ? 'locked' : ''}`} onClick={() => setSel(x.id)} aria-label={x.name}>
              <Avatar characterId={x.id} outfitId={outfit} size={48} />
              <b>{x.name}</b>
              <small>{lk ? `🔒 Cấp ${characterLevel(x.id)}` : cur === x.id ? '✔ Đang chọn' : 'Đã mở'}</small>
            </button>
          );
        })}
      </div>
      <div className="char-info">
        <div className="char-prev" style={{ width: 150, height: 250 }}><CharacterCanvas A={appearanceOf(game, { charId: c.id })} /></div>
        <div className="grow">
          <b style={{ fontSize: 16 }}>{c.icon} {c.name}</b>
          <div className="muted small">Kiểu chơi: {c.style}</div>
          <div style={{ marginTop: 6 }}>{c.skill}</div>
          <div className="muted small" style={{ marginTop: 4, fontStyle: 'italic' }}>{c.lore}</div>
          {outfit && <div className="muted small" style={{ marginTop: 4 }}>Đang mặc {getOutfit(outfit)?.name} (chỉ thẩm mỹ)</div>}
        </div>
      </div>
      <BodyPicker />
      <button className="btn primary block" disabled={locked || on} onClick={() => act.selectCharacter(c.id)}>
        {locked ? `🔒 Mở ở Cấp ${need} (bạn: Cấp ${lv})` : on ? 'Đang chọn' : 'Chọn nhân vật này'}
      </button>
    </Modal>
  );
}
