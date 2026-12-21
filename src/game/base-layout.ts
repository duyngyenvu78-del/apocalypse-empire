/**
 * Bố cục Căn cứ theo tọa độ CHUẨN HÓA (0..1) trên khung thế giới cố định WORLD_W × WORLD_H.
 * Chỉ là dữ liệu hình học — không chứa logic game/save. Ảnh nền base-bg.webp nên khớp tỉ lệ WORLD_W:WORLD_H.
 */
export const WORLD_W = 640;
export const WORLD_H = 400;
export type N2 = readonly [number, number];
export type NRect = readonly [number, number, number, number]; // x0, y0, x1, y1

/** Đường chân trời (ranh giới trời / đất). */
export const HORIZON = 0.2;
/** Sân trong rào. */
export const YARD = { x0: 0.2, y0: 0.38, x1: 0.8, y1: 0.86 } as const;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const onYard = (a: number, b: number): N2 => [lerp(YARD.x0, YARD.x1, a), lerp(YARD.y0, YARD.y1, b) - 2 / WORLD_H];

/** 12 ô máy: mỗi cạnh 3 ô (trên, phải, dưới, trái). Cạnh dưới dời sang hai bên cổng. */
export const SLOTS: readonly N2[] = (() => {
  const out: N2[] = [];
  for (let side = 0; side < 4; side++) {
    for (const t of side === 2 ? [0.1, 0.24, 0.88] : [0.2, 0.5, 0.8]) {
      out.push(side === 0 ? onYard(t, 0) : side === 1 ? onYard(1, t) : side === 2 ? onYard(t, 1) : onYard(0, t));
    }
  }
  return out;
})();

/** 10 ô công trình/ô khóa ngoài rào: 5 cột trái (spot 0-4), 5 cột phải (spot 5-9). */
export const BUILDING_SPOTS: readonly N2[] = Array.from({ length: 10 }, (_, s): N2 => [
  s < 5 ? 0.095 : 0.905,
  lerp(YARD.y0, YARD.y1, 0.07 + 0.215 * (s % 5)),
]);

/** Cổng giữa cạnh dưới: nửa bề rộng chạm được và độ lấn ra ngoài rào. */
export const GATE = { x: 0.5, y: YARD.y1, halfW: 14 / WORLD_W, out: 14 / WORLD_H } as const;

/** Lửa trại và nhà/lều (tâm), cùng hộp chặn đi qua. */
export const CAMP: N2 = [0.5, lerp(YARD.y0, YARD.y1, 0.52)];
export const HOUSE: N2 = [lerp(YARD.x0, YARD.x1, 0.5 - 0.2), lerp(YARD.y0, YARD.y1, 0.3)];
export const OBSTACLES: readonly NRect[] = [
  [HOUSE[0] - 22 / WORLD_W, HOUSE[1] - 7 / WORLD_H, HOUSE[0] + 22 / WORLD_W, HOUSE[1] + 3 / WORLD_H],
  [CAMP[0] - 9 / WORLD_W, CAMP[1] - 5 / WORLD_H, CAMP[0] + 9 / WORLD_W, CAMP[1] + 4 / WORLD_H],
];

/** Vùng đi được (trong sân, chừa lề) và điểm xuất hiện của nhân vật. */
export const WALK: NRect = [YARD.x0 + 8 / WORLD_W, YARD.y0 + 6 / WORLD_H, YARD.x1 - 8 / WORLD_W, YARD.y1 - 4 / WORLD_H];
export const SPAWN: N2 = [lerp(YARD.x0, YARD.x1, 0.7), lerp(YARD.y0, YARD.y1, 0.5)];

/** Vùng luống đất (lưới `cols` cột, sát đáy sân). */
export const FARM = { cols: 3, topFrac: 0.68, maxSize: 26, gap: 4 } as const;

/** 8 điểm trang trí (kind: thùng / hộp / lốp / đá vụn / cột đèn). */
export type DecorKind = 'barrel' | 'crate' | 'tire' | 'rubble' | 'post';
export const DECOR: readonly { p: N2; kind: DecorKind }[] = [
  { p: [0.14, 0.3], kind: 'rubble' }, { p: [0.87, 0.3], kind: 'barrel' },
  { p: [0.3, 0.33], kind: 'crate' }, { p: [0.72, 0.34], kind: 'tire' },
  { p: [0.12, 0.93], kind: 'tire' }, { p: [0.9, 0.92], kind: 'rubble' },
  { p: [0.36, 0.95], kind: 'barrel' }, { p: [0.66, 0.94], kind: 'crate' },
];

/** Ô đặt cố định cho vật phẩm Cửa hàng (Xây dựng / Trang trí), mỗi vật một ô; chỉ thẩm mỹ. */
export const SHOP_SLOTS: Readonly<Record<string, N2>> = {
  b_watch: [0.16, 0.45], b_tent: [0.84, 0.45], b_well: [0.16, 0.7], b_shed: [0.84, 0.7],
  d_wreck: [0.25, 0.9], d_fire: [0.42, 0.44], d_radio: [0.78, 0.4], d_light: [0.6, 0.4],
};

/** Nguồn sáng/hạt: tia đèn quét đặt ở góc rào trái-trên. */
export const SEARCHLIGHT: N2 = [YARD.x0 - 0.02, YARD.y0 - 0.02];

/** Camera: hệ số phóng thêm trên điện thoại và độ mượt bám theo nhân vật. */
export const CAMERA = { phoneZoom: 1.8, phoneMaxShort: 560, follow: 4 } as const;

/** Vẽ khung neo khi mở với ?debug=layout. */
export function debugLayout(c: CanvasRenderingContext2D, plotRects: readonly (readonly [number, number, number])[]) {
  const X = (n: number) => n * WORLD_W, Y = (n: number) => n * WORLD_H;
  c.save(); c.lineWidth = 1; c.font = '700 7px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const box = (col: string, x: number, y: number, w: number, h: number, label?: string) => {
    c.strokeStyle = col; c.fillStyle = col; c.strokeRect(x, y, w, h); if (label) c.fillText(label, x + w / 2, y + h / 2);
  };
  const pt = (col: string, p: N2, r: number, label: string) => box(col, X(p[0]) - r, Y(p[1]) - r, r * 2, r * 2, label);
  box('#ffd23c', X(YARD.x0), Y(YARD.y0), X(YARD.x1 - YARD.x0), Y(YARD.y1 - YARD.y0), 'sân');
  c.strokeStyle = '#8ff'; c.beginPath(); c.moveTo(0, Y(HORIZON)); c.lineTo(WORLD_W, Y(HORIZON)); c.stroke();
  box('#6f6', X(WALK[0]), Y(WALK[1]), X(WALK[2] - WALK[0]), Y(WALK[3] - WALK[1]), 'đi được');
  SLOTS.forEach((p, i) => pt('#4af', p, 10, String(i)));
  BUILDING_SPOTS.forEach((p, i) => pt('#f8a', p, 13, `B${i}`));
  OBSTACLES.forEach((r, i) => box('#f44', X(r[0]), Y(r[1]), X(r[2] - r[0]), Y(r[3] - r[1]), i ? 'lửa' : 'nhà'));
  box('#fa4', X(GATE.x - GATE.halfW), Y(GATE.y - 0.01), X(GATE.halfW * 2), Y(GATE.out + 0.01), 'cổng');
  DECOR.forEach((d, i) => pt('#c8f', d.p, 6, `d${i}`));
  pt('#fff', SEARCHLIGHT, 5, 'đèn');
  plotRects.forEach(([x, y, s], i) => box('#af6', x, y, s, s, `L${i}`));
  c.restore();
}
