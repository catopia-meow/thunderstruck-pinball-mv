// 坡道、歪拱门、黑隧道、桥塔到街面，一条红轨走到底。
// 路程 0 是拱门下的触点（F6666），SEAM 是桥面接缝（F6737）。
import { World, aimAt, seen } from '../world.js';
import { carry } from '../cams.js';
import { Track, frame } from '../track.js';
import { Kicks } from '../kicks.js';
import { stroke } from '../rally.js';
import { plankEnd } from './planks.js';
import { CLS, FX } from '../geom.js';
import { INK, arch, block, cabinet, card, drum, floor, marquee, plastic, rail, seat, wire } from '../kit.js';
import { LAYER } from '../art.js';
import { Coast } from '../score.js';
import { PAL } from './zones.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, yellow, orange } = INK;
export const AT = { GATE: 6644, ARCH: 6666, LAMPS: 6684, DIVE: 6700, CITY: 6723, SEAM: 6737, POST: 6792, LAND: 6900 };
export const SEAM = 52.5;
const [HOLE, OUT] = [7, 34.5]; // 隧道两头
const POST = { s: 91, v: 2.16, r: 0.72 }; // 缓冲柱的位置和红圈半径
const LIP = 150; // 桥面到街面的小台阶
const TRACK = new Track([
  [-640, 36, -9], [-540, 8, -9], [-440, 44, -2], [-330, 14, 6], [-220, 46, 6], [-116, 38, 6], [-84, 0, 6], [-14, 0, 5], [-4, 0, 0],
  [20, 0, 0], [27, 0, -15], [38, 0, -15], [48, 0, 0], [84, 0, 0], [100, -14, -2], [124, -38, -6], [146, -40, 0], [200, -26, 0], [250, -44, 0], [330, -30, 0],
], { at: [0.744061017, 0.138156033, 49.358195671] }); // 引桥前半段改过坡度，起点挪到这里，进城往后每个点都还在第一版的位置。整条路也都高过 0，钢丝轨的支架才往下落
// 球速的快慢，[帧, 多快]，同一帧写两次就是挨了一下。每一段两头的路程是锁定的，按比例放缩到准点到位
const LEGS = [
  [-131, 0, [[6440, 1.05], [6494, 0.44], [6494, 1.08], [6530, 0.62], [6580, 0.42], [6644, 0.27], [6644, 0.98], [6666, 0.82]]],
  [0, SEAM, [[6666, 0.82], [6684, 0.62], [6684, 0.74], [6700, 0.66], [6737, 1]]],
  [SEAM, POST.s, [[6737, 0.96], [6765, 0.66], [6792, 0.48]]],
  [POST.s, LIP + 3, [[6792, 1.24], [6819, 0.5], [6819, 1.16], [6845, 0.6], [6873, 0.36], [6900, 0.27]]],
  [LIP + 3, LIP + 14, [[6900, 0.42], [6932, 0.34]]],
];
const GO = new Coast(LEGS.flatMap(([a, b, keys]) => {
  const all = keys.slice(1).reduce((m, [f, v], i) => m + ((f - keys[i][0]) * (v + keys[i][1])) / 2, 0);
  return keys.map(([f, v]) => [f, (v * (b - a)) / all]);
}), [6666, 0]);
// 左右往返。第三个数是 1 的那几下撞在踢板、护边或者桩子上，直来直去；别处是慢慢漂过去
const ZIG = [[6440, 0.72, 1], [6494, -0.72, 1], [6570, 0.3], [6644, 0.6, 1], [AT.ARCH, 0, 1], [AT.LAMPS, 1, 1], [6712, -0.3], [AT.SEAM, 0, 1], [6766, -0.2], [AT.POST, 0.94, 1], [6819, -0.94, 1], [6848, 0.6], [6876, 0.2], [AT.LAND, 0, 1], [6930, -0.2, 1]];
export const entrySide = (t) => {
  let i = 0;
  while (i < ZIG.length - 2 && ZIG[i + 1][0] <= t) i++;
  const [[a, u, p], [b, v, q]] = [ZIG[i], ZIG[i + 1]];
  const k = clamp((t - a) / (b - a));
  return mix(u, v, p ? (q ? k : 1 - (1 - k) ** 2) : q ? k * k : smooth(k));
};
const RIGHT = { s: GO.at(6819), v: 2.16, r: 0.72 }; // 弯道右侧的缓冲柱
const KICK = new Kicks([6440, 6494, 6644].map((at) => ({ at, s: GO.at(at), v: entrySide(at), side: Math.sign(entrySide(at)), map: (s, v, z) => TRACK.map(s, v, z) })), { first: 12, slots: 3 });

const STREET = TRACK.at(170).p[2];
const M = PAL.ink;
const N = PAL.night;
const UNDER = 3.4; // 机台台面比坡道低多少

function build(set) {
  const gap = (s) => s > LIP - 1.5 && s < LIP;
  rail(set, { from: -640, to: 330, guard: 0.3, skip: gap });
  // 机台里：台面、坡道支柱、塑料片、内壁
  floor(set, { from: -640, to: HOLE, wide: 60, z: -UNDER });
  const b0 = (s, v, side, o) => seat(set, s, v, side, { z: -UNDER, ...o });
  for (let s = -636; s < 330; s += 5.5) {
    if (s > HOLE - 2 && s < OUT + 1) continue;
    const drop = s < HOLE ? UNDER : TRACK.at(s).p[2] - STREET;
    if (drop < 0.8) continue;
    for (const side of [1, -1]) {
      const b = seat(set, s, 1.35, side, { base: true });
      b.set({ ink: s < HOLE ? cream : red, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0] });
      b.lathe([[0.17, -drop], [0.17, -0.12]], 8);
      b.set({ ink: s < HOLE ? blue : cream }).lathe([[0.42, -drop], [0.42, -drop + 0.3], [0.17, -drop + 0.4]], 10);
    }
  }
  for (const side of [1, -1]) {
    let i = 0;
    for (let s = -634; s < HOLE - 6; s += 8.5, i++) {
      plastic(set, b0(s + set.rand() * 2, 6 + (i % 2) * 5 + set.rand(), side, { turn: (set.rand() - 0.5) * 0.8 }), M, set.pick(16), { h: 3.4 + set.rand() * 1.4, z: 1 + set.rand() * 2.2 });
    }
    for (let s = -640; s < HOLE - 20; s += 20) wire(set, M, { from: s, to: s + 20, side, v: 9, z: 2.6 });
    cabinet(set, { from: -640, to: HOLE, v: 21, side, h: 0, C: M });
  }
  // 内壁按台面高度走，单独立一道
  for (const side of [1, -1]) for (let s = -640; s < HOLE; s += 4) {
    const b = b0(s + 2, 20, side);
    card(b, set, { w: 4.05, h: 14, d: 0.4, layer: LAYER.panel, side: cream, uv: side > 0 ? [s / 40, 0, (s + 4) / 40, 14 / 22.5] : [(s + 4) / 40, 0, s / 40, 14 / 22.5] });
  }
  arch(set, 0, { ...M, c: cream }, { v: 3, keep: 0.95 });
  // 拱门下的闸：横杆绕左脚往上弹
  {
    const b = seat(set, -0.7, 2.5, 1, { base: true });
    for (let i = 0; i < 8; i++) b.set({ ink: i % 2 ? blue : yellow, id: set.id(), cls: CLS.SET, s: 0, n: 0.95, fx: [FX.SWING, 4, 1, 0], hub: [0, 0, 0.62, 0] }).box(-0.1, -(i + 1) * 0.55, 0.5, 0.1, -i * 0.55, 0.76, { side: {} });
    b.set({ ink: cream, id: set.id(), fx: [0, 0, 0, 0] }).lathe([[0.3, -0.1], [0.3, 1.05], [0, 1.1]], 12);
  }
  // 触点压板
  {
    const b = seat(set, 0, 0, 1, { base: true });
    b.set({ ink: cream, id: set.id(), cls: CLS.MECH, s: 1, n: 5, fx: [0, 0, 0, 0] }).box(-0.18, -1.35, 0, 0.18, 1.35, 0.05);
  }
  // 隧道：一堵竖墙开个黑洞，里面什么都没有
  {
    const b = seat(set, HOLE, 0, 1, { base: true });
    const wall = [[-34, -UNDER], [34, -UNDER], [34, 16], [-34, 16]];
    const hole = [[-3.3, -0.4], [3.3, -0.4], [3.3, 4.2], [2.4, 5.4], [-2.4, 5.4], [-3.3, 4.2]];
    b.set({ ink: blue, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    b.prism(wall, 0, 1, { holes: [hole], map: (x, y, z) => [1 - z, x, y] });
    // 洞口只描一道暗蓝边。亮了会像又一道拱门
    b.set({ ink: blue, id: set.id(), n: 0.55 });
    const rim = hole.map(([x, y]) => [x * 1.12, (y + 0.4) * 1.08 - 0.4]);
    b.prism(rim, 0, 0.35, { holes: [hole], map: (x, y, z) => [-z, x, y] });
    for (let s = HOLE; s < OUT; s += 2) {
      const c = set.at(s, 0).free();
      c.set({ ink: black, id: 240, cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0] });
      const P = (x, [v, z]) => TRACK.map(x, v, z);
      const e = Math.min(s + 2, OUT);
      hole.forEach((p, i) => c.quad(P(s, p), P(s, hole[(i + 1) % 6]), P(e, hole[(i + 1) % 6]), P(e, p)));
    }
  }

  // 城市。先有桥塔，楼从街面弹起来
  arch(set, SEAM, { ...N, c: cream, d: red }, { city: true, v: 6, keep: 0.12, tape: { cls: CLS.MECH, s: 1, n: 11 } });
  floor(set, { from: OUT, to: 330, wide: 46, z: STREET - 0.05, flat: true });
  {
    // 桥面接缝：两道米白齿条
    const b = seat(set, SEAM, 0, 1, { base: true });
    b.set({ ink: cream, id: set.id(), cls: CLS.MECH, s: 1, n: 7, fx: [0, 0, 0, 0] });
    for (let i = 0; i < 6; i++) b.box(-0.3, -1.4 + i * 0.48, 0, 0.3, -1.16 + i * 0.48, 0.04);
  }
  const rise = (row, s, v, side, o = {}) => {
    const wait = o.wait ?? 0;
    const b = seat(set, s, v, side, { flat: true, z: STREET, turn: o.turn ?? 0 });
    const act = { fx: [FX.RISE, row, wait, 0], hub: [0, 0, 0, 0] };
    const C = set.rand() < 0.5 ? N : PAL.neon;
    if (o.round) {
      drum(b, set, { r: o.r ?? 2.4, h: o.h, layer: LAYER.wall + 5, tile: 8, s: Math.floor(s), ...act });
      b.set({ ink: C.a, id: set.id(), cls: CLS.SET, s: 0, n: 0, ...act }).lathe([[(o.r ?? 2.4) + 0.5, o.h], [(o.r ?? 2.4) + 0.5, o.h + 0.5], [0, o.h + 1.6]], 20);
    } else block(b, set, { w: o.w, d: o.d ?? 5, h: o.h, layer: LAYER.wall + (o.layer ?? [0, 1, 4, 5, 3][set.pick(5)]), tile: 7, roof: C.a, trim: C.c, s: Math.floor(s), ...act });
    if (o.sign) marquee(b, set, set.pick(16), { y: -0.6, z: o.h * 0.45, h: 2.6, s: Math.floor(s) + 1, ...act });
    if (o.top) marquee(b, set, set.pick(16), { y: 0.6, z: o.h + 0.6, h: 2.8, s: Math.floor(s), ...act });
  };
  // 第一排贴着桥塔两侧，先近后远
  for (const side of [1, -1]) {
    for (let i = 0; i < 5; i++) rise(8, SEAM + 5 + i * 7.5, 6.5 + (i % 2) * 2, side, { w: 5.6, h: 7.5 + ((i * 3 + (side > 0 ? 0 : 2)) % 5) * 1.5, wait: i * 1.1, sign: i % 2 === (side > 0 ? 0 : 1), round: (i + (side > 0 ? 0 : 1)) % 4 === 3, top: i === 1 });
    for (let i = 0; i < 7; i++) rise(8, SEAM + 2 + i * 8, 17 + set.rand() * 4, side, { w: 7, h: 13 + set.rand() * 6, wait: 2 + i });
  }
  // 第二排在弯道前方，正对镜头
  for (let i = 0; i < 9; i++) for (const side of [1, -1]) {
    if (side < 0 && i > 5) continue;
    rise(9, SEAM + 42 + i * 7, 8.5 + (i % 3) * 2.2, side, { w: 6, h: 9 + ((i * 5) % 7) * 1.4, wait: i * 0.9, sign: i % 3 === 0, round: i % 4 === 2, top: i % 3 === 1 });
    rise(9, SEAM + 44 + i * 8, 21 + set.rand() * 5, side, { w: 8, h: 17 + set.rand() * 8, wait: 2 + i * 0.7 });
  }
  // 第三排贴着街，高过画框
  for (let i = 0; i < 26; i++) for (const side of [1, -1]) {
    const s = LIP - 12 + i * 7.2 + (side > 0 ? 0 : 3.4);
    if (s > 320) continue;
    rise(10, s, 6.8 + (i % 2) * 0.8, side, { w: 6.4, h: 12 + ((i * 7) % 5) * 2, wait: Math.min(12, i * 0.8), sign: i % 2 === 0, round: i % 5 === 3 });
  }
  // 弯道两侧的缓冲柱，挨了撞胶圈朝轨心顶出来
  for (const [o, side, v] of [[POST, 1, 15], [RIGHT, -1, 16]]) {
    const b = seat(set, o.s, o.v, side, { base: true });
    b.set({ ink: cream, id: set.id(), cls: CLS.MECH, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] }).lathe([[0.45, -0.1], [0.45, 1.05]], 18);
    b.set({ ink: red, id: set.id(), s: 1, n: v, fx: [FX.SLIDE, v, 1, 0], hub: [0, 0, 0, -Math.PI / 2] }).lathe([[0.45, 0.26], [0.68, 0.38], [o.r, 0.5], [0.68, 0.62], [0.45, 0.74]], 18);
    b.set({ ink: yellow, id: set.id() }).lathe([[0.55, 1.05], [0.55, 1.2], [0, 1.35]], 18);
  }
  KICK.build(set, (s) => set.at(s, 0));
}
const bump = (at, t) => { const { x, glow } = stroke(null, [{ at, press: 0 }], t, { kick: 0.62, pull: 0.12 }); return [x, 1, glow]; };

const since = (t, f) => Math.max(0, t - f);
const wob = (k, amp, rate, decay) => (k < 1 ? 0 : amp * Math.exp(-(k - 1) / decay) * Math.sin(k * rate));

export const RAMP_LIGHT = (t, l, c) => {
  if (l.kind === 'arch') return t < AT.CITY ? 0 : 0.7 + 0.4 * Math.exp(-since(t, AT.CITY) / 12);
  if (l.kind === 'rail') {
    const d = l.s - c.ball.s;
    // 隧道里的灯由近及远亮进去，桥上的灯等合奏重击一起亮
    if (l.s > HOLE && l.s < OUT + 2) return clamp((t - AT.LAMPS - (l.s - HOLE) * 0.42) / 2) * (d > -2 ? 1 : 0.15);
    if (l.s >= OUT + 2 && t < AT.CITY) return 0;
    if (l.s >= OUT + 2 && t < AT.CITY + 40) return clamp((t - AT.CITY - (l.s - OUT) * 0.12) / 2) * (d > -2 ? 1 : 0.2);
    return d > -2 && d < 26 ? 1 - Math.max(0, d) / 30 : 0.1;
  }
  return 0;
};
const level = (t) => {
  if (t < AT.CITY) return mix(1, 0.05, smooth((t - 6556) / 37));
  return mix(1, 0.5, smooth((t - 6800) / 90));
};
// 天幕：揭示时整片灯黄，慢慢沉成夜色
const sky = (t) => {
  if (t < HOLE_OUT) return { top: deep, low: blue, horizon: 0.3 };
  if (t < AT.CITY) return { top: black, low: black };
  const k = smooth((t - 6786) / 90);
  const m = (a, b) => a.map((x, i) => mix(x, b[i], k));
  return { top: m(yellow, [1, 0, 0, 0.8]), low: m(cream, [1, 0, 0.0, 0.25]), rays: [0, 0, 22, 1 - k], horizon: 0.2 };
};
const HOLE_OUT = 6690;

export const entry = (film) => new World(film, {
  track: TRACK, seed: 21, half: 1.5, build, light: RAMP_LIGHT,
  hits: [
    ...KICK.hits({ 6440: 'mid', 6494: 'mid', 6644: 'mid' }),
    { at: AT.LAMPS, s: GO.at(AT.LAMPS), level: 'low', push: [0, -1, 0], p: TRACK.map(GO.at(AT.LAMPS), 1.45, 0.5), size: 1.7, stay: true },
    { at: AT.POST, s: POST.s, level: 'mid', push: [0, -1, 0], p: TRACK.map(POST.s, POST.v - POST.r, 0.5), size: 2.4, stay: true },
    { at: 6819, s: RIGHT.s, level: 'mid', push: [0, 1, 0], p: TRACK.map(RIGHT.s, RIGHT.r - RIGHT.v, 0.5), size: 2.4, stay: true },
    { at: AT.LAND, s: LIP + 3, level: 'mid', push: [0, 0, 1], p: TRACK.map(LIP + 3, 0, 0), quiet: true },
  ],
  vars(t) {
    const v = Array.from({ length: 12 }, () => [0, 1, 0]);
    v[3] = [wob(since(t, AT.ARCH), 0.045, 1.9, 13), 1, 0];
    v[4] = [t < AT.GATE ? 0 : -1.45 * (1 - Math.exp(-since(t, AT.GATE) / 2.2) * Math.cos(since(t, AT.GATE) * 0.55)), 1, 0];
    v[5] = [0, 1, t < AT.ARCH ? 0.15 : Math.exp(-since(t, AT.ARCH) / 16)];
    v[6] = [wob(since(t, AT.SEAM), 0.02, 0.21, 34), 1, 0];
    v[7] = [0, t < AT.CITY ? 0.1 : 1, t < AT.SEAM ? 0.2 : Math.exp(-since(t, AT.SEAM) / 14)];
    v[8] = [t - AT.CITY, 1, 0];
    v[9] = [t - AT.SEAM, 1, 0];
    v[10] = [t - AT.POST, 1, 0];
    v[11] = [0, t < AT.CITY ? 0.1 : 1, t < AT.CITY ? 0 : 1];
    v[15] = bump(AT.POST, t);
    v[16] = bump(6819, t);
    return KICK.vars(t, v);
  },
  look: { level, mono: false, floor: [2, 5, 1, 0.5], tints: [cream, tint, blue], sky },
  pose(w, t) {
    const city = t >= HOLE_OUT;
    const q = w.uniforms;
    q.uMono.value = city ? 0 : 1;
    q.uFloor.value.set(...(city ? [1, 6, 0, 0] : [2, 5, 1, 0.5]));
    const T = city ? [blue, cream, yellow] : [cream, tint, blue];
    q.uTintA.value.set(...T[0]);
    q.uTintB.value.set(...T[1]);
    q.uTintC.value.set(...T[2]);
    q.uGround.value = city ? STREET : TRACK.at(-20).p[2] - UNDER;
  },
});

// F6440 到 F6928 一个镜头不切。俯冲时视角猛地张开，镜头同时贴近，车头那一点的位置和大小不变
const WIDE = { at: [-6, -1.5, 3.2], fov: 55 };
const DEEP = { at: [-4.1, -1.0, 2.2], fov: 74 };
const REST = { at: [-5.4, -1.5, 2.3], fov: 62 };
const blend = (a, b, k) => ({ at: a.at.map((x, i) => mix(x, b.at[i], k)), fov: mix(a.fov, b.fov, k), xy: [0.42, 0.62] });
const rig = (t) => (t < 6760 ? blend(WIDE, DEEP, smooth((t - AT.DIVE) / 23)) : blend(DEEP, REST, smooth((t - 6760) / 60)));
// 镜头架在一辆匀着走的小车上，对着小车不对着球。球挨一下就从车前蹿出去，慢下来再退回来，左右也由它自己晃
const cart = (t) => {
  const n = 34;
  let [sum, all] = [0, 0];
  const on = (k) => GO.at(clamp(k, 6440, 6932)) + (k < 6440 ? (k - 6440) * 0.62 : k > 6932 ? (k - 6932) * 0.35 : 0);
  for (let i = -n; i <= n; i++) { const w = 1 + Math.cos((Math.PI * i) / (n + 1)); sum += on(t + i) * w; all += w; }
  return mix(on(t), sum / all, 0.72);
};
export const entryBall = (t) => {
  const s = GO.at(t);
  const f = TRACK.at(s);
  const lift = entryLift(t);
  return { s, p: TRACK.map(s, entrySide(t), 0.5 + lift), f, lift };
};
export const entryView = (t) => {
  // 右边那根柱子快到的时候，车让到左边，免得柱子贴着镜头挡住球
  const go = smooth((t - 6796) / 20);
  const base = rig(t);
  // 隧道里没有重音的那两秒，车让球先跑到右前方，再落回来
  const out = smooth((t - 6504) / 56) * (1 - smooth((t - 6572) / 62));
  // 楼一栋栋弹起来的时候，球荡到右边，再落回左边去挨那根缓冲柱
  const sway = smooth((t - AT.CITY - 1) / 26) * (1 - smooth((t - 6758) / 28));
  const g = { ...base, at: [base.at[0], mix(base.at[1], 1.7, go), base.at[2]], xy: [mix(0.42, 0.54, go) + 0.22 * out + 0.17 * sway, 0.62 - 0.11 * out - 0.03 * sway] };
  const s = cart(t);
  const [yaw, pitch] = TRACK.heading(s);
  const f = frame(yaw, pitch * 0.55);
  const foot = TRACK.map(s, 0, 0);
  const eye = foot.map((v, i) => v + f.T[i] * g.at[0] + f.L[i] * g.at[1] + (i === 2 ? g.at[2] : 0));
  const cam = aimAt(eye, TRACK.map(s, 0, 0.5), g.xy, g.fov);
  return carry(cam, entryBall(t).p, plankEnd(), (t - 6440) / 30);
};
export const entryEnd = () => seen(entryView(6927.99), entryBall(6927.99).p);
export const entryShot = { set: 'entry', rig: 'chase', right: true, ball: entryBall, view: entryView };
export function entryLift(t) {
  // 接缝只有轻微的竖向起伏，街面那一下是从小台阶落下来
  let z = 0;
  const k = t - AT.SEAM;
  if (k > 0 && k < 9) z += 0.09 * Math.sin((k / 9) * Math.PI);
  const off = GO.when(LIP);
  const d = (t - off) / (AT.LAND - off);
  if (d > 0 && d < 1) z += 2.4 * d * (1 - d);
  return z;
}
// 球面离受力面还差多少，首触当帧是零。自查用，其他场景里的 CONTACTS 同理
export const CONTACTS = () => [
  { at: AT.ARCH, name: '拱门下的压板', push: [0, 0, 1], gap: (t) => -GO.at(t) },
  { at: AT.LAMPS, name: '隧道护边', gap: (t) => 1 - entrySide(t) },
  { at: AT.SEAM, name: '桥面接缝', gap: (t) => SEAM - GO.at(t) },
  { at: AT.POST, name: '桥侧左缓冲柱', gap: (t) => Math.hypot(GO.at(t) - POST.s, POST.v - entrySide(t)) - POST.r - 0.5 },
  { at: 6819, name: '桥侧右缓冲柱', gap: (t) => Math.hypot(GO.at(t) - RIGHT.s, RIGHT.v + entrySide(t)) - RIGHT.r - 0.5 },
  { at: AT.LAND, name: '落到街面', gap: entryLift },
];
