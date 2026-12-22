import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { getAudioSettings, isMuted, setAudioSettings, setMusicContext, setMuted, subscribeMuted } from '@/audio/audio';
import { BALANCE, IDLE, foodNeedOf, levelOfXp, maxHpOf } from '@/core/balance';
import { crateCount, expReadyCount } from '@/systems/camp';
import { fenceMax, fenceTotal, isNightAt } from '@/systems/clock';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { GuideDialogue, Tutorial } from '../components/Tutorial';
import { type TabId, useUiStore } from '@/store/uiStore';
import { AdOverlay } from '../components/AdOverlay';
import { ProgressBar } from '../components/ProgressBar';
import { RewardFx, Toasts, useCountUp } from '../components/Toasts';
import { canFullscreen, fmt, isIOS, isStandalone, isWeakDevice, toggleFullscreen, isFullscreenNow, subscribeFullscreen } from '../format';
import { Modal } from '../components/Modal';
import { BaseScreen } from '../screens/BaseScreen';
import { ExpeditionScreen } from '../screens/ExpeditionScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { MapScreen } from '../screens/MapScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { QuestsScreen, useClaimableQuests } from '../screens/QuestsScreen';
import { ChestReveal } from '../components/ChestReveal';
import { SocialScreen } from '../screens/SocialScreen';
import { IdleScreen } from '../screens/IdleScreen';
import { IdlePopup } from '../components/IdlePopup';
import { EnergyModal } from '../components/EnergyModal';
import { TopupModal } from '../components/TopupModal';
import { Avatar } from '../components/Avatar';
import { Icon, type IconName } from '../components/Icon';
import { ChatFab } from '../components/ChatPanel';
import { NightReportModal } from '../components/NightReportModal';
import { StoryEvents } from '../components/StoryEvents';
import { ProfileModal } from '../components/ProfileModal';
import { SettingsModal } from '../components/SettingsModal';
import { DaySplash } from '../components/DaySplash';
import { LevelUpOverlay } from '../components/Level';
import { CharacterModal } from '../components/CharacterModal';
import { SHOW_NPC_TUTORIAL } from '@/data/dialogues';
import { currentObjective, guideOf } from '@/systems/onboarding';
import { chestStatus } from '@/systems/ads';
import { survivorCap } from '@/systems/survivors';

const TABS: { id: TabId; icon: IconName; label: string }[] = [
  { id: 'base', icon: 'home', label: 'Căn cứ' },
  { id: 'map', icon: 'map', label: 'Bản đồ' },
  { id: 'quests', icon: 'quest', label: 'Nhiệm vụ' },
  { id: 'shop', icon: 'shop', label: 'Cửa hàng' },
  { id: 'social', icon: 'trophy', label: 'BXH' },
];

/** Áp dụng cài đặt ngay lên <html> (CSS đọc data-attr) – đồ họa, chuyển động, cỡ chữ, nút, tay trái, gợi ý. */
function useApplySettings() {
  const s = useGame((g) => g.settings);
  useEffect(() => {
    const d = document.documentElement.dataset;
    d.gfx = s.quality === 'auto' ? (isWeakDevice() ? 'low' : 'high') : s.quality;
    d.motion = s.reduceMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'reduce' : 'full';
    d.font = s.fontSize; d.btn = s.btnSize; d.hand = s.leftHand ? 'left' : 'right'; d.hints = s.hints ? 'on' : 'off';
  }, [s]);
}

/** Trạng thái toàn màn hình thời gian thực (fullscreenchange/webkitfullscreenchange). */
const useIsFullscreen = () => useSyncExternalStore(subscribeFullscreen, isFullscreenNow, () => false);

function TopBar() {
  const [open, setOpen] = useState(false);
  const [setOpenS, setSetOpenS] = useState(false);
  const fsOk = canFullscreen();
  const g = useGame((s) => s);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const musicOn = useSyncExternalStore(subscribeMuted, () => getAudioSettings().musicOn);
  const setEnergyOpen = useUiStore((s) => s.setEnergyOpen);
  const setTopupOpen = useUiStore((s) => s.setTopupOpen);
  const isFs = useIsFullscreen();
  const goldShown = useCountUp(g.gold), gemsShown = useCountUp(g.gems);
  const max = maxHpOf(g.day);
  const C = BALANCE.cycle, t = g.cycle.t, night = isNightAt(t);
  const phaseLeft = Math.max(0, Math.ceil((night ? C.daySec + C.nightSec - t : C.daySec - t)));
  const dusk = !night && C.daySec - t <= C.duskWarnSec;
  const level = levelOfXp(g.xp).level;
  const mm = `${Math.floor(phaseLeft / 60)}:${String(phaseLeft % 60).padStart(2, '0')}`;
  const tab = useUiStore((s) => s.raid ? 'map' : s.tab);
  return (
    <>
    <header className="topbar" data-tour="topbar">
      <button className="avatar-btn" data-tour="avatar" aria-label={`Hồ sơ, cấp ${level}`} onClick={() => setOpen(true)}>
        <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={28} />
        <span className="lv-badge">{level}</span>
      </button>
      <div className="hp-wrap" aria-label={`Máu ${g.hp}/${max}`}>
        <div className="hp-num"><Icon name="heart" size={16} /> <b>{g.hp}</b><span>/{max}</span></div>
        <ProgressBar value={g.hp} max={max} kind="hp" />
      </div>
      <div className={`clock-chip ${night ? 'night' : ''} ${dusk ? 'warn' : ''}`} title={night ? 'Ban đêm' : 'Ban ngày'}>
        <Icon name={night ? 'clock' : 'clock'} size={16} />
        <span>N{g.day} · <b>{mm}</b></span>
      </div>
      {(dusk || g.cycle.night?.attacking) && <span className="tb-alert" title={g.cycle.night?.attacking ? 'Rào đang bị tấn công' : 'Đêm đang đến'}>🚨</span>}
      {tab === 'base' && (
        <div className="base-resources" aria-label="Tài nguyên căn cứ">
          <span title="Lương thực"><i>🥫</i><b>{g.resources.food}/{foodNeedOf(g.day)}</b></span>
          <span title="Tường rào"><i>🧱</i><b>{Math.round(fenceTotal(g))}/{fenceMax(g)}</b></span>
          <span title="Dân sống sót"><i>👥</i><b>{g.survivors.count}/{survivorCap(g)}</b></span>
          <span title="Kỷ lục ngày"><i>🏆</i><b>N{g.bestDay}</b></span>
        </div>
      )}
      <span className="tb-gap" />
      <button className="cur cur-gold" aria-label="Nạp vàng" onClick={() => setTopupOpen(true)}><Icon name="gold" size={16} /><b>{fmt(goldShown)}</b></button>
      <button className="cur cur-gem" aria-label="Nạp kim cương" onClick={() => setTopupOpen(true)}><Icon name="gem" size={16} /><b>{fmt(gemsShown)}</b></button>
      <button className="cur cur-energy" aria-label="Thêm năng lượng" onClick={() => setEnergyOpen(true)}><Icon name="energy" size={16} /><b>{g.energy}</b></button>
      <button className="tb-ico" aria-label="Bật/tắt nhạc nền" aria-pressed={musicOn && !muted} onClick={() => { if (muted) setMuted(false); setAudioSettings({ musicOn: !musicOn || muted }); }}>{musicOn && !muted ? '🎵' : '🔕'}</button>
      {fsOk && <button className="tb-ico fs-btn" aria-label={isFs ? 'Thoát toàn màn hình' : 'Toàn màn hình'} onClick={toggleFullscreen}>{isFs ? '⤡' : '⛶'}</button>}
      <button className="gear-btn" aria-label="Cài đặt" title="Cài đặt" onClick={() => setSetOpenS(true)}><Icon name="gear" size={20} /></button>
      <div className={`cycle-bar ${night ? 'night' : ''}`}>
        <i style={{ width: `${(night ? (t - C.daySec) / C.nightSec : t / C.daySec) * 100}%` }} />
      </div>
    </header>
    {open && <ProfileModal onClose={() => setOpen(false)} />}
    {setOpenS && <SettingsModal onClose={() => setSetOpenS(false)} />}
    </>
  );
}

/** Một nút menu nổi (góc dưới phải) mở ra: Nhiệm vụ, Quà, Thư, Túi đồ, Toàn màn hình / Cài app. */
function QuickMenu() {
  const [open, setOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const setTab = useUiStore((s) => s.setTab);
  const setChatOpen = useUiStore((s) => s.setChatOpen);
  const quests = useClaimableQuests();
  const crates = useGame((g) => crateCount(g));
  const gift = useGame((g) => (chestStatus(g).left > 0 && chestStatus(g).waitMs <= 0) || !!currentObjective(g)?.done);
  const fs = canFullscreen();
  const isFs = useIsFullscreen();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  const needInstall = !fs && !isStandalone();
  const items: { icon: ReactNode; label: string; dot: boolean; go: () => void }[] = [
    { icon: <Icon name="gear" size={26} />, label: 'Cài đặt', dot: false, go: () => setSettingsOpen(true) },
    { icon: <Icon name="quest" size={26} />, label: 'Nhiệm vụ', dot: quests > 0 || crates > 0, go: () => setTab('quests') },
    { icon: <Icon name="gift" size={26} />, label: 'Quà', dot: gift, go: () => setTab('shop') },
    { icon: '✉️', label: 'Thư', dot: false, go: () => setChatOpen(true) },
    { icon: <Icon name="bag" size={26} />, label: 'Túi đồ', dot: false, go: () => setTab('inventory') },
  ];
  if (fs) items.push({ icon: isFs ? '⤡' : '⛶', label: isFs ? 'Thoát toàn màn hình' : 'Toàn màn hình', dot: false, go: toggleFullscreen });
  else if (needInstall) items.push({ icon: '📲', label: 'Cài app', dot: false, go: () => setHelp(true) });
  const anyDot = quests > 0 || crates > 0 || gift;
  return (
    <>
      <div className="quick-menu" ref={ref}>
        {open && (
          <div className="qm-list">
            {items.map((i) => (
              <button key={i.label} className="qm-item" onClick={() => { setOpen(false); i.go(); }}>
                <span className="qm-ico">{i.icon}</span><span>{i.label}</span>{i.dot && <i className="dot" />}
              </button>
            ))}
          </div>
        )}
        <button className="qm-fab" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '✕' : '☰'}{!open && anyDot && <i className="dot" />}</button>
      </div>
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
      {help && (
        <Modal title="📲 Thêm vào Màn hình chính" onClose={() => setHelp(false)}>
          {isIOS()
            ? <p>Trên iPhone/iPad: bấm <b>Chia sẻ</b> (biểu tượng ⬆️ trong Safari) → <b>Thêm vào Màn hình chính</b>. Mở game từ biểu tượng mới để chơi như ứng dụng, không thanh địa chỉ.</p>
            : <p>Mở menu trình duyệt → <b>Cài đặt ứng dụng / Thêm vào Màn hình chính</b> để chơi như ứng dụng.</p>}
          <p className="muted">💡 Xoay ngang điện thoại để có không gian chơi rộng hơn (không bắt buộc).</p>
          <button className="btn block primary" onClick={() => setHelp(false)}>Đã hiểu</button>
        </Modal>
      )}
    </>
  );
}

export function AppShell() {
  const tab = useUiStore((s) => s.raid ? 'map' : s.tab); // đang chuẩn bị/đánh Raid → coi như đang ở Bản đồ
  const raid = useUiStore((s) => s.raid);
  const setTab = useUiStore((s) => s.setTab);
  const inRun = useGame((g) => g.run !== null);
  const bossRun = useGame((g) => !!g.run?.enemy?.boss);
  const night = useGame((g) => isNightAt(g.cycle.t));
  // Nhạc nền theo ngữ cảnh: chiến đấu/boss đè lên căn cứ (ngày/đêm) và bản đồ.
  useEffect(() => {
    setMusicContext(inRun ? (bossRun ? 'boss' : 'battle') : tab === 'map' ? 'map' : night ? 'base-night' : 'base-day');
  }, [inRun, bossRun, tab, night]);
  useApplySettings();
  // Rung ngắn khi chạm nút (nếu thiết bị hỗ trợ và đã bật "Rung" trong Cài đặt).
  useEffect(() => {
    const h = (e: PointerEvent) => {
      const b = (e.target as Element | null)?.closest?.('button:not(:disabled)');
      if (b && getAudioSettings().vibrate && !isMuted() && 'vibrate' in navigator) try { navigator.vibrate(5); } catch { /* bỏ qua */ }
    };
    document.addEventListener('pointerdown', h, true);
    return () => document.removeEventListener('pointerdown', h, true);
  }, []);
  const isFs = useIsFullscreen();
  useEffect(() => {
    document.documentElement.dataset.fullscreen = isFs ? 'true' : 'false';
    return () => { delete document.documentElement.dataset.fullscreen; };
  }, [isFs]);
  const claimable = useClaimableQuests();
  const crates = useGame((g) => crateCount(g)), expDone = useGame((g) => expReadyCount(g)), idleReady = useGame((g) => (g.idle?.banked ?? 0) >= IDLE.claimMinSec * 1000);
  const guideTab = useGame((g) => guideOf(g).tab);
  const act = useActions();
  const chatOpen = useUiStore((s) => s.chatOpen);
  const setChatOpen = useUiStore((s) => s.setChatOpen);
  const tutorialOpen = useUiStore((s) => s.tutorialOpen);
  const tutorialRun = useUiStore((s) => s.tutorialRun);

  // Người mới: tự chạy hướng dẫn khi vào game lần đầu.
  useEffect(() => { if (SHOW_NPC_TUTORIAL && !useGameStore.getState().game.seenTutorial && useGameStore.getState().game.settings.hints) useUiStore.getState().setTutorialOpen(true); }, []);

  // Đồng hồ ngày-đêm: chỉ chạy khi game đang hiển thị; mở game / quay lại tab thì chốt ngày thật.
  useEffect(() => {
    act.openGame();
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now(), dt = (now - last) / 1000;
      last = now;
      if (!document.hidden) { act.checkDays(); if (!useUiStore.getState().tutorialOpen) act.tick(dt); }
    }, 1000);
    // Ẩn/đóng tab: chốt mốc thời gian (lưu lastSeen/energyAt); hiện lại: tính thời gian trôi qua + popup thu hoạch.
    const onVis = () => { last = performance.now(); if (!document.hidden) act.checkDays(); act.syncTime(); };
    const onHide = () => act.syncTime();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', onVis); window.removeEventListener('pagehide', onHide); };
  }, [act]);

  return (
    <div
      className="app app-shell"
      data-screen={tab}
      data-fullscreen={isFs ? 'true' : 'false'}
    >
      <TopBar />
      {inRun ? (
        <ExpeditionScreen />
      ) : (
        <>
          <main className={`content ${tab === 'map' ? 'map map-screen' : ''}`} data-screen={tab}>
            {tab === 'idle' && <IdleScreen />}
            {tab === 'base' && <BaseScreen />}
            {tab === 'map' && <MapScreen />}
            {tab === 'inventory' && <InventoryScreen />}
            {tab === 'shop' && <ShopScreen />}
            {tab === 'quests' && <QuestsScreen />}
            {tab === 'social' && <SocialScreen />}
            {tab === 'profile' && <ProfileScreen />}
          </main>
          <nav className="tabbar" aria-label="Điều hướng chính">
            {TABS.map((t) => (
              <button key={t.id} data-tour={`tab-${t.id}`} className={`${tab === t.id ? 'on' : ''} ${!raid && guideTab === t.id && tab !== t.id ? 'guide-pulse' : ''}`} aria-current={tab === t.id ? 'page' : undefined} disabled={!!raid && t.id !== 'map'} onClick={() => setTab(t.id)}>
                <span className="ico"><Icon name={t.icon} size={22} /></span>
                {t.label}
                {((t.id === 'quests' && (claimable > 0 || crates > 0)) || (t.id === 'map' && expDone > 0) || (t.id === 'idle' && idleReady)) && <i className="dot" />}
              </button>
            ))}
          </nav>
        </>
      )}
      {!inRun && <QuickMenu />}
      {!inRun && tab !== 'social' && <ChatFab open={chatOpen} setOpen={setChatOpen} />}
      <IdlePopup />
      <EnergyModal />
      <TopupModal />
      <ChestReveal />
      <NightReportModal />
      <DaySplash />
      <StoryEvents />
      <LevelUpOverlay />
      <CharacterModal />
      <Toasts />
      <RewardFx />
      <AdOverlay />
      {SHOW_NPC_TUTORIAL && tutorialOpen && <Tutorial key={tutorialRun} />}
      {SHOW_NPC_TUTORIAL && !inRun && <GuideDialogue />}
    </div>
  );
}
