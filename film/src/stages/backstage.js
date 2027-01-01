// 后台。整条街是一块布景板：球撞断拉绳，画着天空的布先掉下来，街面朝球拍倒，球正好从窗洞里露出来。
// 板子后面是一条灯框套灯框的走廊。从 EYE 那一点望过去，每一框看着一样大、一样远近，没有尽头；
// 其实它越往里越小、越挤，地面也越抬越高，长不过二十个球径。球在里面越撞越快，卡进最后一只圈里，再像软木塞一样弹出去。
import { CLS } from '../geom.js';
import { INK, PART, bulb, card, marquee } from '../kit.js';
import { LAYER } from '../art.js';
import { Rally, stroke } from '../rally.js';
import { seen } from '../world.js';
import { PAL } from './zones.js';
import { dock, fix, glide, lens, pitched, prop, room, shoot, strikes, suite, washes } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, red, rust, yellow, orange } = INK;
const O = [0, 0, 0, 0];
const M = { a: tint, a2: blue, b: blue, b2: tint, c: cream, d: cream };
const N = { a: blue, a2: tint, b: tint, b2: blue, c: cream, d: tint };
const paint = (b, set, ink, o = {}) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O, ...o });

// ── 过道的零件，接力那场的引道也用 ────────────────
const stand = (set, { y = 0, z = 0, side, at }, x, v, { turn = 0, k = 1, up = 0 } = {}) => {
  const a = (side < 0 ? Math.PI : 0) + turn;
  const b = set.at(at(x), side);
  b.place([x, y + side * v, z + up], [Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], k);
  b.at = { s: at(x), side };
  return b;
};
// 布景板背面：木框、斜撑、喷字
export function flat(set, b, ink, digit, h = 14, uv) {
  paint(b, set, ink).box(-6.2, 0.4, 0, 6.2, 0.6, h);
  paint(b, set, blue);
  for (const x of [-6.2, -0.2, 5.8]) b.box(x, 0, 0, x + 0.4, 0.4, h);
  for (const z of [0.2, h / 2, h - 0.6]) b.box(-6.2, 0.05, z, 6.2, 0.35, z + 0.4);
  b.tube([[-6, 0.1, 0.4], [-0.2, 0.1, h / 2]], 0.16, 5).tube([[0.2, 0.1, h / 2], [6, 0.1, h - 0.4]], 0.16, 5);
  card(b, set, { x: 3, y: -0.05, z: 2.2, w: 3, h: 4.5, d: 0.08, layer: LAYER.digit + digit, s: -1, side: cream, uv });
}
// 轨道一边的东西。y 是轨道中线，z 是地面高度，at(x) 是 x 那里的路程。deep 为假时只放贴着轨道的一排
export function aisle(set, { from, to, deep = true, i = 0, ...row }) {
  const { side } = row;
  for (let x = from; x < to; x += 8.2, i++) {
    const C = i % 2 ? M : N;
    const b = (v, o) => stand(set, row, x, v, o);
    if (i % 4 === 0) PART.crate(set, b(4.6, { turn: -side * 0.18 }), C, false, { tall: 4 });
    else if (i % 4 === 1) PART.tubes(set, b(4.6, { turn: -side * 0.18 }), C);
    else if (i % 4 === 2) PART.reel(set, b(5.4, { turn: side * 0.7 }), C);
    else {
      PART.crate(set, b(4.6, { turn: -side * 0.18 }), C, false, { tall: 2 });
      PART.tubes(set, b(5, { up: 3.6, k: 0.72 }), C);
    }
    if (!deep) continue;
    // 第二层：叠高的箱子和喇叭背面
    const e = stand(set, row, x + 3.4, 10.5 + (i % 3), { turn: -side * 0.1, k: 1.25 });
    if (i % 3 === 0) PART.speaker(set, e, PAL.paper, false);
    else PART.crate(set, e, i % 2 ? N : M, false, { tall: 5 });
  }
  if (deep) for (let x = from + 4, n = 0; x < to; x += 13, n++) flat(set, stand(set, row, x, 15.5), n % 2 ? tint : cream, (n * 3 + (side > 0 ? 1 : 5)) % 10);
}

// ── 走廊的假透视 ────────────────────────────────
const EYE = [0, -6, 4.4]; // 只有从这里看，它才像没有尽头
const NEAR = 16; // 第一框离眼睛多远，从这里开始作假
const TIGHT = 0.04865;
const STEP = 11; // 看着每隔多远一框
const COUNT = 30;
const OPEN = { w: 17, h: 12, band: 1.4 }; // 看着每一框都这么大
// 看着有 d 远的东西，实际缩成几分之几。东西和它的影像在同一条视线上，直线还是直线
const shrink = (d) => (d <= NEAR ? 1 : (1 + NEAR * TIGHT) / (1 + TIGHT * d));
const onto = ([x, z], d) => { const k = shrink(d); return [x * k, EYE[1] + d * k, EYE[2] + (z - EYE[2]) * k]; };
const ramp = (y) => Math.max(0, EYE[2] * TIGHT * (y - EYE[1] - NEAR)); // 实际的地面抬了多高
const deepAt = (y) => { const r = y - EYE[1]; return r <= NEAR ? r : r / (1 + NEAR * TIGHT - TIGHT * r); };
const FRAMES = Array.from({ length: COUNT }, (_, i) => {
  const d = NEAR + i * STEP;
  const k = shrink(d);
  return { i, d, k, y: EYE[1] + d * k, mid: onto([0, OPEN.h / 2], d), foot: onto([0, 0], d)[2] };
});
// 第 i 框的左右两根柱子，齐球高套着一圈胶圈
const post = (i, side) => { const { k, y } = FRAMES[i]; return { x: side * (OPEN.w + OPEN.band) / 2 * k, y: y + 0.4 * k, r: 0.95 * k }; };
const RING = 28.2; // 最后那只圈在哪，球心卡在这里

// ── 街面 ──────────────────────────────────────
export const K = { FROM: 10610, OUT: 11151 };
const T = { stake: 10637, crack: 10664, slam: 10691, land: 10718, jam: 11044, pop: 11071 };
const HINGE = 7; // 布景板的下沿
const HOLE = { x: -1.5, z: 7, r: 1.55 }; // 窗洞，拍下来正好罩住球
// 竖着的一张面，朝 -y，back 朝 +y。art 是贴图，tile 是几个球径铺一张，stamp 是印满一整面、平躺下来以后从镜头这边读
const sheet = (b, set, ink, [x0, z0, x1, z1], y, { back, art, tile = 7, stamp, ...o } = {}) => {
  paint(b, set, ink, art === undefined ? o : { cls: CLS.SKIN, s: 0, n: art, ...o });
  const n = [0, back ? 1 : -1, 0];
  const q = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  if (back) q.reverse();
  const P = q.map(([x, z]) => [x, y, z]);
  const uv = q.map(([x, z]) => (stamp ? [(x - x0) / (x1 - x0), (z1 - z) / (z1 - z0)] : [x / tile, z / tile]));
  b.tri(P[0], P[1], P[2], n, n, n, uv[0], uv[1], uv[2]);
  b.tri(P[0], P[2], P[3], n, n, n, uv[0], uv[2], uv[3]);
};
// 街面倒了多少，弧度
const fall = (t) => {
  if (t <= T.crack) return t > T.stake ? 0.045 * Math.exp(-(t - T.stake) / 9) * Math.sin((t - T.stake) * 0.5) : 0;
  // 差一帧拍平：越倒越快，屋檐从球前面扫过去的那一瞬落在两帧之间，球不会被挡住整整一帧
  if (t < T.slam) return (Math.PI / 2) * Math.min(1, (t - T.crack) / (T.slam - 1.05 - T.crack)) ** 3.4;
  const k = t - T.slam;
  return Math.PI / 2 - 0.05 * Math.abs(Math.sin(k * 0.42)) * Math.exp(-k / 6);
};
// 一整排房子画在同一块板上。正面是街，背面是帆布和木框
function facade(b, set) {
  const { x: hx, z: hz, r } = HOLE;
  const houses = [[-22, -13.6, 9.8, red, 0], [-13.6, -6.7, 11.6, yellow, 2], [-6.7, 3.7, 11.8, red], [3.7, 10.9, 10.2, blue, 4], [10.9, 22, 11.9, orange, 1]];
  const back = 0.35;
  const round = (x0, z0, x1, z1) => [[x0, z0, hx - r, z1], [hx + r, z0, x1, z1], [hx - r, z0, hx + r, hz - r], [hx - r, hz + r, hx + r, z1]];
  houses.forEach(([x0, x1, h, roof, wall], i) => {
    const face = wall === undefined ? round(x0, 0, x1, h) : [[x0, 0, x1, h]];
    for (const q of face) {
      if (wall === undefined) sheet(b, set, red, q, 0);
      else sheet(b, set, blue, q, 0, { art: LAYER.wall + wall, tile: 7, s: i });
      sheet(b, set, i % 2 ? tint : cream, q, back, { back: true });
    }
    // 屋檐和山墙
    paint(b, set, cream).box(x0, -0.28, h - 0.5, x1, back, h);
    paint(b, set, roof);
    const mid = (x0 + x1) / 2;
    const top = h + (i % 2 ? 1.5 : 2.5);
    b.prism(i % 2 ? [[x0 + 0.6, h], [x1 - 0.6, h], [x1 - 1.6, top], [x0 + 1.6, top]] : [[x0 + 0.4, h], [x1 - 0.4, h], [mid, top]], 0, back, { map: (x, z, y) => [x, y, z], bottom: true });
  });
  // 红房子：窗洞两边各画一扇一样大的假窗，底下是招牌和门
  for (const dx of [-3.45, 0, 3.45]) {
    const x = hx + dx;
    if (dx) {
      sheet(b, set, deep, [x - r * 0.72, hz - r, x + r * 0.72, hz + r], -0.03);
      paint(b, set, cream).box(x - 0.09, -0.12, hz - r, x + 0.09, -0.03, hz + r).box(x - r * 0.72, -0.12, hz - 0.09, x + r * 0.72, -0.03, hz + 0.09);
    }
    const w = dx ? r * 0.72 : r;
    paint(b, set, cream);
    for (const q of [[x - w - 0.28, hz - r - 0.28, x + w + 0.28, hz - r], [x - w - 0.28, hz + r, x + w + 0.28, hz + r + 0.28], [x - w - 0.28, hz - r, x - w, hz + r], [x + w, hz - r, x + w + 0.28, hz + r]]) b.box(q[0], -0.2, q[1], q[2], 0.02, q[3], { bottom: true });
  }
  marquee(b, set, 5, { x: hx, y: -0.4, z: 2, h: 2.7, s: 1 });
  for (const x of [hx - 3.6, hx + 3.6]) sheet(b, set, deep, [x - 0.9, 0, x + 0.9, 3.4], -0.04);
  marquee(b, set, 9, { x: -10.1, y: -0.4, z: 3.6, h: 2.6, s: 2 });
  marquee(b, set, 2, { x: 7.3, y: -0.4, z: 2.4, h: 2.8, s: 1 });
  marquee(b, set, 12, { x: 15.6, y: -0.4, z: 4.2, h: 2.8, s: 2 });
  // 背面的木框
  const beam = (x0, z0, x1, z1) => paint(b, set, blue).box(x0, back, z0, x1, back + 0.3, z1, { bottom: true });
  for (const [x0, x1, h] of houses) { beam(x0 + 0.05, 0, x0 + 0.5, h); beam(x1 - 0.5, 0, x1 - 0.05, h); beam(x0, 0.1, x1, 0.55); beam(x0, h - 0.6, x1, h - 0.1); }
  // 窗洞上沿不钉横木：拍下来以后它挡在镜头和球中间
  for (const q of [[hx - r - 0.45, 0.5, hx - r, 11.3], [hx + r, 0.5, hx + r + 0.45, 11.3], [hx - r, hz - r - 0.45, hx + r, hz - r]]) beam(...q);
  for (const [x0, x1, h] of [houses[1], houses[3]]) paint(b, set, blue).tube([[x0 + 0.5, back + 0.14, 0.5], [x1 - 0.5, back + 0.14, h - 0.6]], 0.17, 6);
  [[-11.6, 5], [5.6, 2], [13.6, 8]].forEach(([x, d]) => sheet(b, set, blue, [x, 3.2, x + 2.7, 7.4], back + 0.04, { back: true, art: LAYER.digit + d, s: -1, stamp: true }));
}

// ── 这一间 ──────────────────────────────────────
const scene = (enter) => {
  const [from, to] = [K.FROM, K.OUT];
  const spots = { r0: post(0, 1), l1: post(1, -1), r2: post(2, 1), l3: post(3, -1), r3: post(3, 1), l4: post(4, -1), r4: post(4, 1), l5: post(5, -1), r6: post(6, 1) };
  const up = [0, -0.0016]; // 走廊的地面是抬着的，球一直在上坡
  const still = [0, 0];
  const down = (x, y) => ({ p: [x, y, 0.05], push: [0, 0, 1] }); // 落在台面上，受力朝上
  const DRAWN = 2.2; // 卡住以后整条走廊往回收，把球拉弓似的往后带多远
  const pull = (t) => DRAWN * smooth((t - T.jam - 3) / 21);
  const play = new Rally({ drag: 0.02, g: up, spots, nodes: [
    { at: from, p: [-3, 0], g: still, drag: 0.05 },
    { at: T.stake, p: [6, 0], by: 'post', id: 'stake', r: 0.9, g: still, drag: 0.04 },
    { at: T.slam, p: [HOLE.x, -1.05], by: 'sill', hop: 1.55, g: still, drag: 0.008, show: { stay: false } },
    { at: T.land, p: [1.9, 8.3], by: 'boards', show: down(1.9, 8.3), g: still, drag: 0.008 },
    { at: 10745, on: 'r0', deg: 190, by: 'frame', frame: 0, drag: 0.028 },
    { at: 10800, on: 'l1', deg: 0, by: 'frame', frame: 1, drag: 0.034 },
    { at: 10854, on: 'r2', deg: 180, by: 'frame', frame: 2, drag: 0.02 },
    { at: 10874, on: 'l3', deg: 0, by: 'frame', frame: 3, soft: 0.8, drag: 0.024 },
    { at: 10908, on: 'r3', deg: 180, by: 'frame', frame: 3, drag: 0.022 },
    { at: 10929, on: 'l4', deg: 0, by: 'frame', frame: 4, soft: 0.8, drag: 0.03 },
    { at: 10962, on: 'r4', deg: 180, by: 'frame', frame: 4, drag: 0.05 },
    { at: 10990, on: 'l5', deg: 0, by: 'frame', frame: 5, drag: 0.045 },
    { at: 11017, on: 'r6', deg: 180, by: 'frame', frame: 6, drag: 0.03 },
    // 斜着碰到圈的一边，三四帧里滑进去卡住
    { at: T.jam, p: [0.14, RING - 0.185], by: 'ring', n: [0, -1], way: (t) => { const s = (1 - clamp((t - T.jam) / 4)) ** 2; return [0.14 * s + 0.03 * Math.sin((t - T.jam) * 1.9) * clamp((t - T.jam) / 24), RING - 0.185 * s - pull(t)]; } },
    { at: T.pop, p: [0, RING - DRAWN], by: 'ring', n: [0, 1], g: still, drag: 0.02 },
    { at: 11097, p: [0, 43], by: 'boards', show: down(0, 43), g: still, drag: 0.012, hop: 1.07 },
    { at: 11124, p: [0, 52], by: 'boards', show: down(0, 52), g: still, drag: 0.012 },
    { at: to, p: [0, 59.6] },
  ] });
  // 地面抬起来以后球也跟着高。弹出去先顺着坡冲到头，从坡沿飞出来，二十来帧落到台面上
  const { spot, at } = play;
  const edge = FRAMES.at(-1).y;
  let off = T.pop;
  while (spot.call(play, off)[1] < edge) off += 1 / 64;
  const rise = ((ramp(edge) - ramp(edge - 1)) * (spot.call(play, off + 0.5)[1] - spot.call(play, off - 0.5)[1]));
  const flight = (k, all = 11097 - off) => ramp(edge) + rise * k - (ramp(edge) + rise * all) * (k / all) ** 2;
  play.spot = (t) => {
    const [x, y, h] = spot.call(play, t);
    return [x, y, t < off ? h + ramp(y) : t < 11097 ? flight(t - off) : h];
  };
  play.at = (t) => { const b = at.call(play, t); const z = t < off ? ramp(b.p[1]) : 0; return { ...b, lift: b.lift - z, shade: [b.p[0], b.p[1], z] }; };
  play.hits.forEach((n) => { n.high = ramp(n.q[1]); });

  const level = { [T.stake]: 'mid', [T.slam]: 'mid', 10745: 'mid', 10800: 'mid', 10854: 'mid', 10908: 'mid', 10962: 'mid', 10990: 'mid', 11017: 'mid', [T.pop]: 'mid' };
  const hits = strikes(play, level);
  const loud = hits.filter((h) => h.level !== 'low');
  const ball = (t) => play.at(clamp(t, from, to)).p;

  // 一个镜头从街上退开、看它倒下来、再推到 EYE，之后只收视角，不动地方：动了就穿帮
  const path = glide([[from, -1.8, -12.2, 3, -8, 38], [10642, 0.6, -20.5, 6.2, -7.5, 38], [T.slam, 0, -20.5, 6.2, -7.5, 38], [10745, ...EYE, -3, 33.5], [T.jam, ...EYE, -1.2, 20], [T.pop, ...EYE, -1.2, 19]]);
  const inside = dock((t) => { const [x, y, z, p, f] = path(t); return pitched([x, y, z], p, f); }, enter, ball, from, 28);
  // 弹出去以后才换到侧面，看见整条走廊有多短
  const jam = seen(shoot({ from, cam: inside }, T.pop - 0.01, hits, play), ball(T.pop - 0.01));
  // 机位在前侧面，圈里的球看得见；眼睛先不动，只转头，再贴着球往前走
  const pan = glide([[T.pop, 15, 37, 4.8, 27, 3.4], [11097, 15, 38.5, 4.6, 38.6, 2.6], [11124, 14.5, 47.6, 3.9, 48.4, 1.8], [to, 13.4, 57, 3.4, 57, 1.2]]);
  const beside = dock((t) => { const [x, y, z, ay, az] = pan(t); return fix([x, y, z], [0, ay, az], 38); }, jam, ball, T.pop, 14);

  // 框子挨打以后拧一下，一框传一框往深处去
  const twists = loud.filter((h) => h.at >= 10745 && h.at < T.jam).map((h, i) => [h.at, play.hits.find((n) => n.at === h.at).frame, i % 2 ? -1 : 1]);
  const twist = (i, t) => twists.reduce((m, [f, j, s]) => { const k = t - f - Math.abs(i - j) * 0.9; return k > 0 ? m + s * 0.13 * Math.sin(k * 0.4) * Math.exp(-k / 9) : m; }, 0);
  // 收弓、放弓，然后从大到小一框压一框倒下去
  const draw = (i, t) => { const w = i / (COUNT - 1); if (t < T.pop) return -pull(t) * w; const k = t - T.pop; return w * (-DRAWN * Math.max(0, 1 - k / 3) + 0.7 * Math.sin(Math.min(k, 20) * 0.5) * Math.exp(-k / 6)); };
  const topple = (i, t) => { const k = clamp((t - T.pop - 2 - i) / 21); return k * k * 1.36; };
  // 第七下球从第六框背后斜着钻进去，原样排的话会从后面几根柱子里穿过去。镜头停在 EYE 的时候，把后面的框沿着视线往里挪、照样放大，
  // 正面看一点不差，给球让出身位。换到侧面以前放回原处
  const yonder = (i, t) => (i > 6 && t >= 10984 && t < T.pop ? 1 + (1.08 * Math.exp((7 - i) * 0.17)) / (FRAMES[i].y - EYE[1]) : 1);

  const apparent = loud.filter((h) => h.at >= T.slam).map((h) => { const d = deepAt(h.p[1]); const k = shrink(d); return { ...h, p: [h.p[0] / k, d + EYE[1], 0] }; });
  const street = { floor: [1, 6, 0, 0], tints: [blue, deep, cream] };
  const carpet = { floor: [3, OPEN.w / 4, 0, 0], ...washesOf(apparent) };
  const cams = [{ from, cam: inside, look: street }, { from: T.slam, cam: inside, look: carpet }, { from: T.pop, cam: beside, look: { floor: carpet.floor, tints: [blue, deep, cream], mono: true, level: 0.62 } }];
  // 卡住球的那一圈中间是空的，球从里头穿过去；地板另量球底离地多高
  const clear = (t) => play.at(t).lift;
  return { name: 'backstage', play, hits, clear, covers: ['ring', 'boards'], ...lens(play, hits, cams, enter), stage: (film) => room(film, {
    play, hits, C: PAL.day, seed: 81, ground: { x0: -70, x1: 70, y0: -60, y1: 130 }, gear: { stake: { tall: 1.7, kick: 0.7 } },
    build(set, gears) {
      // 天空是一块画布，绳子一断就掉下来
      gears.add((b) => {
        const [n, R, z0] = [36, 60, 3];
        for (let i = 0; i < n; i++) {
          const [a, c] = [i, i + 1].map((j) => (j / n) * Math.PI);
          paint(b, set, i % 2 ? yellow : [0, 0, 0.3, 0], { id: 30 });
          b.tri([0, 0, z0], [Math.cos(a) * R, 0, z0 + Math.sin(a) * R], [Math.cos(c) * R, 0, z0 + Math.sin(c) * R], [0, -1, 0], [0, -1, 0], [0, -1, 0]);
        }
        paint(b, set, cream, { id: 30 }).quad([-R, 0, -1], [R, 0, -1], [R, 0, z0], [-R, 0, z0]);
      }, (t) => ({ p: [0, HINGE + 1.4, -0.075 * Math.max(0, t - T.stake) ** 2], show: t < T.stake + 40, cast: false }));
      // 拉绳：从弹射柱顶上拉到天上，断了以后往上抽走
      const knot = [7.4, 0, 1.9];
      gears.add((b) => { paint(b, set, cream).tube([[0, 0, 0], [1.4, 5, 16], [2.4, 8.4, 30]], 0.13, 6); }, (t) => { const k = Math.max(0, t - T.stake); return { p: [knot[0] + 0.12 * k, knot[1], knot[2] + 0.09 * k * k], tilt: k * 0.01, show: k < 26, cast: false }; });
      gears.add((b) => facade(b, set), (t) => ({ p: [0, HINGE, 0], lean: fall(t) }));

      // 灯框
      const near = [red, yellow, blue, orange];
      const far = [cream, blue, tint, deep];
      FRAMES.forEach(({ i, k, y, mid, foot }) => {
        const mine = play.hits.filter((n) => n.frame === i);
        const v = mine.length ? gears.glow(mine, { kick: 0.8 }) : 0;
        const ink = i < 9 ? near[i % 4] : far[i % 4];
        const mark = set.lamps.length;
        gears.add((b) => {
          b.place([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], k);
          const [w, h, e] = [OPEN.w / 2, OPEN.h / 2, OPEN.band];
          const part = (c, o) => paint(b, set, c, v ? { cls: CLS.MECH, n: v, ...o } : {});
          const id = set.id();
          part(ink, { id });
          for (const s of [-1, 1]) b.box(Math.min(s * w, s * (w + e)), 0, -h - 3, Math.max(s * w, s * (w + e)), 0.8, h + e);
          b.box(-w, 0, h, w, 0.8, h + e, { bottom: true });
          part(cream);
          for (const s of [-1, 1]) b.box(Math.min(s * w, s * (w + 0.24)), -0.08, -h - 3, Math.max(s * w, s * (w + 0.24)), 0, h);
          b.box(-w - 0.24, -0.08, h, w + 0.24, 0, h + 0.24, { bottom: true });
          const lamp = (x, z, n) => bulb(set, b, [x, -0.42, z - 0.36], 0.36, { bare: true, kind: 'frame', f: i, group: n % 2 });
          for (const s of [-1, 1]) for (let n = 0; n < 6; n++) lamp(s * (w + e / 2 + 0.1), -h + 1.6 + n * 2.05, n);
          for (let n = 0; n < 8; n++) lamp(-w + 1.2 + (n * (OPEN.w - 2.4)) / 7, h + e / 2 + 0.1, n);
          if (i < 8) {
            // 胶圈套在球心那么高的地方
            const z = (foot + 0.5 - mid[2]) / k;
            for (const s of [-1, 1]) {
              const put = (x, q, u) => [s * (w + e / 2) + x, 0.4 + q, z + u];
              part(i % 2 ? red : yellow, { s: 1 }).lathe([[0.7, -0.4], [0.95, -0.22], [0.95, 0.22], [0.7, 0.4]], 26, put);
              part(cream).lathe([[0.72, 0.4], [0.72, 0.52], [0, 0.54]], 24, put);
            }
          }
        }, (t) => {
          const { x } = mine.length ? stroke(play, mine, t, { kick: 0.8 }) : { x: 0 };
          const n = mine.find((q) => t < q.at + 22) ?? mine.at(-1);
          const lean = t < T.pop ? 0 : -topple(i, t);
          // 倒的时候绕着柱脚转
          const arm = mid[2] - foot;
          const p = [mid[0] + (n ? n.n[0] * x : 0), y + draw(i, t) + (n ? n.n[1] * x : 0) - Math.sin(lean) * arm, foot + Math.cos(lean) * arm];
          const far = yonder(i, t);
          return { p: p.map((q, j) => mix(EYE[j], q, far)), k: far, tilt: twist(i, t), lean, show: t >= T.stake && (t < T.pop || i < 24), cast: i < 6 };
        });
        for (const l of set.lamps.slice(mark)) {
          l.p = l.p.map((c, j) => c + mid[j]);
          l.r *= k;
          l.high = l.p[2] - foot;
        }
      });
      // 最后那只圈，球卡在里面
      const [R, w] = [0.68, 0.27];
      const seat = Math.sqrt((w + 0.5) ** 2 - R * R);
      // 球心离圈的平面 d 远时，圈要撑到多大才刚好箍着球
      const snug = (d) => { const a = R * R - w * w; return (w + Math.sqrt(w * w + 4 * a * (0.25 - d * d))) / (2 * a); };
      const ringHits = play.hits.filter((n) => n.by === 'ring');
      const vr = gears.glow(ringHits, { kick: 0 });
      gears.add((b) => {
        const lie = (x, q, z) => [x, z, q];
        const tube = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [R + Math.cos(a) * w, Math.sin(a) * w]; });
        paint(b, set, red, { cls: CLS.MECH, n: vr, s: 1 }).lathe(tube, 30, lie);
        paint(b, set, cream, { cls: CLS.MECH, n: vr }).lathe([[1.25, 0.08], [1.25, 0.24], [0.9, 0.24]], 30, lie);
      }, (t) => {
        // 收弓的时候球一点点挤过去，圈被撑开又箍回来，兜在球后头；放弓时圈一缩，把球弹出去
        const y = RING + mix(seat, -0.25, t < T.pop ? smooth((t - T.jam - 4) / 20) : 1 - smooth((t - T.pop - 3) / 6)) + draw(COUNT - 1, t);
        const d = clamp(play.spot(t)[1] - y, -seat, seat); // 球心比圈的平面靠前多少。出了圈，圈就缩回原样，再颤两下
        const k = t - T.pop - 4;
        return { p: [0, y, 0.5 + ramp(Math.min(edge, y + d))], k: snug(d) + (k > 0 ? 0.12 * Math.exp(-k / 5) * Math.sin(k * 0.9) : 0), lean: t < T.pop ? 0 : -topple(COUNT, t) * 0.7, show: t >= T.stake };
      });

      // 抬起来的地面，花样按看着的样子铺，一格格一直排到头
      const b = set.at(0, 0).free();
      const up3 = [0, -Math.sin(Math.atan(EYE[2] * TIGHT)), Math.cos(Math.atan(EYE[2] * TIGHT))];
      b.set({ ink: [1, 0, 0, 0], id: 3, cls: CLS.GROUND, s: 0, n: 1, fx: O, hub: O });
      const wide = 13.5;
      const cuts = FRAMES.slice(0, -1).flatMap(({ d }, i) => Array.from({ length: i < 6 ? 6 : 2 }, (_, j) => d + (j * STEP) / (i < 6 ? 6 : 2))).concat(FRAMES.at(-1).d);
      for (let i = 0; i < cuts.length - 1; i++) for (let j = 0; j < 6; j++) {
        const [x0, x1] = [j, j + 1].map((q) => mix(-wide, wide, q / 6));
        const c = [[x0, cuts[i]], [x1, cuts[i]], [x1, cuts[i + 1]], [x0, cuts[i + 1]]];
        const P = c.map(([x, d]) => onto([x, 0], d));
        const uv = c.map(([x, d]) => [x, d + EYE[1]]);
        b.tri(P[0], P[1], P[2], up3, up3, up3, uv[0], uv[1], uv[2]);
        b.tri(P[0], P[2], P[3], up3, up3, up3, uv[0], uv[2], uv[3]);
      }
      // 地面底下的木架，只有从侧面看才露馅
      for (const s of [-1, 1]) {
        const e = set.at(0, s).free();
        const edge = (y) => { const d = deepAt(y); return [s * wide * shrink(d) * 0.96, y, ramp(y) - 0.12]; };
        paint(e, set, cream).tube(Array.from({ length: 9 }, (_, i) => edge(mix(10.2, 28.3, i / 8))), 0.16, 6);
        for (let y = 12, i = 0; y <= 28.4; y += 2.05, i++) {
          const [p, q] = [edge(y), edge(Math.max(10.3, y - 2.05))];
          paint(e, set, tint).tube([p, [p[0], p[1], 0]], 0.13, 6);
          paint(e, set, blue).tube(i % 2 ? [p, [q[0], q[1], 0]] : [q, [p[0], p[1], 0]], 0.09, 5);
        }
      }
      hall(set);
    },
    // 走过的框子跟着重音灭掉。卡住的时候一圈圈往里追，弹出去就从外往里全灭
    light: (t, l) => {
      if (l.kind !== 'frame') return 0;
      if (t < T.slam + l.f * 0.9) return [0, 0];
      const past = play.nodes.findLast((n) => n.frame !== undefined && n.at <= t && !n.soft);
      const gone = past && past.frame > l.f ? past : null;
      const warm = l.f < 9 && t < 10908 + l.f * 1.5;
      const hue = warm ? (l.group + (t >= 10800 ? 1 : 0)) % 2 : 2;
      if (t >= T.pop) return [1.2 * clamp(1 - (t - T.pop - l.f * 0.5) / 5), 2];
      if (gone) return [clamp(1 - (t - gone.at) / 8) * 0.8, hue];
      if (t >= T.jam) return [(((l.f - Math.floor((t - T.jam) * 1.3)) % 5) + 5) % 5 === 0 ? 1.25 : 0.35, 2];
      const wave = loud.reduce((m, h) => { const n = play.hits.find((q) => q.at === h.at); const k = t - h.at - Math.abs(l.f - (n.frame ?? 0)) * 0.9; return k > 0 ? Math.max(m, Math.exp(-k / 8)) : m; }, 0);
      return [0.62 + 0.6 * wave, hue];
    },
    look: { sky: { top: deep, low: blue, horizon: 0.3 } },
  }) };
};
// 重音荡开的颜色按看着的远近走，像一道浪一直跑到没有尽头的地方
const washesOf = (list) => washes(list, [[blue, deep, cream], [deep, blue, yellow], [red, rust, cream], [yellow, orange, blue], [blue, deep, cream], [cream, tint, blue], [deep, blue, cream], [cream, tint, blue], [deep, blue, cream]], 5);

// 走廊外面：倒着放的布景板、吊着的沙袋、箱子和功放。右手边靠里空出来，留给侧面那一镜
function hall(set) {
  const C = PAL.paper;
  const back = (x, y, turn, i, h) => prop(set, (b, s) => flat(s, b, i % 2 ? tint : cream, (i * 7 + 2) % 10, h, [0.09, 0.07, 0.91, 0.93]), x, y, { C, turn });
  [[-19, 14, 0.25, 15], [-33, 18, 0.1, 18], [19.5, 13, -0.25, 16], [34, 17, -0.1, 18]].forEach(([x, y, a, h], i) => back(x, y, a, i, h));
  for (let i = 0; i < 6; i++) back(-15 - (i % 2) * 3, 26 + i * 12, Math.PI / 2, i + 3, 15 + (i % 3) * 2);
  // 从侧面那一镜看过去，球的后面一排箱子和功放
  for (let y = 35, i = 0; y < 78; y += 7.4, i++) {
    const what = ['crate', 'tubes', 'reel', 'crate'][i % 4];
    prop(set, what, -6.4 - (i % 2), y, { C: i % 2 ? M : N, turn: Math.PI / 2, args: { tall: i % 4 ? 2 : 4 } });
  }
  [[-13.5, 9.5], [13.6, 9]].forEach(([x, y], i) => prop(set, i ? 'crate' : 'speaker', x, y, { C: i ? M : PAL.day, args: { tall: 3 } }));
  // 吊杆、吊绳和沙袋
  for (const [y, z] of [[9.4, 16.5], [16, 19]]) {
    const b = set.at(0, 1).free();
    paint(b, set, tint);
    for (const h of [0, 0.8]) b.tube([[-42, y, z + h], [42, y, z + h]], 0.12, 5);
    for (let x = -42; x < 42; x += 1.8) b.tube([[x, y, z], [x + 0.9, y, z + 0.8]], 0.06, 4);
  }
  [[-10.6, 8.9, 9], [-24, 9.2, 6.5], [11.6, 9, 11], [25, 9.2, 7.6]].forEach(([x, y, z]) => {
    const b = set.at(x, 1).free();
    paint(b, set, cream).tube([[x, y, z + 1.6], [x, y, 30]], 0.08, 5);
    paint(b, set, tint).lathe([[0.2, 0], [0.75, 0.3], [0.85, 0.9], [0.5, 1.5], [0.14, 1.75]], 16, (p, q, h) => [x + p, y + q, z + h]);
  });
}

export const backstage = suite([scene], () => [0.42, 0.62]);
// 最后一帧球在画面哪里，接力那场照着它起
export const backstageEnd = () => backstage.rooms()[0].exit;
