import type { PoiKind } from '@/data/worldMap';

/** 7 chủng loại quái trong công trình. Mỗi loại có dáng, màu da, trang phục, tư thế & hiệu ứng riêng. */
export type Species = 'walker' | 'crawler' | 'runner' | 'brute' | 'spitter' | 'riot' | 'boss';

export interface MonView {
  sp: Species; seed: number; poiKind: PoiKind;
  /** Tâm quái trên màn hình (px) và cỡ ô (px). */
  px: number; py: number; s: number; size: number;
  t: number; face: 1 | -1; moving: boolean;
  /** 0..1 */ hpFrac: number;
  hit: number; dead: number;
  /** 1 → 0: đòn vừa tung (nhào tới). */ atk: number;
  /** 0..1: gồng phun axit. */ charge: number;
}

const SKINS = ['#7d9468', '#8aa07a', '#9a9f7c', '#6f8a74', '#a3a58a', '#86917a'];
const CASUAL = ['#5a4a6a', '#6a5a3a', '#3a4a5a', '#6a3a3a', '#4a5a4a', '#7a6a50'];

type C = CanvasRenderingContext2D;

const limb = (c: C, x1: number, y1: number, x2: number, y2: number, w: number, col: string) => {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
};
const blob = (c: C, x: number, y: number, rx: number, ry: number, col: string, rot = 0) => {
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill();
};
const poly = (c: C, pts: number[], col: string) => {
  c.fillStyle = col; c.beginPath(); c.moveTo(pts[0]!, pts[1]!);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
  c.closePath(); c.fill();
};
const glow = (c: C, x: number, y: number, r: number, col: string, a = 1) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.globalAlpha *= a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha /= a || 1;
};
const eye = (c: C, x: number, y: number, r: number, col: string) => {
  glow(c, x, y, r * 3.2, col, 0.55); c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = '#fff'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.35, 0, 7); c.fill();
};
const rnd = (seed: number, k: number) => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const wound = (c: C, x: number, y: number, r: number) => { blob(c, x, y, r, r * 0.7, '#5a0d0d'); blob(c, x + r * 0.15, y, r * 0.55, r * 0.35, '#b01818'); };
/** Vá áo rách lộ da: tam giác răng cưa. */
const rip = (c: C, x: number, y: number, w: number, h: number, skin: string) => {
  poly(c, [x, y, x + w * 0.35, y + h * 0.2, x + w * 0.6, y, x + w, y + h * 0.3, x + w * 0.7, y + h * 0.6, x + w * 0.9, y + h, x + w * 0.3, y + h * 0.75, x, y + h * 0.9], skin);
  c.fillStyle = 'rgba(70,0,0,.35)'; c.fillRect(x + w * 0.2, y + h * 0.45, w * 0.5, h * 0.12);
};

interface Rig {
  torsoW: number; hipW: number; lean: number; headR: number; headY: number; headTilt: number;
  skin: string; skinDk: string; cloth: string; clothDk: string; pants: string; boots: string; eye: string;
  armLen: number; armW: number; legW: number; stride: number; limp: number; reach: number; hunch: number;
  bob: number; torsoTop: number;
}

/** Bộ xương người chung: chân → tay sau → thân → đầu → tay trước. Phần chi tiết riêng gắn qua hook. */
function humanoid(c: C, v: MonView, o: Rig, hooks: { back?: () => void; torso?: () => void; head?: (hx: number, hy: number) => void; hand?: (hx: number, hy: number) => void }) {
  const ph = v.t * o.stride + v.seed * 6.3, sw = Math.sin(ph), moving = v.moving ? 1 : 0.25;
  const bob = Math.abs(sw) * o.bob * moving, br = Math.sin(v.t * 2.2 + v.seed) * 0.025;
  const lunge = v.atk * 0.45; // thân & tay nhào tới khi tấn công
  const hipY = 0.2, footY = 0.88;
  hooks.back?.();
  // chân (chân thứ hai khập khiễng / lết)
  const f1x = -0.18 + sw * 0.3 * moving, f2x = 0.18 - sw * 0.3 * moving - o.limp * 0.22;
  const f2y = footY - o.limp * 0.12 + Math.max(0, -sw) * 0.06 * moving;
  limb(c, -0.16, hipY - bob, f1x, footY, o.legW, o.pants);
  limb(c, 0.16, hipY - bob, f2x, f2y, o.legW, o.pants);
  limb(c, f1x - 0.02, footY - 0.02, f1x + 0.12, footY + 0.02, o.legW * 0.95, o.boots);
  limb(c, f2x - 0.02, f2y - 0.02, f2x + 0.12 - o.limp * 0.1, f2y + 0.02, o.legW * 0.95, o.boots);
  // tay sau (buông thõng, đung đưa)
  const sx0 = -o.torsoW * 0.42 + o.lean * 0.3 + lunge * 0.3, sy0 = o.torsoTop + 0.1 - bob;
  const backA = 1.35 + Math.sin(ph + 1.2) * 0.25 * moving + o.hunch * 0.2;
  limb(c, sx0, sy0, sx0 + Math.cos(backA) * o.armLen * 0.55, sy0 + Math.sin(backA) * o.armLen * 0.55, o.armW, o.skinDk);
  limb(c, sx0 + Math.cos(backA) * o.armLen * 0.55, sy0 + Math.sin(backA) * o.armLen * 0.55, sx0 + Math.cos(backA - 0.25) * o.armLen, sy0 + Math.sin(backA - 0.25) * o.armLen, o.armW * 0.9, o.skinDk);
  // thân
  const tx = o.lean * 0.3 + lunge * 0.25, ty = o.torsoTop - bob + br;
  poly(c, [tx - o.torsoW / 2, ty, tx + o.torsoW / 2, ty, o.hipW / 2, 0.32, -o.hipW / 2, 0.32], o.cloth);
  poly(c, [tx - o.torsoW / 2, ty, tx - o.torsoW / 2 + 0.12, ty, -o.hipW / 2 + 0.1, 0.32, -o.hipW / 2, 0.32], o.clothDk);
  hooks.torso?.();
  // đầu (trễ hơn thân, nghiêng)
  const hx = o.lean * 0.62 + lunge * 0.55 + Math.sin(ph * 0.5) * 0.03, hy = o.headY - bob + br + o.hunch * 0.12;
  c.save(); c.translate(hx, hy); c.rotate(o.headTilt + Math.sin(v.t * 3 + v.seed) * 0.05);
  hooks.head?.(0, 0);
  c.restore();
  // tay trước vươn ra
  const shx = o.torsoW * 0.4 + o.lean * 0.3 + lunge * 0.3, shy = o.torsoTop + 0.1 - bob;
  const a1 = o.reach - Math.sin(ph * 0.5 + 0.8) * 0.12 * moving - v.atk * 0.25;
  const ex = shx + Math.cos(a1) * o.armLen * 0.55, ey = shy + Math.sin(a1) * o.armLen * 0.55;
  const hnx = shx + Math.cos(a1 - 0.2) * (o.armLen + lunge * 0.4), hny = shy + Math.sin(a1 - 0.2) * (o.armLen + lunge * 0.4);
  limb(c, shx, shy, ex, ey, o.armW, o.skin); limb(c, ex, ey, hnx, hny, o.armW * 0.9, o.skin);
  blob(c, hnx, hny, o.armW * 0.6, o.armW * 0.6, o.skinDk);
  hooks.hand?.(hnx, hny);
}

const rig = (over: Partial<Rig> & Pick<Rig, 'skin' | 'cloth'>): Rig => ({
  torsoW: 0.8, hipW: 0.64, lean: 0.25, headR: 0.38, headY: -0.88, headTilt: 0.18,
  skinDk: '#2b3524', clothDk: 'rgba(0,0,0,.3)', pants: '#2c3340', boots: '#17171b', eye: '#e8f26b',
  armLen: 0.78, armW: 0.2, legW: 0.28, stride: 6, limp: 0, reach: 0.15, hunch: 0, bob: 0.07, torsoTop: -0.55,
  ...over,
});

const shade = (hex: string, k: number) => {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
};

/** Mặt: hộp sọ + hàm hở + mắt. dim = mắt mờ (xác sống thường). */
function face(c: C, o: Rig, jaw: number, mouthCol = '#2a0808', eyeR = 0.06) {
  blob(c, 0, 0, o.headR, o.headR * 1.05, o.skin);
  blob(c, -o.headR * 0.2, -o.headR * 0.3, o.headR * 0.75, o.headR * 0.5, 'rgba(255,255,255,.08)');
  // hàm
  blob(c, o.headR * 0.12, o.headR * (0.55 + jaw * 0.25), o.headR * 0.55, o.headR * (0.28 + jaw * 0.22), mouthCol);
  c.fillStyle = '#d8d4b8';
  for (let i = 0; i < 4; i++) c.fillRect(o.headR * (-0.15 + i * 0.16), o.headR * 0.4, o.headR * 0.09, o.headR * 0.17);
  eye(c, o.headR * 0.18, -o.headR * 0.12, o.headR * eyeR / 0.38 * 0.38, o.eye);
  eye(c, o.headR * 0.62, -o.headR * 0.1, o.headR * eyeR / 0.38 * 0.32, o.eye);
}

// ------------------------------------------------------------------ từng loài

function walker(c: C, v: MonView) {
  const r = (k: number) => rnd(v.seed, k);
  const skin = SKINS[Math.floor(r(1) * SKINS.length)]!;
  const uniform = ({ supermarket: '#a8423a', hospital: '#9fc3cf', gas: '#3b5a8a', factory: '#c98a2a' } as Partial<Record<PoiKind, string>>)[v.poiKind];
  const cloth = r(2) < 0.7 && uniform ? uniform : CASUAL[Math.floor(r(3) * CASUAL.length)]!;
  const o = rig({ skin, skinDk: shade(skin, 0.55), cloth, clothDk: 'rgba(0,0,0,.32)', pants: r(4) < 0.5 ? '#3a3f4a' : '#4a4438', stride: 5, limp: 1, lean: 0.28, headTilt: 0.28 * (r(5) < 0.5 ? 1 : -0.4), reach: 0.08 + r(6) * 0.2, eye: '#dfe86a' });
  humanoid(c, v, o, {
    torso() {
      rip(c, -0.22, -0.4, 0.4, 0.48, skin); wound(c, -0.1, -0.2, 0.09);
      // vạt áo rách tua tủa dưới gấu
      for (let i = 0; i < 4; i++) poly(c, [-0.32 + i * 0.16, 0.3, -0.24 + i * 0.16, 0.3, -0.28 + i * 0.16 + (r(i) - 0.5) * 0.06, 0.42 + r(i + 9) * 0.1], o.cloth);
      if (uniform === '#a8423a' && v.poiKind === 'supermarket') { c.fillStyle = 'rgba(255,255,255,.75)'; c.fillRect(-0.28, -0.46, 0.16, 0.08); } // bảng tên tạp dề
      if (v.poiKind === 'hospital') { c.fillStyle = 'rgba(180,30,30,.5)'; c.fillRect(-0.3, 0.0, 0.5, 0.06); }
    },
    head() {
      face(c, o, 0.3 + Math.sin(v.t * 3 + v.seed) * 0.15);
      // tóc thưa + vết thương trên đầu
      c.fillStyle = r(7) < 0.5 ? '#2a2a24' : '#5a4a30'; c.beginPath(); c.arc(-0.02, -0.06, o.headR * 1.02, Math.PI * 1.05, Math.PI * 1.85); c.fill();
      wound(c, -o.headR * 0.45, -o.headR * 0.1, 0.07);
      if (v.poiKind === 'factory') { c.fillStyle = '#e0b020'; c.beginPath(); c.arc(0, -0.08, o.headR * 1.05, Math.PI, 0); c.fill(); c.fillRect(-o.headR * 1.1, -0.1, o.headR * 2.4, 0.06); }
    },
  });
}

function crawler(c: C, v: MonView) {
  const r = (k: number) => rnd(v.seed, k);
  const skin = SKINS[Math.floor(r(1) * SKINS.length)]!, dk = shade(skin, 0.55);
  const cloth = CASUAL[Math.floor(r(3) * CASUAL.length)]!;
  const ph = v.t * 4.2 + v.seed * 5, sw = Math.sin(ph) * (v.moving ? 1 : 0.2), lung = v.atk * 0.4;
  // thân nằm ngang, kéo lê hạ thân
  const by = 0.55;
  // vệt máu lết phía sau
  c.fillStyle = 'rgba(80,10,10,.45)'; c.beginPath(); c.ellipse(-0.75, by + 0.28, 0.7, 0.08, 0, 0, 7); c.fill();
  // chân cụt / lết sau
  limb(c, -0.55, by + 0.05, -0.95, by + 0.22, 0.2, dk); blob(c, -0.97, by + 0.23, 0.1, 0.07, '#7a1010');
  // thân
  poly(c, [-0.6, by - 0.18, 0.28, by - 0.28, 0.32, by + 0.12, -0.6, by + 0.2], cloth);
  rip(c, -0.15, by - 0.22, 0.3, 0.3, skin); blob(c, -0.4, by - 0.2, 0.08, 0.06, '#8a1414');
  // tay kéo mình (luân phiên)
  limb(c, 0.2, by - 0.15, 0.62 + lung + sw * 0.22, by + 0.2, 0.17, dk);
  limb(c, 0.15, by - 0.1, 0.55 + lung - sw * 0.22, by + 0.22, 0.17, skin);
  blob(c, 0.65 + lung + sw * 0.22, by + 0.22, 0.09, 0.07, dk);
  // đầu ngẩng, miệng há
  c.save(); c.translate(0.36 + lung * 0.5, by - 0.36); c.rotate(-0.2 + Math.sin(v.t * 5 + v.seed) * 0.08);
  const o = rig({ skin, skinDk: dk, cloth, eye: '#e8f26b', headR: 0.33 }); face(c, o, 0.6); c.restore();
}

function runner(c: C, v: MonView) {
  const r = (k: number) => rnd(v.seed, k);
  const skin = ['#b8b09a', '#a9a88e', '#c0ae96'][Math.floor(r(1) * 3)]!;
  // vệt mờ lao nhanh phía sau
  if (v.moving) for (let i = 1; i <= 3; i++) { c.globalAlpha *= 0.28; limb(c, -0.3 - i * 0.28, -0.3 + i * 0.05, -0.55 - i * 0.28, -0.3 + i * 0.05, 0.12, '#cfd6c0'); c.globalAlpha /= 0.28; }
  const o = rig({
    skin, skinDk: shade(skin, 0.5), cloth: r(2) < 0.5 ? '#5a2e2e' : '#3e4a3e', pants: '#2a2a30', stride: 14, lean: 0.62, headR: 0.33, headY: -0.78, headTilt: 0.35,
    torsoW: 0.58, hipW: 0.5, armLen: 0.95, armW: 0.14, legW: 0.2, reach: 0.5, hunch: 1, bob: 0.1, eye: '#ff5a3a', torsoTop: -0.46,
  });
  humanoid(c, v, o, {
    torso() {
      // xương sườn lộ rõ + áo tả tơi
      c.strokeStyle = 'rgba(40,30,20,.55)'; c.lineWidth = 0.035;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-0.16, -0.22 + i * 0.12); c.lineTo(0.2, -0.18 + i * 0.12); c.stroke(); }
      wound(c, 0.1, -0.05, 0.07);
    },
    head() {
      face(c, o, 0.85, '#3a0808', 0.065);
      c.strokeStyle = 'rgba(30,20,10,.5)'; c.lineWidth = 0.03; // đường gân căng
      c.beginPath(); c.moveTo(-0.15, -0.28); c.lineTo(-0.05, -0.1); c.moveTo(0.1, -0.3); c.lineTo(0.18, -0.2); c.stroke();
    },
    hand(x, y) { // móng vuốt dài
      c.strokeStyle = '#e8e2c8'; c.lineWidth = 0.03; c.lineCap = 'round';
      for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.2, y + i * 0.07); c.stroke(); }
    },
  });
}

function brute(c: C, v: MonView) {
  const r = (k: number) => rnd(v.seed, k);
  const skin = ['#a35a52', '#9c6a4a', '#8e5a5e'][Math.floor(r(1) * 3)]!;
  const o = rig({
    skin, skinDk: shade(skin, 0.5), cloth: '#4a3a2c', pants: '#34302c', stride: 3.2, lean: 0.12, headR: 0.27, headY: -0.78, headTilt: 0.04,
    torsoW: 1.35, hipW: 0.9, armLen: 1.05, armW: 0.42, legW: 0.4, reach: 0.55, hunch: 0.6, bob: 0.05, eye: '#ff3b3b', torsoTop: -0.62, limp: 0.3,
  });
  // sàn rung khi giậm
  const stomp = v.moving ? Math.abs(Math.sin(v.t * 3.2 + v.seed * 6.3)) : 0;
  if (stomp > 0.92) { c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, 0.9, 0.9, 0.22, 0, 0, 7); c.stroke(); }
  humanoid(c, v, o, {
    torso() {
      // ngực to, cơ bắp lộ ra khỏi áo gi-lê rách
      blob(c, -0.3, -0.25, 0.32, 0.26, skin); blob(c, 0.3, -0.25, 0.32, 0.26, skin); blob(c, 0, 0.05, 0.4, 0.22, shade(skin, 0.9));
      c.strokeStyle = 'rgba(30,5,5,.5)'; c.lineWidth = 0.025; c.beginPath(); c.moveTo(0, -0.45); c.lineTo(0, 0.2); c.moveTo(-0.5, -0.1); c.lineTo(-0.15, -0.02); c.stroke();
      // gân xanh nổi
      c.strokeStyle = 'rgba(70,90,160,.55)'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(0.3, -0.4); c.quadraticCurveTo(0.45, -0.2, 0.38, 0); c.stroke();
      // dây xích + vải rách chéo ngực
      c.strokeStyle = '#7a7e84'; c.lineWidth = 0.05; c.setLineDash([0.07, 0.04]); c.beginPath(); c.moveTo(-0.6, -0.5); c.lineTo(0.6, 0.2); c.stroke(); c.setLineDash([]);
      for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(200,200,180,.8)'; c.fillRect(-0.45 + i * 0.3, 0.07, 0.15, 0.04); } // chỉ khâu
      wound(c, 0.1, 0.0, 0.09);
    },
    head() {
      // đầu nhỏ, hàm bạnh, ngà
      face(c, o, 0.5 + Math.sin(v.t * 2 + v.seed) * 0.1, '#2a0808', 0.07);
      poly(c, [0.18, 0.2, 0.26, 0.42, 0.3, 0.2], '#efe6c6'); poly(c, [0.46, 0.2, 0.52, 0.4, 0.55, 0.2], '#efe6c6');
      c.strokeStyle = '#3a1010'; c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.15, -0.25); c.lineTo(0.1, -0.05); c.stroke(); // sẹo
    },
    hand(x, y) { blob(c, x, y, 0.3, 0.28, o.skin); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 0.03; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(x + 0.04 + i * 0.07, y - 0.12); c.lineTo(x + 0.04 + i * 0.07, y + 0.1); c.stroke(); } },
  });
}

function spitter(c: C, v: MonView) {
  const r = (k: number) => rnd(v.seed, k);
  const skin = ['#8fb064', '#7fa65a', '#9ab870'][Math.floor(r(1) * 3)]!;
  const pulse = 0.55 + 0.45 * Math.sin(v.t * 3 + v.seed), charge = v.charge;
  const o = rig({
    skin, skinDk: shade(skin, 0.5), cloth: '#46503a', pants: '#2e3a28', stride: 4.5, lean: 0.38, headR: 0.34, headY: -0.78, headTilt: 0.3,
    torsoW: 0.78, armLen: 0.8, armW: 0.19, reach: 0.0, hunch: 0.9, eye: '#d6ff5c', limp: 0.4,
  });
  humanoid(c, v, o, {
    back() { // túi axit phát sáng sau lưng
      const sx = -0.55, sy = -0.35, R = 0.42 + charge * 0.12;
      glow(c, sx, sy, R * 2.8, 'rgba(120,255,60,.75)', 0.5 + 0.5 * pulse + charge * 0.4);
      blob(c, sx, sy, R, R * 0.9, '#6fcb3a'); blob(c, sx - R * 0.15, sy - R * 0.25, R * 0.55, R * 0.4, 'rgba(230,255,170,.75)');
      blob(c, sx + R * 0.35, sy + R * 0.2, R * 0.2, R * 0.15, '#3f8a1c');
      c.strokeStyle = 'rgba(40,90,20,.7)'; c.lineWidth = 0.035; c.beginPath(); c.arc(sx, sy, R, 0.4, 2.6); c.stroke();
    },
    torso() { rip(c, -0.25, -0.35, 0.4, 0.45, skin); wound(c, 0.05, -0.1, 0.08); blob(c, 0.25, -0.15, 0.1, 0.08, '#7cff3a'); },
    head() {
      // cổ họng sưng, mồm nhỏ rỉ axit
      blob(c, 0.0, o.headR * 0.9, 0.2, 0.17 + charge * 0.06, '#9cd96a');
      face(c, o, 0.55 + charge * 0.35, '#3d7a1a', 0.07);
      c.fillStyle = `rgba(150,255,60,${0.6 + charge * 0.4})`; const dy = (v.t * 0.7 + v.seed) % 1;
      c.beginPath(); c.ellipse(0.28, o.headR * (0.8 + dy * 0.7), 0.04, 0.07, 0, 0, 7); c.fill();
    },
    hand(x, y) { blob(c, x, y, 0.1, 0.1, '#9cd96a'); },
  });
}

function riot(c: C, v: MonView) {
  const broken = v.hpFrac < 0.5;
  const o = rig({
    skin: '#8a9680', skinDk: '#3a4430', cloth: '#26303d', pants: '#1f2630', boots: '#0e0f12', stride: 4.2, lean: 0.14, headR: 0.36, headTilt: 0.08,
    torsoW: 0.92, hipW: 0.7, armLen: 0.8, armW: 0.24, legW: 0.3, reach: 0.15, eye: '#ff8a2a', limp: 0.5, bob: 0.05,
  });
  humanoid(c, v, o, {
    torso() {
      // giáp ngực chống bạo động có vết nứt, mảnh vỡ rơi khi hp thấp
      poly(c, [-0.42, -0.5, 0.42, -0.5, 0.36, 0.0, -0.36, 0.0], broken ? '#3d4858' : '#4b5a6e');
      poly(c, [-0.4, -0.5, -0.1, -0.5, -0.14, 0.0, -0.34, 0.0], 'rgba(255,255,255,.1)');
      c.strokeStyle = '#161b22'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(-0.38, -0.25); c.lineTo(0.38, -0.25); c.moveTo(0, -0.5); c.lineTo(0, 0); c.stroke();
      // phù hiệu POLICE bạc màu
      c.fillStyle = 'rgba(210,220,230,.55)'; c.fillRect(-0.3, -0.42, 0.22, 0.05);
      if (broken) { poly(c, [0.15, -0.5, 0.42, -0.5, 0.36, -0.28, 0.24, -0.35, 0.2, -0.2], '#8a9680'); rip(c, 0.1, -0.2, 0.26, 0.2, '#8a9680'); wound(c, 0.28, -0.1, 0.08); c.strokeStyle = '#0b0e12'; c.lineWidth = 0.03; c.beginPath(); c.moveTo(-0.2, -0.5); c.lineTo(-0.05, -0.28); c.lineTo(-0.25, -0.1); c.stroke(); }
      // vai giáp (bên vỡ rơi mất)
      blob(c, -0.46, -0.5, 0.2, 0.14, '#55657a');
      if (!broken) blob(c, 0.46, -0.5, 0.2, 0.14, '#55657a');
      // thắt lưng + gối
      c.fillStyle = '#12151a'; c.fillRect(-0.34, 0.2, 0.68, 0.1); c.fillStyle = '#6a6a50'; c.fillRect(-0.05, 0.2, 0.1, 0.1);
    },
    head() {
      face(c, o, 0.2, '#240808');
      // mũ bảo hiểm + kính che nứt
      c.fillStyle = broken ? '#34404e' : '#3d4a5c'; c.beginPath(); c.arc(0, -0.04, o.headR * 1.16, Math.PI * 0.95, Math.PI * 2.05); c.fill();
      if (!broken) { c.fillStyle = 'rgba(40,70,100,.62)'; c.fillRect(-o.headR * 0.7, -o.headR * 0.38, o.headR * 1.6, o.headR * 0.5); eye(c, o.headR * 0.22, -o.headR * 0.14, 0.05, '#ff8a2a'); eye(c, o.headR * 0.62, -o.headR * 0.12, 0.04, '#ff8a2a'); }
      else { c.strokeStyle = '#0a0d12'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(-0.1, -o.headR); c.lineTo(0.06, -0.12); c.lineTo(-0.04, 0.02); c.stroke(); }
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 0.025; c.beginPath(); c.arc(0, -0.04, o.headR * 1.1, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    },
    hand(x, y) { // dùi cui + khiên vỡ
      c.save(); c.translate(x, y); c.rotate(-0.4 + v.atk * 1.1);
      c.fillStyle = '#16181c'; c.fillRect(-0.04, -0.45, 0.1, 0.55); c.fillStyle = '#c9a23a'; c.fillRect(-0.04, -0.12, 0.1, 0.04);
      c.restore();
      if (!broken) { c.fillStyle = 'rgba(120,170,200,.4)'; c.strokeStyle = '#1b2430'; c.lineWidth = 0.04; c.beginPath(); c.roundRect?.(x - 0.12, y - 0.35, 0.3, 0.7, 0.05); c.fill(); c.stroke(); }
    },
  });
}

function boss(c: C, v: MonView) {
  const pulse = 0.5 + 0.5 * Math.sin(v.t * 2.4);
  const skin = '#6a4a7a', dk = '#2c1838';
  // hào quang tím dưới chân + ngoài thân
  glow(c, 0, 0.6, 2.4, 'rgba(190,60,255,.7)', 0.45 + pulse * 0.35);
  c.strokeStyle = `rgba(210,120,255,${0.25 + pulse * 0.3})`; c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, 0.92, 1.2 + pulse * 0.2, 0.34, 0, 0, 7); c.stroke();
  // bào tử bay lên
  for (let i = 0; i < 6; i++) { const k = (v.t * 0.35 + i / 6) % 1, x = Math.sin(i * 2.3 + v.seed) * 1.0, y = 0.8 - k * 2.4; c.fillStyle = `rgba(220,150,255,${(1 - k) * 0.7})`; c.beginPath(); c.arc(x, y, 0.035 + 0.02 * (i % 2), 0, 7); c.fill(); }
  const o = rig({
    skin, skinDk: dk, cloth: '#33233d', pants: '#241a2c', boots: '#120c16', stride: 3, lean: 0.1, headR: 0.3, headY: -0.9, headTilt: 0.05,
    torsoW: 1.3, hipW: 0.8, armLen: 1.15, armW: 0.4, legW: 0.38, reach: 0.4, hunch: 0.5, bob: 0.05, eye: '#ff2ad0', torsoTop: -0.65, limp: 0.2,
  });
  humanoid(c, v, o, {
    back() { // gai xương sống + cánh tay thứ ba teo tóp
      for (let i = 0; i < 5; i++) poly(c, [-0.5 + i * 0.02, -0.7 + i * 0.22, -0.95 - (i % 2) * 0.2, -0.95 + i * 0.22, -0.55, -0.55 + i * 0.22], '#d9ccdf');
      limb(c, -0.3, -0.45, -0.85, -0.1 + Math.sin(v.t * 3) * 0.1, 0.2, dk); limb(c, -0.85, -0.1, -1.05, 0.25, 0.15, dk);
    },
    torso() {
      // u bướu phát sáng + vết nứt thịt
      glow(c, 0.05, -0.1, 0.8, 'rgba(255,60,200,.8)', 0.5 + pulse * 0.4);
      blob(c, 0.05, -0.1, 0.33, 0.3, '#c0348c'); blob(c, -0.03, -0.18, 0.15, 0.1, 'rgba(255,200,240,.6)');
      c.strokeStyle = `rgba(255,120,220,${0.5 + pulse * 0.4})`; c.lineWidth = 0.04; c.beginPath(); c.moveTo(-0.5, -0.5); c.lineTo(-0.25, -0.2); c.lineTo(-0.4, 0.1); c.moveTo(0.5, -0.45); c.lineTo(0.3, -0.1); c.lineTo(0.45, 0.2); c.stroke();
      // giáp xương trên vai
      blob(c, -0.6, -0.62, 0.3, 0.2, '#d9ccdf', -0.3); blob(c, 0.6, -0.62, 0.3, 0.2, '#d9ccdf', 0.3);
      poly(c, [-0.7, -0.75, -0.62, -1.05, -0.5, -0.75], '#efe6f2'); poly(c, [0.5, -0.75, 0.62, -1.08, 0.7, -0.75], '#efe6f2');
    },
    head() {
      face(c, o, 0.55, '#1a0818', 0.07);
      eye(c, -o.headR * 0.1, -o.headR * 0.5, 0.055, '#ff2ad0'); // mắt thứ ba
      // sừng cong
      c.strokeStyle = '#efe6f2'; c.lineWidth = 0.09; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-0.15, -0.28); c.quadraticCurveTo(-0.5, -0.55, -0.32, -0.95); c.moveTo(0.18, -0.3); c.quadraticCurveTo(0.55, -0.5, 0.45, -0.95); c.stroke();
    },
    hand(x, y) { c.strokeStyle = '#efe6f2'; c.lineWidth = 0.06; c.lineCap = 'round'; for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 0.4, y + i * 0.14); c.stroke(); } blob(c, x, y, 0.2, 0.2, skin); },
  });
}

const DRAW: Record<Species, (c: C, v: MonView) => void> = { walker, crawler, runner, brute, spitter, riot, boss };

/** Vẽ một con quái: bóng đổ, thân (đã lật theo hướng), hiệu ứng trúng đòn / chết. */
export function drawMonster(c: C, v: MonView) {
  if (v.dead > 0 && v.dead > 0.8) return;
  const u = v.s * 0.36 * v.size;
  c.save();
  c.globalAlpha = v.dead > 0 ? Math.max(0, 1 - v.dead / 0.8) : 1;
  blob(c, v.px + u * 0.12, v.py + u * 0.98, u * (v.sp === 'crawler' ? 1.0 : 0.8), u * 0.26, 'rgba(0,0,0,.4)');
  c.translate(v.px, v.py);
  if (v.hit > 0) c.translate((Math.random() - 0.5) * u * 0.14, 0);
  if (v.dead > 0) { c.translate(0, u * 0.9); c.rotate(v.face * Math.min(1, v.dead * 3) * 1.45); c.translate(0, -u * 0.9); }
  c.scale(v.face * u, u);
  DRAW[v.sp](c, v);
  c.restore();
  if (v.hit > 0 && !v.dead) { c.save(); c.fillStyle = `rgba(255,40,30,${Math.min(0.5, v.hit * 3)})`; c.beginPath(); c.ellipse(v.px, v.py, u * 0.6, u * 1.0, 0, 0, 7); c.fill(); c.restore(); }
}
