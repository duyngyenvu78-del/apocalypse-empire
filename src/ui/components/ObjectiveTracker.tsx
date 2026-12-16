import { useActions, useGame } from '@/store/gameStore';
import { useUiStore } from '@/store/uiStore';
import { currentObjective, rewardText } from '@/systems/onboarding';
import { questViews } from '@/systems/quests';
import { OBJECTIVE_NOTES } from '@/data/story';

/** Thanh mục tiêu người mới: 1 dòng mục tiêu + nút dẫn nhanh + phần thưởng. Xong cả 5 thì gợi ý nhiệm vụ ngày rồi tự ẩn. */
export function ObjectiveTracker() {
  const g = useGame((s) => s);
  const act = useActions();
  const cur = currentObjective(g);
  if (!g.settings.hints) return null;

  if (!cur) {
    if (g.onboarding.dismissed) return null;
    const open = questViews(g).filter((q) => !q.claimed);
    if (open.length === 0) return null;
    return (
      <div className="objective done-all">
        <span className="obj-text">🎉 Xong mục tiêu người mới! Còn <b>{open.length}</b> nhiệm vụ ngày — hoặc ra Bản đồ mở khu mới.</span>
        <button className="btn sm primary" onClick={() => useUiStore.getState().setTab('quests')}>📜 Nhiệm vụ</button>
        <button className="btn sm" aria-label="Ẩn gợi ý" onClick={act.dismissOnboarding}>✕</button>
      </div>
    );
  }

  const { def, index, total, done } = cur;
  const note = index < 3 ? OBJECTIVE_NOTES[def.id] : undefined;
  const go = () => {
    if (!def.go) return;
    const ui = useUiStore.getState();
    if (def.go.sub) ui.setBaseSub(def.go.sub);
    ui.setTab(def.go.tab);
  };
  return (
    <div className={`objective ${done ? 'ready' : ''}`}>
      <div className="obj-text">
        <span className="obj-step">🎯 {index + 1}/{total}</span> <b>{def.title}</b>
        <div className="small muted">{done ? 'Hoàn thành! Nhận thưởng nào.' : def.hint}</div>
        {note && <div className="obj-note"><span aria-hidden>{note.icon}</span><span><b>{note.who}:</b> “{note.text}”</span></div>}
      </div>
      <span className="obj-reward">{rewardText(def.reward)}</span>
      {done
        ? <button className="btn sm primary guide-pulse" onClick={act.claimObjective}>Nhận</button>
        : def.go && <button className="btn sm" onClick={go}>{def.go.label} ›</button>}
    </div>
  );
}
