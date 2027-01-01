// 舞台塔。一圈走不完的楼梯：球每一步都在往上跳，跑完一圈却回到原处。头一级和末一级其实差着六个球径高，
// 只是正好排在同一条视线上，从 EYE 那一点看过去，两头才接得上。
// 四个拐角各立一面鼓，军鼓响一下，鼓就把球打上去。每跑满一圈，整座塔缩成下一座塔的天井。
// 最后镜头离开 EYE，楼梯从接缝那里裂开，球踩空掉下去，又被三面吊鼓一路打上天，从下面顶穿舞台地板。
import * as THREE from 'three';
import { CLS, FX } from '../geom.js';
import { INK, bulb, card } from '../kit.js';
import { LAYER } from '../art.js';
import { grow, trail } from '../gear.js';
import { Rally, stroke } from '../rally.js';
import { PAL, RAYS } from './zones.js';
import { fix, glide, lens, room, strikes, suite } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, rust, yellow, orange } = INK;
const O = [0, 0, 0, 0];
const dot = (a, b) => a.reduce((m, v, i) => m + v * b[i], 0);
const plus = (p, ...l) => l.reduce((m, [v, k]) => m.map((x, i) => x + v[i] * k), p);

// ── 楼梯的尺寸 ─────────────────────────────────
const [E, H, N] = [3, 0.375, 16]; // 每级多长、多高，一圈几级
const RISE = N * H; // 一圈升这么高，正好是两级的长度，头尾才落在同一条视线上
const DRUM = { r: 1.36, h: 1.9 };
const CORNER = [0, 3, 6, 11, 16]; // 拐角在第几级
const AHEAD = [0, Math.PI / 2, Math.PI, -Math.PI / 2]; // 从每个拐角出去朝哪边
const plan = (k) => (k <= 3 ? [k * E, 0] : k <= 6 ? [3 * E, (k - 3) * E] : k <= 11 ? [(9 - k) * E, 3 * E] : [-2 * E, (14 - k) * E]);
const cornerOf = (k) => CORNER.indexOf(((k % N) + N) % N);

// ── 视线 ─────────────────────────────────────
const FWD = [1, 1, -1].map((v) => v / Math.sqrt(3));
const RIGHT = [1, -1, 0].map((v) => v / Math.SQRT2);
const UP = [1, 1, 2].map((v) => v / Math.sqrt(6));
const HEAD = [-2 * E, -2 * E, RISE]; // 末一级的正中，正好挡在头一级前面
const DIST = 133;
const TALL = 13.8; // 画面有多高
const EYE = plus(HEAD, [FWD, -DIST]);
const flat = (p) => { const d = p.map((v, i) => v - HEAD[i]); return [dot(d, RIGHT), dot(d, UP), dot(d, FWD)]; };
const at3 = ([u, v, w]) => plus(HEAD, [RIGHT, u], [UP, v], [FWD, w]);
// 远处的东西往外放大一点点，抵掉近大远小，从 EYE 看过去才严丝合缝
const exact = (p) => { const [u, v, w] = flat(p); return plus(p, [RIGHT, (u * w) / DIST], [UP, (v * w) / DIST]); };

// ── 时间 ─────────────────────────────────────
export const W = { FROM: 12358, SPLIT: 13134, EDGE: 13268, HIT: 13387, TO: 13390 };
// 每换一座塔的那几下，都在接缝那个拐角
const SWAP = [12598, 12812, 13027];
const [K, GO] = [4, 22]; // 下一座塔大几倍，几帧缩到位
const towerAt = (t) => SWAP.filter((s) => t > s).length;
const HUB = at3([-0.6, 4.6, 16]); // 缩的时候朝天井正中缩
const sizeOf = (j, t) => {
  const ease = (s) => 1 - (1 - clamp((t - s) / GO)) ** 3;
  const into = j ? 1 - ease(SWAP[j - 1]) : 0;
  const away = SWAP.slice(j).reduce((m, s) => m + (t > s ? ease(s) : 0), 0);
  return K ** (into - away);
};

// ── 球路 ─────────────────────────────────────
const G = 0.034;
// 从第 k0 级的鼓上打出去，低鼓上落在拐角前一级，磕一下跳上拐角的鼓面，慢慢滚到正中
const flight = (t0, k0, t1, k1, low, { off = 0.5, back = 1.1, drag = 0.09 } = {}) => {
  const [z0, z1] = [k0, k1 - 1].map((k) => k * H + 0.5);
  const T = low - t0;
  const vz = (z1 - z0) / T - (G * T) / 2; // 落地那一刻往下的速度
  const up = 0.52 * -vz; // 台阶弹回来多少
  const hop = (up + Math.sqrt(up * up - 2 * G * H)) / G;
  return [
    { at: t0, p: [k0 * E, z0], by: 'drum', tile: k0, g: [0, -G] },
    { at: low, p: [(k1 - 1) * E + off, z1], by: 'step', tile: k1 - 1, natural: true, g: [0, -G] },
    { at: low + hop, p: [k1 * E - back, z1 + H], by: 'skin', tile: k1, natural: true, drag },
  ];
};
// 最后一圈一步一跳，每拍跨两三级，台阶轻轻垫一下
const skip = (at, k, by = 'plate') => ({ at, p: [k * E, k * H + 0.5], by, tile: k, g: [0, -G] });
const STAIRS = [
  { at: W.FROM, p: [14 * E, 14 * H + 0.5], g: [0, -G] },
  { at: 12372, p: [16 * E - 1.1, 16 * H + 0.5], by: 'skin', tile: 16, natural: true, drag: 0.06 },
  ...flight(12384, 16, 12437, 19, 12411), ...flight(12437, 19, 12491, 22, 12464), ...flight(12491, 22, 12544, 27, 12518),
  ...flight(12544, 27, 12598, 32, 12572), ...flight(12598, 32, 12651, 35, 12625), ...flight(12651, 35, 12704, 38, 12678), ...flight(12704, 38, 12758, 43, 12731),
  ...flight(12758, 43, 12812, 48, 12786), ...flight(12812, 48, 12865, 51, 12839), ...flight(12865, 51, 12919, 54, 12892), ...flight(12919, 54, 12973, 59, 12946),
  ...flight(12973, 59, 13027, 64, 13000), ...flight(13027, 64, 13080, 67, 13054), ...flight(13080, 67, 13134, 70, 13107),
  skip(W.SPLIT, 70, 'drum'), skip(13161, 73), skip(13188, 75, 'drum'), skip(13214, 77), skip(13241, 79),
  { at: W.EDGE, p: [80 * E, 80 * H + 0.5], by: 'drum', tile: 80, kick: 0.26 }, // 最后一下只轻轻一弹，球翻过边掉下去
];
const LAPS = [12384, 12598, 12812, 13027]; // 球在这几帧经过接缝
const DECK = 37.5; // 舞台地板的底面
const lean = (deg) => (deg * Math.PI) / 180;
// 吊鼓：球心挨打时在哪，鼓面朝哪边。头一面先接住掉下来的球，磕一下再打
const TOMS = [
  { at: 13307, p: [2.3, 1.75], deg: 78, from: 13262 },
  { at: 13334, p: [9.6, 6.9], deg: 124, from: 13161 },
  { at: 13360, p: [0.2, 12.2], deg: 74, from: 13214 },
];

const stairs = (enter) => {
  const climb = new Rally({ up: 0, nodes: STAIRS.map((n) => ({ ...n })) });
  const [a, b, c] = TOMS;
  const n0 = [Math.cos(lean(a.deg)), Math.sin(lean(a.deg))];
  const catchAt = [a.p[0] - 1.7 * n0[1], a.p[1] + 1.7 * n0[0]]; // 头一面鼓先在这里接住球
  const fall = new Rally({ up: HEAD[1], g: [0, -G], nodes: [
    { at: W.EDGE, p: [HEAD[0], RISE + 0.5], by: 'none' },
    { at: 13290, p: catchAt, by: 'skin', natural: true, tom: 0 },
    { at: a.at, p: a.p, by: 'tom', tom: 0, drag: 0.02 },
    { at: b.at, p: b.p, by: 'tom', tom: 1, drag: 0.02 },
    { at: c.at, p: c.p, by: 'tom', tom: 2, drag: 0.004 },
    { at: W.HIT, p: [3.4, DECK - 0.5], by: 'hatch', n: [0, -1], gone: W.HIT }, // 顶开了，球从活板的洞里穿过去
    { at: W.TO, p: [3.5, DECK + 1.6] },
  ] });
  fall.hits = fall.hits.filter((n) => n.by !== 'none');
  // 展开的路程和高度放回塔上。过接缝的时候球从近的那一头滑到远的那一头，在同一条视线上，看不出来
  const where = (t) => {
    if (t >= W.EDGE) { const [x, z] = fall.spot(t); return [x, HEAD[1], z]; }
    const [s, z] = climb.spot(t);
    const m = LAPS.filter((l) => t >= l).length;
    const near = m ? 1 - smooth((t - LAPS[m - 1] - 5) / 16) : 0;
    const [x, y] = plan(clamp(s / E - m * N, 0, N));
    return exact(plus([x, y, z - m * RISE], [HEAD, near]));
  };
  const foot = (t) => {
    if (t >= W.EDGE) return [0, 0, -99];
    const m = LAPS.filter((l) => t >= l).length;
    const k = clamp(climb.spot(t)[0] / E - m * N, 0, N);
    const near = m ? 1 - smooth((t - LAPS[m - 1] - 5) / 16) : 0;
    return exact(plus([...plan(k), Math.round(k) * H], [HEAD, near]));
  };
  const play = {
    list: [climb, fall], from: climb.from, to: fall.to, hits: [...climb.hits, ...fall.hits],
    pick: (t) => (t < W.EDGE ? climb : fall), spot: where,
    at: (t) => {
      const p = where(t);
      const d = new THREE.Vector3(...where(Math.min(t + 0.3, W.TO))).sub(new THREE.Vector3(...where(Math.max(t - 0.3, W.FROM))));
      const T = d.length() > 1e-5 ? d.normalize().toArray() : [1, 0, 0];
      const yaw = Math.atan2(T[1], T[0]);
      return { s: -900, free: true, p, f: { p: plus(p, [[0, 0, 1], -0.5]), T, L: [-Math.sin(yaw), Math.cos(yaw), 0], U: [0, 0, 1], yaw, pitch: 0 }, lift: 0, shade: foot(t) };
    },
  };
  // 每一下的受力方向：楼梯上的先在展开的平面里算，再转到出去那一段的方向
  for (const n of climb.hits) {
    const c = cornerOf(n.tile);
    const k = n.tile % N || (n.at > W.FROM && n.tile ? N : 0);
    const ahead = c >= 0 && n.by === 'drum' ? AHEAD[c % 4] : [0, Math.PI / 2, Math.PI, -Math.PI / 2][CORNER.findIndex((q, i) => k > q && k <= CORNER[i + 1])];
    n.push3 = [Math.cos(ahead) * n.n[0], Math.sin(ahead) * n.n[0], n.n[1]];
    n.ahead = ahead;
    n.show = { p: plus(exact([...plan(k), n.p[1] - Math.floor((n.tile - 1) / N) * RISE]), [n.push3, -0.5]), push: n.push3 };
  }
  const level = { 12384: 'low', 12437: 'low', 12491: 'low', 12758: 'low', 12919: 'low', [W.HIT]: 'big' };
  for (const at of [12544, 12598, 12651, 12704, 12812, 12865, 12973, 13027, 13080, 13134, 13307, 13334, 13360]) level[at] = 'mid';
  const hits = strikes(play, level);
  const strong = hits.filter((h) => h.level !== 'low');

  // ── 镜头 ──
  const [u0, v0] = flat(where(W.FROM));
  const near = 11.6;
  const frame = glide([[W.FROM, u0 - (enter[0] - 0.5) * near * (16 / 9), v0 + (enter[1] - 0.5) * near, near], [12466, -2.1, 4.6, TALL], [13140, -2.1, 4.6, TALL]]);
  const fov = (tall, far) => (Math.atan(tall / 2 / far) * 360) / Math.PI;
  const ortho = (t) => { const [u, v, tall] = frame(t); return fix(EYE, at3([u, v, 0]), fov(tall, DIST)); };
  // 离开 EYE 以后绕着塔转到正面，再抬头跟着球上去
  const [aim0, aim1] = [at3([-2.1, 4.6, 0]), [1.4, HEAD[1], 6.4]];
  const off = EYE.map((v, i) => v - aim0[i]);
  const r0 = Math.hypot(...off);
  const [az0, el0] = [Math.atan2(off[1], off[0]), Math.asin(off[2] / r0)];
  const turn = glide([[13138, 0], [13264, 1]]);
  const tilt = glide([[13336, 6.4], [13362, 13], [W.HIT, 36.4], [W.TO, 37.4]]);
  const swing = (t) => {
    const [k] = turn(t);
    const az = mix(az0, -Math.PI / 2, k);
    const el = mix(el0, lean(6), k);
    const r = r0 * (56 / r0) ** k;
    const aim = aim0.map((v, i) => mix(v, aim1[i], k));
    const eye = plus(aim, [[Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)], r]);
    const z = t > 13336 ? tilt(t)[0] : aim[2];
    return fix(eye, [aim[0] + (t > 13336 ? 0.6 * smooth((t - 13340) / 40) : 0), aim[1], z], fov(mix(TALL, 15.6, k) - 0.5 * Math.sin(Math.PI * k), r) * mix(1, 0.86, smooth((t - 13344) / 36)));
  };
  // 展开的楼梯上，球面离最近的一级还有多远。掉下去以后只量吊鼓
  const clear = (t) => {
    if (t >= W.EDGE) return 9;
    const [s, z] = climb.spot(t);
    return Math.min(...[-1, 0, 1, 2].map((i) => { const k = Math.floor(s / E) + i; return Math.hypot(Math.max((k - 0.5) * E - s, 0, s - (k + 0.5) * E), Math.max(z - k * H, 0)) - 0.5; }));
  };
  return { name: 'tower', play, hits, clear, covers: ['step', 'skin', 'drum', 'plate'], ...lens(play, hits, [{ from: W.FROM, cam: (t) => (t < 13140 ? ortho(t) : swing(t)), jolt: true }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.day, seed: 91, ground: null, tail: false,
    build(set, gears) {
      LOOKS.forEach((look, j) => building(set, gears, play, look, j));
      toms(set, gears, play);
      deck(set, gears);
    },
    sparks(b, t, shot, w) { trail(b, (u) => where(clamp(u, W.FROM, W.TO)), t, w.view(t, shot).eye); },
    light: (t, l) => {
      if (l.kind !== 'step') return 0;
      if (l.tower > towerAt(t)) return 0;
      if (t > W.EDGE) return [0.9 * Math.exp(-(t - W.EDGE) / 20), 2];
      // 灯在球前面一级级往上追
      const lead = (((l.k - climb.spot(t)[0] / E) % N) + N) % N;
      const beat = strong.reduce((m, h) => (t > h.at ? Math.max(m, Math.exp(-(t - h.at) / 9)) : m), 0);
      return [clamp(0.25 + 0.95 * Math.exp(-lead / 3) + 0.7 * beat, 0, 1.2), t < 12544 ? 2 : l.k % 2];
    },
    look: {
      // 球翻过边掉下去的时候塔身暗下来，银球在满墙的窗户前面才分得清
      margin: -1, squat: 0, sunk: false, level: (t) => 1 - 0.62 * smooth((t - W.EDGE - 2) / 14), floor: [9, BAND, 0, 0], hub: [0, 0],
      mono: (t) => (t <= 12544 ? 1 : 0), ...inks(strong), sky: skies(strong),
    },
  }) };
};

// ── 颜色 ─────────────────────────────────────
// 踏面的颜色和背景一起换：[帧, 单数级, 双数级, 天顶, 天边]
const PALETTE = [
  [0, cream, tint, tint, cream], [12544, yellow, cream, red, orange], [12598, cream, red, yellow, orange], [12651, orange, cream, tint, cream], [12704, red, yellow, orange, yellow],
  [12812, yellow, cream, blue, tint], [12865, cream, orange, red, rust], [12973, red, cream, yellow, cream], [13027, yellow, orange, deep, blue], [13080, cream, yellow, red, rust], [13134, cream, tint, black, deep],
  [13307, cream, tint, red, rust], [13334, cream, tint, orange, yellow], [13360, cream, tint, red, orange],
];
// 踏面的颜色由台面那套花样给：每级占一个点，落在单数圈还是双数圈上决定它是哪一色。四座塔各在自己那几圈，换塔时一刀分开
const BAND = 2;
const LANE = [100, 60, 30, 10];
const spotOf = (j, k) => { const a = ((k % N) / N) * Math.PI * 2; const r = LANE[j] + (k % 2); return [Math.cos(a) * r, Math.sin(a) * r]; };
const inks = (strong) => {
  const now = (t) => PALETTE.findLastIndex((p) => t > p[0]);
  return {
    tints: (t) => { const [, a, b] = PALETTE[Math.max(0, now(t) - 1)]; return [a, b, cream]; },
    wash: (t) => {
      const i = now(t);
      if (i < 1) return null;
      const [at, a, b] = PALETTE[i];
      const j = towerAt(t);
      if (SWAP.includes(at)) return { p: [0, 0], r: (LANE[j - 1] + LANE[j]) / 2, a, b };
      const n = STAIRS.find((q) => q.at === at);
      return n ? { p: spotOf(j, n.tile), r: ((t - at) / 24) * 2.2 * LANE[j] + 1, a, b } : { p: [0, 0], r: 999, a, b };
    },
  };
};
const skies = () => (t) => {
  const [, , , top, low] = PALETTE.findLast((p) => t > p[0]);
  const dark = t > W.SPLIT && t <= 13307;
  return { top, low, rays: RAYS(30, dark ? 0.4 : 1), horizon: t < 13140 ? 0.5 : mix(0.5, 0.36, smooth((t - 13140) / 124)), turn: t * 0.0011 };
};

// ── 一座塔 ─────────────────────────────────────
const LOOKS = [
  { wall: 0, trim: cream, shell: tint, hoop: blue, cord: cream },
  { wall: 1, trim: cream, shell: red, hoop: yellow, cord: cream },
  { wall: 3, trim: yellow, shell: blue, hoop: red, cord: cream },
  { wall: 0, trim: cream, shell: red, hoop: cream, cord: yellow },
];
const DEEP = 15; // 墙往下多长，够到画面外头
// 黄黑斜条，竖着铺满一面墙
const hazard = (b, set, p, q, z0, z1, n) => {
  const ids = [set.id(), set.id()];
  const at = (u, z) => [mix(p[0], q[0], u), mix(p[1], q[1], u), clamp(z, z0, z1)];
  for (let z = z1 + 1.5, i = 0; z > z0 - 3; z -= 1.5, i++) {
    b.set({ ink: i % 2 ? yellow : red, id: ids[i % 2], cls: CLS.SET, s: 0, n: 0 });
    face(b, [at(0, z - 3), at(1, z - 1.5), at(1, z), at(0, z - 1.5)], n);
  }
};
const face = (b, P, n, uv = []) => { b.tri(P[0], P[1], P[2], n, n, n, uv[0], uv[1], uv[2]); b.tri(P[0], P[2], P[3], n, n, n, uv[0], uv[2], uv[3]); };
function building(set, gears, play, look, j) {
  const [on, off] = [j ? SWAP[j - 1] : -1e9, SWAP[j + 1] ?? 1e9];
  const last = j === LOOKS.length - 1;
  const live = (t) => t > on && t <= off && !(j === LOOKS.length - 2 && t > W.SPLIT);
  // 整座塔朝天井缩进去
  const shrunk = (t, p) => { const k = sizeOf(j, t); return { p: HUB.map((h, i) => h + (p[i] - h) * k), k }; };
  gears.add((b) => {
    const [from, lamps] = [b.pos.length / 3, set.lamps.length];
    b.free();
    for (let k = 0; k <= N; k++) {
      const [x, y] = plan(k);
      const corner = CORNER.includes(k);
      const top = k * H - (corner ? DRUM.h : 0);
      const e = E / 2;
      const P = [[x - e, y - e], [x + e, y - e], [x + e, y + e], [x - e, y + e]];
      // 踏面
      b.set({ ink: O, id: set.id(), cls: CLS.GROUND, s: 0, n: 1, fx: O, hub: O });
      const uv = spotOf(j, k);
      const up = [0, 0, 1];
      face(b, P.map((p) => [...p, top]), up, [uv, uv, uv, uv]);
      // 四面墙。前面看得见的只有两面，转到侧面才用得上另外两面
      const base = k >= 9 ? top - DEEP * 0.75 : -DEEP;
      const [trim, wall] = [set.id(), set.id()];
      for (const i of last ? [0, 1, 2, 3] : [0, 3]) {
        const [p, q] = [P[i], P[(i + 1) % 4]];
        const n = [(q[1] - p[1]) / E, (p[0] - q[0]) / E, 0];
        // 塔裂开以后才露出来的断面，两边刷着一样的警示条
        const cut = last && ((k === N && i === 1) || (k === 0 && (i === 0 || i === 3)));
        if (cut) { hazard(b, set, p, q, base, top, n); continue; }
        b.set({ ink: look.trim, id: trim, cls: CLS.SET, s: 0, n: 0 });
        face(b, [[...p, top - 0.3], [...q, top - 0.3], [...q, top], [...p, top]], n);
        b.set({ ink: blue, id: wall, cls: CLS.SKIN, s: (k + i) % 2, n: LAYER.wall + look.wall });
        const [z0, z1] = [base, top - 0.3];
        const [v0, v1] = [z0 / E, z1 / E];
        face(b, [[...p, z0], [...q, z0], [...q, z1], [...p, z1]], n, [[0, v0], [1, v0], [1, v1], [0, v1]]);
      }
      if (last) b.set({ ink: deep, id: wall, cls: CLS.SET, s: 0, n: 0 }).quad([...P[3], base], [...P[2], base], [...P[1], base], [...P[0], base]);
      // 每级外沿一盏小灯
      if (!corner) {
        const outer = k < 3 ? [0, -e + 0.22] : k < 6 ? [-e + 0.22, 0] : k < 11 ? [0, -e + 0.22] : [-e + 0.22, 0];
        const across = k < 3 || (k > 6 && k < 11) ? [1, 0] : [0, 1];
        for (const d of [-0.9, 0.9]) bulb(set, b, [x + outer[0] + across[0] * d, y + outer[1] + across[1] * d, top], 0.15, { bare: true, plain: true, kind: 'step', k: k % N, tower: j, fx: O });
      }
    }
    // 正面墙上挂着步数牌：球明明在原地打转，数一直往上加
    const seen = STAIRS.filter((n) => n.tile && n.at >= (j ? SWAP[j - 1] : 0) && n.at <= (SWAP[j] ?? 1e9));
    seen.forEach((n, i) => {
      [...String(n.tile).padStart(2, '0')].forEach((d, q) => card(b, set, { x: 6 - 0.66 + q * 1.32, y: -E / 2 - 0.2 - i * 0.02, z: -2.35, w: 1.28, h: 2.2, d: 0.012, layer: LAYER.digit + Number(d), s: -1, side: cream, fx: i ? [FX.SHOW, n.at + 1, 0, 0] : O }));
    });
    // 按视线修正
    for (let i = from; i < b.pos.length / 3; i++) { const p = exact(b.pos.slice(i * 3, i * 3 + 3)); for (let q = 0; q < 3; q++) b.pos[i * 3 + q] = p[q]; }
    for (const l of set.lamps.slice(lamps)) l.p = exact(l.p);
  }, (t) => ({ ...shrunk(t, [0, 0, 0]), show: live(t), cast: false }));
  // 四面鼓
  for (const c of j || last ? [1, 2, 3, 4] : [1, 2, 3, 4]) {
    const k = CORNER[c];
    const mine = play.hits.filter((n) => n.by === 'drum' && n.tile % N === k % N && n.at >= (j ? on + 1 : 0) && n.at <= (SWAP[j] ?? 1e9));
    drum(set, gears, play, { ...look, mine, at: exact([...plan(k), k * H]), ahead: AHEAD[c % 4], live, shrunk });
  }
}
// 一面鼓。挨打之前先朝球要去的方向歪过去，首触那一帧鼓面正对着受力方向
function drum(set, gears, play, { mine, at, ahead, live, shrunk, shell, hoop, cord, ...o }) {
  const v = mine.length ? gears.glow(mine, { kick: 0.7, pull: 0.3 }) : 0;
  gears.add((b) => barrel(b, set, { v, shell, hoop, cord, ...DRUM, ...o }), (t) => {
    let [x, tilt, ball] = [0, 0, 0];
    const n = mine.find((q) => t < q.at + 24) ?? mine.at(-1);
    if (n) {
      x = stroke(play.list[0], mine, t, { kick: 0.7, pull: 0.3 }).x;
      const k = t - n.at;
      const lean = Math.atan2(n.n[0], n.n[1]);
      tilt = lean * (k < -7 ? 0 : k < 0 ? smooth((k + 7) / 6) : k < 5 ? 1 : 1 - smooth((k - 5) / 15));
      ball = 0.5 * (1 - Math.cos(tilt)); // 歪的时候绕着球心转，鼓面一直贴着球
    }
    const slide = [Math.sin(tilt) * (x - 0.5), Math.cos(tilt) * x + ball];
    const p = plus(at, [[Math.cos(ahead), Math.sin(ahead), 0], slide[0]], [[0, 0, 1], slide[1]]);
    return { ...shrunk(t, p), turn: ahead, tilt, show: live(t), cast: false };
  });
}
// 鼓身：鼓面在原点，往下 h 深
export function barrel(b, set, { v, r, h, shell, hoop, cord, cords = 10 }) {
  const mech = (ink, o) => b.set({ ink, id: set.id(), cls: CLS.MECH, s: 0, n: v, fx: O, hub: O, ...o });
  mech(cream, { s: v ? 3 : 2 }).lathe([[r - 0.06, 0], [r * 0.6, 0.02], [0, 0.03]], 40);
  mech(hoop, { s: v ? 2.6 : 2 }).lathe([[r * 0.34, 0.035], [r * 0.22, 0.036]], 30);
  mech(shell).lathe([[r, -h], [r, -0.1]], 40);
  mech(hoop, { s: 0.5 });
  for (const z of [-h, -0.3]) b.lathe([[r, z], [r + 0.12, z + 0.02], [r + 0.12, z + 0.33], [r - 0.06, z + 0.34]], 40);
  mech(cord);
  for (let i = 0; i < cords; i++) {
    const [p, q, e] = [i, i + 0.5, i + 1].map((k) => (k / cords) * Math.PI * 2);
    const at = (a, z) => [Math.cos(a) * (r + 0.05), Math.sin(a) * (r + 0.05), z];
    b.tube([at(p, -0.32), at(q, -h + 0.34), at(e, -0.32)], 0.07, 5);
  }
}

// ── 掉下去以后 ───────────────────────────────────
const BACK = 1.3; // 鼓架立在球后面，不挡路
function toms(set, gears, play) {
  const list = play.hits.filter((n) => n.by === 'tom');
  TOMS.forEach(({ deg, p, from }, i) => {
    const n = list[i];
    const v = gears.glow([n], { kick: 1.1, pull: 0.6 });
    const [r, h] = [2.15, 2.5];
    const tilt = Math.PI / 2 - lean(deg);
    const N3 = [Math.sin(tilt), 0, Math.cos(tilt)];
    // 鼓面贴着球，球落在正中偏一点
    const face = [p[0] - N3[0] * 0.5, HEAD[1], p[1] - N3[2] * 0.5];
    const mid = i ? face : plus(face, [[-N3[2], 0, N3[0]], 0.85]);
    const down = (t) => -26 * (1 - grow((t - from) * 1.3)); // 头一面升上来二十八帧就接球，那时已经停稳
    gears.add((b) => barrel(b, set, { v, r, h, shell: [red, blue, orange][i], hoop: [yellow, red, blue][i], cord: cream, cords: 12 }), (t) => {
      const { x } = stroke(play.list[1], [n], t, { kick: 1.1, pull: 0.6 });
      const thud = i ? 0 : t > 13290 && t < 13307 ? -0.35 * Math.sin(((t - 13290) / 17) * Math.PI) : 0;
      return { p: plus(mid, [N3, x + thud], [[0, 0, 1], down(t)]), tilt, show: t > from, cast: false };
    });
    // 鼓架：一根立杆，顶上一只叉
    gears.add((b) => {
      const paint = (ink) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
      const foot = plus([0, 0, 0], [N3, -h - 0.2]);
      paint(cream).tube([foot, [foot[0] * 1.4, BACK, -h - 1.6], [foot[0] * 1.4, BACK, -44]], 0.24, 8);
      paint(blue).tube([plus([0, 0, 0], [N3, -h * 0.6], [[0, 1, 0], r + 0.2]), [foot[0] * 1.4, BACK, -h - 1.2], plus([0, 0, 0], [N3, -h * 0.6], [[0, -1, 0], r + 0.2])], 0.2, 7);
      for (let z = -6; z > -40; z -= 5) paint(yellow).lathe([[0.24, z], [0.42, z + 0.05], [0.42, z + 0.5], [0.24, z + 0.55]], 12, (a, c, q) => [foot[0] * 1.4 + a, BACK + c, q]);
    }, (t) => ({ p: plus(mid, [[0, 0, 1], down(t)]), show: t > from, cast: false }));
  });
}
// 舞台地板的底面：放射状的木板和梁，正中一块画着靶子的活板
function deck(set, gears) {
  const at = [3.4, HEAD[1], DECK];
  const show = (t) => t > W.EDGE - 4;
  const paint = (b, ink) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
  gears.add((b) => {
    const n = 48;
    const ids = [set.id(), set.id()];
    for (let k = 0; k < n; k++) {
      const [p, q] = [k, k + 1].map((i) => (i / n) * Math.PI * 2);
      b.set({ ink: k % 2 ? tint : cream, id: ids[k % 2], cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
      const P = (a, r) => [Math.cos(a) * r, Math.sin(a) * r, 0.3];
      b.quad(P(p, 5.5), P(p, 60), P(q, 60), P(q, 5.5));
    }
    paint(b, blue);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2 + 0.13; const [c, s] = [Math.cos(a), Math.sin(a)]; b.tube([[c * 6.4, s * 6.4, 0], [c * 60, s * 60, 0]], 0.4, 6); }
    for (const r of [17, 29, 42]) b.lathe([[r - 0.4, -0.4], [r + 0.4, -0.4], [r + 0.4, 0.3]], 60);
    paint(b, red).lathe([[6.4, 0.3], [6.4, -0.5], [5.2, -0.5], [5.2, 0.3]], 60);
  }, (t) => ({ p: at, show: show(t), cast: false }));
  gears.add((b) => {
    const rings = [[5.1, 4.1, cream], [4.1, 3, red], [3, 1.9, cream], [1.9, 0.9, red], [0.9, 0, yellow]];
    for (const [r1, r0, ink] of rings) paint(b, ink).lathe([[r0, 0], [r1, 0]], 48);
    paint(b, blue).lathe([[5.1, 0.6], [5.1, 0]], 48);
  }, (t) => ({ p: plus(at, [[0, 0, 1], t > W.HIT ? 0.95 * (t - W.HIT) : 0]), tilt: t > W.HIT ? 0.05 * (t - W.HIT) : 0, show: show(t), cast: false }));
}

// 接力那场最后一帧，球停在画面这里
export const tower = suite([stairs], () => [0.418, 0.603]);
export const towerExit = () => tower.rooms()[0].exit;
// 锁定的那一下：球从下面顶上活板
export const CONTACTS = () => {
  const { play } = tower.rooms()[0];
  return [{ at: W.HIT, name: '舞台活板', gap: (t) => DECK - play.at(t).p[2] - 0.5 }];
};
