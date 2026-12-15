import { HAIR_STYLES } from '@/systems/appearance';
import { useActions, useGame } from '@/store/gameStore';

/** Chọn giới tính Nam/Nữ + kiểu tóc; lưu vào profile nên đồng bộ mọi màn. */
export function BodyPicker() {
  const gender = useGame((g) => g.profile.gender), hair = useGame((g) => g.profile.hairStyle);
  const { setBody } = useActions();
  return (
    <div className="body-pick">
      <div className="seg" role="group" aria-label="Giới tính">
        <button type="button" className={gender === 'male' ? 'on' : ''} onClick={() => setBody('male', hair)}>♂ Nam</button>
        <button type="button" className={gender === 'female' ? 'on' : ''} onClick={() => setBody('female', hair)}>♀ Nữ</button>
      </div>
      <div className="seg" role="group" aria-label="Kiểu tóc">
        {HAIR_STYLES[gender].map((n, i) => <button type="button" key={n} className={hair === i ? 'on' : ''} onClick={() => setBody(gender, i)}>💇 {n}</button>)}
      </div>
    </div>
  );
}
