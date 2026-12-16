import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { isMuted, setMusicContext, setMuted, subscribeMuted } from '@/audio/audio';
import { BALANCE, foodNeedOf, levelOfXp, maxHpOf } from '@/core/balance';
import { isNightAt } from '@/systems/clock';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { Tutorial } from '../components/Tutorial';
import { type TabId, useUiStore } from '@/store/uiStore';
import { AdOverlay } from '../components/AdOverlay';
import { ProgressBar } from '../components/ProgressBar';
import { Toasts } from '../components/Toasts';
import { canFullscreen, fmt, isIOS, isStandalone, isPortraitPhone, isWeakDevice, enterFullscreenLandscape, toggleFullscreen, exitFullscreen, isFullscreenNow, subscribeFullscreen } from '../format';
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
import { ProfileModal } from '../components/ProfileModal';
import { SettingsModal } from '../components/SettingsModal';
import { DaySplash } from '../components/DaySplash';
import { LevelUpOverlay, XpBar } from '../components/Level';
import { CharacterModal } from '../components/CharacterModal';
import { currentObjective, guideOf } from '@/systems/onboarding';
import { chestStatus } from '@/systems/ads';
import { getWeapon } from '@/data/weapons';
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

/** Điện thoại cầm dọc: nhắc xoay ngang (không chặn khi đã ngang). */
function RotatePrompt() {
  const [portrait, setPortrait] = useState(isPortraitPhone);
  const [skip, setSkip] = useState(false);
  useEffect(() => {
    const on = () => setPortrait(isPortraitPhone());
    window.addEventListener('resize', on); window.addEventListener('orientationchange', on);
    return () => { window.removeEventListener('resize', on); window.removeEventListener('orientationchange', on); };
  }, []);
  if (!portrait || skip) return null;
  return (
    <div className="rotate-prompt" role="dialog" aria-label="Xoay ngang điện thoại">
      <div className="rotate-ico" aria-hidden>📱</div>
      <p>Xoay ngang điện thoại để điều khiển &amp; chơi dễ dàng hơn</p>
      <button className="btn primary" onClick={enterFullscreenLandscape}>Xoay ngang toàn màn hình</button>
      <button className="link" onClick={() => setSkip(true)}>Để sau</button>
    </div>
  );
}

function TopBar() {
  const [open, setOpen] = useState(false);
  const [setOpenS, setSetOpenS] = useState(false);
  const [more, setMore] = useState(false);
  const g = useGame((s) => s);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const setEnergyOpen = useUiStore((s) => s.setEnergyOpen);
  const setTopupOpen = useUiStore((s) => s.setTopupOpen);
  const isFs = useIsFullscreen();
  const max = maxHpOf(g.day);
  const need = foodNeedOf(g.day);
  const weapon = getWeapon(g.equipped);
  const C = BALANCE.cycle, t = g.cycle.t, night = isNightAt(t);
  const phaseLeft = Math.max(0, Math.ceil((night ? C.daySec + C.nightSec - t : C.daySec - t)));
  const dusk = !night && C.daySec - t <= C.duskWarnSec;
  const level = levelOfXp(g.xp).level;
  const mm = `${Math.floor(phaseLeft / 60)}:${String(phaseLeft % 60).padStart(2, '0')}`;
  return (
    <>
    <header className="topbar" data-tour="topbar">
      <div className="tb-row tb-1">
        <button className="avatar-btn" data-tour="avatar" aria-label={`Hồ sơ, cấp ${level}`} onClick={() => setOpen(true)}>
          <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} female={g.profile.gender === 'female'} own size={40} />
          <span className="lv-badge">{level}</span>
        </button>
        <div className="hp-wrap" aria-label={`Máu ${g.hp}/${max}`}>
          <div className="hp-num"><Icon name="heart" size={16} /> <b>{g.hp}</b><span>/{max}</span></div>
          <ProgressBar value={g.hp} max={max} kind="hp" />
        </div>
        <div className={`clock-chip ${night ? 'night' : ''} ${dusk ? 'warn' : ''}`} title={night ? 'Ban đêm' : 'Ban ngày'}>
          <Icon name="clock" size={18} />
          <span><small>NGÀY {g.day}</small><b>{mm}</b></span>
        </div>
        {isFs && <button className="fs-exit" aria-label="Thoát toàn màn hình" title="Thoát toàn màn hình" onClick={exitFullscreen}>⤡ <span>Thoát toàn màn hình</span></button>}
        <button className="gear-btn" aria-label="Cài đặt" title="Cài đặt" onClick={() => setSetOpenS(true)}><Icon name="gear" size={26} /></button>
      </div>
      <div className="tb-row tb-2">
        <span className="cur cur-gold"><Icon name="gold" size={22} /><b>{fmt(g.gold)}</b><button className="chip-plus" aria-label="Nạp vàng" onClick={() => setTopupOpen(true)}><Icon name="plus" size={18} /></button></span>
        <span className="cur cur-gem"><Icon name="gem" size={22} /><b>{fmt(g.gems)}</b><button className="chip-plus" aria-label="Nạp kim cương" onClick={() => setTopupOpen(true)}><Icon name="plus" size={18} /></button></span>
        <span className="cur cur-energy"><Icon name="energy" size={22} /><b>{g.energy}</b><button className="chip-plus" aria-label="Thêm năng lượng" onClick={() => setEnergyOpen(true)}><Icon name="plus" size={18} /></button></span>
        <button className="more-btn" aria-label={more ? 'Thu gọn' : 'Thông tin thêm'} aria-expanded={more} onClick={() => setMore(!more)}>{more ? '▴' : '▾'}</button>
      </div>
      {more && (
        <div className="tb-more">
          <div className="chips">
            <span className={`chip ${g.resources.food < need ? 'warn' : ''}`} title="Lương thực"><Icon name="food" size={16} /> {g.resources.food}/{need}</span>
            <span className="chip" title="Dân sống sót">👥 {g.survivors.count}/{survivorCap(g)}</span>
            <span className="chip" title="Lính canh tháp"><Icon name="shield" size={16} /> {g.survivors.guards}</span>
            <span className="chip" title="Trang bị">{weapon.icon} {weapon.name}</span>
            <span className="chip" title="Quái đã hạ">🧟 {fmt(g.stats.kills)}</span>
            <button className="chip" style={{ marginLeft: 'auto', cursor: 'pointer' }} aria-label="Bật/tắt âm thanh" onClick={() => setMuted(!muted)}>
              {muted ? '🔇' : '🔊'}
            </button>
          </div>
          <XpBar />
        </div>
      )}
      <div className={`cycle-bar ${night ? 'night' : ''}`}>
        <i style={{ width: `${(night ? (t - C.daySec) / C.nightSec : t / C.daySec) * 100}%` }} />
      </div>
      {dusk && <div className="alert-line">🚨 Đêm đang đến!</div>}
      {g.cycle.night?.attacking && <div className="alert-line">🧱 Rào đang bị tấn công!</div>}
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
  const setTab = useUiStore((s) => s.setTab);
  const setChatOpen = useUiStore((s) => s.setChatOpen);
  const quests = useClaimableQuests();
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
    { icon: <Icon name="quest" size={26} />, label: 'Nhiệm vụ', dot: quests > 0, go: () => setTab('quests') },
    { icon: <Icon name="gift" size={26} />, label: 'Quà', dot: gift, go: () => setTab('shop') },
    { icon: '✉️', label: 'Thư', dot: false, go: () => setChatOpen(true) },
    { icon: <Icon name="bag" size={26} />, label: 'Túi đồ', dot: false, go: () => setTab('inventory') },
  ];
  if (fs) items.push({ icon: isFs ? '⤡' : '⛶', label: isFs ? 'Thoát toàn màn hình' : 'Toàn màn hình', dot: false, go: toggleFullscreen });
  else if (needInstall) items.push({ icon: '📲', label: 'Cài app', dot: false, go: () => setHelp(true) });
  const anyDot = quests > 0 || gift;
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
  const isFs = useIsFullscreen();
  useEffect(() => {
    document.documentElement.dataset.fullscreen = isFs ? 'true' : 'false';
    return () => { delete document.documentElement.dataset.fullscreen; };
  }, [isFs]);
  const claimable = useClaimableQuests();
  const guideTab = useGame((g) => guideOf(g).tab);
  const act = useActions();
  const chatOpen = useUiStore((s) => s.chatOpen);
  const setChatOpen = useUiStore((s) => s.setChatOpen);
  const tutorialOpen = useUiStore((s) => s.tutorialOpen);

  // Người mới: tự chạy hướng dẫn khi vào game lần đầu.
  useEffect(() => { if (!useGameStore.getState().game.seenTutorial && useGameStore.getState().game.settings.hints) useUiStore.getState().setTutorialOpen(true); }, []);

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
      className="app"
      data-fullscreen={isFs ? 'true' : 'false'}
    >
      <RotatePrompt />
      <TopBar />
      {inRun ? (
        <ExpeditionScreen />
      ) : (
        <>
          <main className={`content ${tab === 'map' ? 'map' : ''}`}>
            {tab === 'idle' && <IdleScreen />}
            {tab === 'base' && <BaseScreen />}
            {tab === 'map' && <MapScreen />}
            {tab === 'inventory' && <InventoryScreen />}
            {tab === 'shop' && <ShopScreen />}
            {tab === 'quests' && <QuestsScreen />}
            {tab === 'social' && <SocialScreen />}
            {tab === 'profile' && <ProfileScreen />}
          </main>
          <nav className="tabbar">
            {TABS.map((t) => (
              <button key={t.id} data-tour={`tab-${t.id}`} className={`${tab === t.id ? 'on' : ''} ${!raid && guideTab === t.id && tab !== t.id ? 'guide-pulse' : ''}`} aria-current={tab === t.id ? 'page' : undefined} disabled={!!raid && t.id !== 'map'} onClick={() => setTab(t.id)}>
                <span className="ico"><Icon name={t.icon} size={26} /></span>
                {t.label}
                {t.id === 'quests' && claimable > 0 && <i className="dot" />}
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
      <LevelUpOverlay />
      <CharacterModal />
      <Toasts />
      <AdOverlay />
      {tutorialOpen && <Tutorial />}
    </div>
  );
}
