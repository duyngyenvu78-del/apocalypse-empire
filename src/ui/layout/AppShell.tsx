import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { isMuted, setMusicContext, setMuted, subscribeMuted } from '@/audio/audio';
import { BALANCE, foodNeedOf, maxHpOf } from '@/core/balance';
import { isNightAt } from '@/systems/clock';
import { useActions, useGame, useGameStore } from '@/store/gameStore';
import { Tutorial } from '../components/Tutorial';
import { type TabId, useUiStore } from '@/store/uiStore';
import { AdOverlay } from '../components/AdOverlay';
import { ProgressBar } from '../components/ProgressBar';
import { Toasts } from '../components/Toasts';
import { fmt, isWeakDevice } from '../format';
import { BaseScreen } from '../screens/BaseScreen';
import { ExpeditionScreen } from '../screens/ExpeditionScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { MapScreen } from '../screens/MapScreen';
import { ShopScreen } from '../screens/ShopScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { QuestsScreen, useClaimableQuests } from '../screens/QuestsScreen';
import { SocialScreen } from '../screens/SocialScreen';
import { IdleScreen } from '../screens/IdleScreen';
import { IdlePopup } from '../components/IdlePopup';
import { EnergyModal } from '../components/EnergyModal';
import { TopupModal } from '../components/TopupModal';
import { idleFull } from '@/systems/idle';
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
  { id: 'idle', icon: 'clock', label: 'Treo' },
  { id: 'base', icon: 'home', label: 'Căn cứ' },
  { id: 'map', icon: 'map', label: 'Bản đồ' },
  { id: 'quests', icon: 'quest', label: 'Nhiệm vụ' },
  { id: 'inventory', icon: 'bag', label: 'Túi đồ' },
  { id: 'shop', icon: 'shop', label: 'Cửa hàng' },
  { id: 'social', icon: 'trophy', label: 'Xã hội' },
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

function TopBar() {
  const [open, setOpen] = useState(false);
  const [setOpenS, setSetOpenS] = useState(false);
  const g = useGame((s) => s);
  const muted = useSyncExternalStore(subscribeMuted, isMuted);
  const setEnergyOpen = useUiStore((s) => s.setEnergyOpen);
  const setTopupOpen = useUiStore((s) => s.setTopupOpen);
  const max = maxHpOf(g.day);
  const need = foodNeedOf(g.day);
  const weapon = getWeapon(g.equipped);
  const C = BALANCE.cycle, t = g.cycle.t, night = isNightAt(t);
  const phaseLeft = Math.max(0, Math.ceil((night ? C.daySec + C.nightSec - t : C.daySec - t)));
  const dusk = !night && C.daySec - t <= C.duskWarnSec;
  return (
    <>
    <header className="topbar" data-tour="topbar">
      <div className="topbar-row">
        <button className="avatar-btn" data-tour="avatar" aria-label="Hồ sơ" onClick={() => setOpen(true)}>
          <Avatar frameId={g.cosmetics.equipped.frame} characterId={g.equippedCharacter} outfitId={g.equippedOutfit} imageUrl={g.profile.avatarUrl} size={40} />
        </button>
        <div className="day-badge">NGÀY <b>{g.day}</b></div>
        <div className="hp-wrap">
          <ProgressBar value={g.hp} max={max} kind="hp" label={<><Icon name="heart" size={14} /> {g.hp}/{max}</>} />
        </div>
        <button className="gear-btn" aria-label="Cài đặt" title="Cài đặt" onClick={() => setSetOpenS(true)}><Icon name="gear" size={20} /></button>
      </div>
      <div className="chips">
        <span className={`chip ${dusk ? 'warn' : ''}`}>{night ? '🌙' : '☀️'} {Math.floor(phaseLeft / 60)}:{String(phaseLeft % 60).padStart(2, '0')}</span>
        <span className="chip" title="Dân sống sót">👥 {g.survivors.count}/{survivorCap(g)}</span>
        <span className="chip" title="Lính canh tháp"><Icon name="shield" size={14} /> {g.survivors.guards}</span>
        <span className="chip" title="Trang bị">{weapon.icon} {weapon.name}</span>
        <span className="chip" title="Quái đã hạ">🧟 {fmt(g.stats.kills)}</span>
        <button className="chip" style={{ marginLeft: 'auto', cursor: 'pointer' }} aria-label="Bật/tắt âm thanh" onClick={() => setMuted(!muted)}>
          {muted ? '🔇' : '🔊'}
        </button>
      </div>
      <div className="chips sub">
        <span className="chip chip-energy"><Icon name="energy" size={15} /> {g.energy}<button className="chip-plus" aria-label="Thêm năng lượng" onClick={() => setEnergyOpen(true)}>+</button></span>
        <span className="chip chip-gold"><Icon name="gold" size={15} /> {fmt(g.gold)}<button className="chip-plus" aria-label="Nạp vàng" onClick={() => setTopupOpen(true)}>+</button></span>
        <span className="chip chip-gem"><Icon name="gem" size={15} /> {fmt(g.gems)}<button className="chip-plus" aria-label="Nạp kim cương" onClick={() => setTopupOpen(true)}>+</button></span>
        <span className={`chip ${g.resources.food < need ? 'warn' : ''}`}><Icon name="food" size={14} /> {g.resources.food}/{need}</span>
      </div>
      <XpBar />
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

/** Lối tắt nhỏ ở lề phải; chấm đỏ khi có thứ chưa nhận. (Chưa có hệ thống thư nên ✉️ chỉ mở chat.) */
function EdgeTabs() {
  const setTab = useUiStore((s) => s.setTab);
  const setChatOpen = useUiStore((s) => s.setChatOpen);
  const quests = useClaimableQuests();
  const gift = useGame((g) => (chestStatus(g).left > 0 && chestStatus(g).waitMs <= 0) || !!currentObjective(g)?.done);
  const items: { icon: ReactNode; label: string; dot: boolean; go: () => void }[] = [
    { icon: <Icon name="quest" size={20} />, label: 'Nhiệm vụ', dot: quests > 0, go: () => setTab('quests') },
    { icon: '🎁', label: 'Quà', dot: gift, go: () => setTab('shop') },
    { icon: '✉️', label: 'Thư', dot: false, go: () => setChatOpen(true) },
    { icon: <Icon name="bag" size={20} />, label: 'Túi đồ', dot: false, go: () => setTab('inventory') },
  ];
  return (
    <div className="edge-tabs">
      {items.map((i) => (
        <button key={i.label} aria-label={i.label} title={i.label} onClick={i.go}>{i.icon}{i.dot && <i className="dot" />}</button>
      ))}
    </div>
  );
}

export function AppShell() {
  const tab = useUiStore((s) => s.tab);
  const setTab = useUiStore((s) => s.setTab);
  const inRun = useGame((g) => g.run !== null);
  const bossRun = useGame((g) => !!g.run?.enemy?.boss);
  const night = useGame((g) => isNightAt(g.cycle.t));
  // Nhạc nền theo ngữ cảnh: chiến đấu/boss đè lên căn cứ (ngày/đêm) và bản đồ.
  useEffect(() => {
    setMusicContext(inRun ? (bossRun ? 'boss' : 'battle') : tab === 'map' ? 'map' : night ? 'base-night' : 'base-day');
  }, [inRun, bossRun, tab, night]);
  useApplySettings();
  const claimable = useClaimableQuests();
  const idleDot = useGame(idleFull);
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
    >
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
              <button key={t.id} data-tour={`tab-${t.id}`} className={`${tab === t.id ? 'on' : ''} ${guideTab === t.id && tab !== t.id ? 'guide-pulse' : ''}`} onClick={() => setTab(t.id)}>
                <span className="ico"><Icon name={t.icon} size={22} /></span>
                {t.label}
                {t.id === 'quests' && claimable > 0 && <i className="dot" />}
                {t.id === 'idle' && idleDot && <i className="dot" />}
              </button>
            ))}
          </nav>
        </>
      )}
      {!inRun && <EdgeTabs />}
      {!inRun && tab !== 'social' && <ChatFab open={chatOpen} setOpen={setChatOpen} />}
      <IdlePopup />
      <EnergyModal />
      <TopupModal />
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
