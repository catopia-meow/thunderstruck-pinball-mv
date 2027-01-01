// 点名段（F15207–15975）用的十组零件长廊。每区一条自己的红轨，机台版和城市版只换外皮、灯和尺寸。
import { World, strike } from '../world.js';
import { Track } from '../track.js';
import { CLS, FX } from '../geom.js';
import { INK, PART, block, bulb, cabinet, clutter, floor, marquee, plastic, rail, seat, skyline, wire } from '../kit.js';
import { clamp, mix, smooth } from '../timeline.js';

export { INK };
const N = [0, 1, 0];
const { cream, tint, blue, deep, black, red, rust, yellow, orange, pink, sand } = INK;

// 配色：a 主色、a2 副色、b 深色结构、c 浅色收边、d 亮色
export const PAL = {
  brass: { a: orange, a2: red, b: blue, c: cream, d: red },
  carnival: { a: red, a2: rust, b: blue, c: cream, d: yellow },
  signal: { a: yellow, a2: orange, b: blue, c: cream, d: yellow },
  bone: { a: red, a2: tint, b: blue, c: cream, d: red },
  ink: { a: tint, a2: blue, b: blue, b2: deep, c: cream, d: cream },
  paper: { a: blue, a2: tint, b: blue, b2: tint, c: cream, d: tint },
  yard: { a: blue, a2: tint, b: blue, b2: deep, c: cream, d: tint },
  night: { a: red, a2: yellow, b: blue, b2: deep, c: cream, d: yellow, board: 7 },
  neon: { a: yellow, a2: red, b: blue, b2: deep, c: cream, d: red, board: 14 },
  day: { a: red, a2: orange, b: blue, b2: red, c: cream, d: yellow },
};
export const RAYS = (n = 26, k = 1) => [0, 0, n, k];

// 一枚针。局部 -y 朝红轨，针尖在原点。到了帧号 at 从 dist 以外弹进来，dist 为负是收回去
function needle(set, s, side, k, at, o, dist) {
  const b = seat(set, s, 1.72, side, { base: true, k });
  const fx = [FX.POP, at, dist, 0];
  const id = set.id();
  const go = (ink, more) => b.set({ ink, id, cls: CLS.SET, s: 0, n: 0, fx, hub: [0, 0, 0, -Math.PI / 2], ...more });
  const tip = [[0, 0], [0.42, 0.3], [0.42, 0.95], [-0.42, 0.95], [-0.42, 0.3]];
  go(o.tip).prism(tip, 0.02, 0.62, { side: { ink: o.tip } });
  go(cream, { id: set.id() }).prism([[0, 0.14], [0.26, 0.34], [0.26, 0.5], [-0.26, 0.5], [-0.26, 0.34]], 0.62, 0.7, { side: { ink: cream } });
  go(o.shaft, { id: set.id() }).box(-0.25, 0.95, 0.1, 0.25, 9, 0.54, { side: { ink: o.shaft } });
  for (let i = 0; i < 3; i++) go(o.tip, { id: set.id() }).box(-0.33, 1.25 + i * 0.42, 0.05, 0.33, 1.45 + i * 0.42, 0.6, { side: { ink: o.tip } });
}
// 左右缓弯，三十来个球径一折
const weave = (len) => {
  const out = [[-30, 0], [6, 0]];
  for (let s = 34, i = 0; s < len; s += 32, i++) out.push([s, i % 2 ? -10 + (i % 4) : 16 - (i % 3) * 2]);
  return [...out, [len + 40, 0]];
};
// 一条长廊。part 是主角零件，every 是间距，v 是离轨多远
export function corridor(film, o) {
  const len = o.len ?? 170;
  const track = new Track(o.path ?? weave(len), { at: [0, 0, 0] });
  const C = PAL[o.pal];
  return new World(film, {
    half: 1.5, seed: 3, ...o, track,
    build(set) {
      const [from, to] = [-28, len + 34];
      rail(set, { from, to, guard: o.guard ?? 1, skip: o.skip });
      floor(set, { from, to: to + 40, wide: 90 });
      for (const side of o.sides ?? [1, -1]) {
        let i = 0;
        if (o.part) for (let s = from + (side > 0 ? 4 : 4 + (o.stagger ?? 0)); s < to; s += o.every, i++) {
          const b = seat(set, s, o.v, side, { turn: -side * (o.turn ?? 0), ...(typeof o.lift === 'function' ? { z: o.lift(side) } : {}), k: o.k ?? 1 });
          PART[o.part](set, b, o.alt && i % 2 ? PAL[o.alt] : C, o.city, { ...o.args, i, side });
        }
        o.fill?.(set, side, from, to, C);
      }
      // 喊声伸出来的那枚针，拨着球往另一边走
      for (const g of o.gates ?? []) needle(set, g.s, g.side, g.k ?? 1.7, g.at, { tip: C.d, shaft: cream }, 9);
      o.extra?.(set, C, from, to);
    },
    extra: o.after,
  });
}
// 机台里：塑料片、钢丝轨、小件，尽头是侧板内壁
const machine = (o = {}) => (set, side, from, to, C) => {
  if (o.only && o.only !== side) return;
  if (o.clutter !== false) clutter(set, { from: from + 2, to, v: o.clutterV ?? 4.1, side, C });
  for (let s = from + 7; s < to; s += o.gap ?? 11) {
    const b = seat(set, s + set.rand() * 2, (o.v ?? 13) + set.rand() * 2, side, { turn: (set.rand() - 0.5) * 0.7 });
    plastic(set, b, C, set.pick(16), { h: 3.6 + set.rand() * 1.8, z: 1.2 + set.rand() * 1.8 });
  }
  if (o.wire !== false) for (let s = from; s < to; s += 20) wire(set, C, { from: s, to: s + 20, side, v: o.wireV ?? 10, z: o.wireZ ?? 6.5 });
  cabinet(set, { from: from - 10, to: to + 50, v: o.wall ?? 22, side, h: o.h ?? 13, C });
};
// 发射槽的灯排，放大成一面八层的灯墙，和看台一个样子
const bank = (set, side, from, to, C) => {
  const [deepness, tall] = [1.7, 1.15];
  for (let r = 0; r < 8; r++) {
    const [v, z] = [4.6 + r * deepness, 0.7 + r * tall];
    const ids = [set.id(), set.id()];
    for (let s = from; s < to; s += 4) {
      const b = set.at(s, side).free();
      const P = (x, q, h) => { const p = set.track.map(x, side * q, 0); return [p[0], p[1], h]; };
      b.set({ ink: C.a, id: ids[0], cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 1], hub: [0, 0, 0, 0] });
      b.quad(P(s, v, z - tall - 0.4), P(s + 4, v, z - tall - 0.4), P(s + 4, v, z), P(s, v, z));
      b.set({ ink: r % 2 ? cream : tint, id: ids[1] });
      b.quad(P(s, v, z), P(s + 4, v, z), P(s + 4, v + deepness, z), P(s, v + deepness, z));
    }
    for (let s = from + 1; s < to; s += 2.3) bulb(set, seat(set, s, v + 0.75, side), [0, 0, z], 0.36, { kind: 'bank', group: r, i: Math.round(s / 2.3) });
  }
  for (let s = from + 6; s < to; s += 13) plastic(set, seat(set, s, 20, side), C, set.pick(16), { h: 5, z: 10 });
};
// 城市里：远处两层天际线，近处夹着矮楼
export const town = (o = {}) => (set, side, from, to, C) => {
  if (o.low !== false) for (let s = from + 3; s < to; s += o.gap ?? 13) {
    const b = seat(set, s + set.rand() * 3, (o.v ?? 12) + set.rand() * 2, side);
    const h = 5 + set.rand() * 5;
    block(b, set, { w: 5 + set.rand() * 3, d: 5, h, layer: 50 + [0, 1, 4, 5][set.pick(4)], tile: 7, roof: C.b, trim: C.c, s: Math.floor(s) });
    if (set.rand() < 0.6) marquee(b, set, set.pick(16), { y: 0.3, z: h + 0.6, h: 2.2, s: Math.floor(s), lamps: 0.7 });
  }
  skyline(set, { from: from - 10, to: to + 40, v: o.far ?? 24, side, C, tall: o.tall ?? 17 });
};

export const DUSK = { top: [1, 0, 0, 0.85], low: [1, 0, 0, 0.25], horizon: 0.3 };
// 夜街的雷。每下低鼓整条街被照亮一下，隔一下在路的尽头劈一道，左右轮着来
export const storm = (film, level, look) => {
  const flash = (t) => {
    const [, q, hard] = film.score.beat(film.score.low, t);
    return hard * Math.min(1, q / 2) * Math.exp(-Math.max(0, q - 3) / 7);
  };
  return {
    look: { ...look, level: (t) => level + 0.36 * flash(t), sky: (t) => ({ ...DUSK, top: [1, 0, 0, mix(0.85, 0.3, flash(t))], low: [1, 0, 0, mix(0.25, 0, flash(t))] }) },
    sparks(b, t, shot, w) {
      const [n, q] = film.score.beat(film.score.low, t);
      if (shot.rig === 'top' || n % 2) return;
      const { s } = w.ball(t, shot);
      const far = shot.rig === 'front' ? -110 : 110;
      const p = w.track.map(s + far, (n % 4 ? 1 : -1) * 9, 0);
      strike(b.free(), w.view(t, shot).eye, [p[0], p[1], -4], 78, q, n * 7 + 3);
    },
  };
};
const PRESS = (top, low, n = 26) => ({ top, low, rays: RAYS(n), horizon: 0.35 });

// 灯泡巷：球前面的灯一盏接一盏亮起来，过去以后慢慢暗
export const chaseLamps = (reach = 26) => (t, l, c) => {
  const d = l.s - c.ball.s;
  if (l.kind === 'rail') return d > -2 && d < 24 ? 1 - Math.max(0, d) / 26 : 0.1;
  const on = smooth((reach - d) / 6) * (d > 0 ? 1 : Math.exp(d / 14));
  const beat = 0.72 + 0.4 * Math.exp(-((c.snaps + (l.group ?? 0)) % 2 ? c.sSnap : c.sLow) / 7);
  return clamp(on * beat, 0.06, 1.1);
};

const CLOSE = 2852; // 两排针合拢
export const ZONES = {
  bank: (film) => corridor(film, {
    pal: 'bone', sides: [1], seed: 19, fill: bank, len: 80,
    light: (t, l, c) => {
      if (l.kind === 'rail') return chaseLamps(26)(t, l, c);
      // 一列列往前跑，低鼓时整面一起亮
      const run = (((l.i - l.group - Math.floor(t / 3)) % 6) + 6) % 6;
      return [1.15, 0.8, 0.5, 0.34, 0.3, 0.3][run] + 0.3 * Math.exp(-c.sLow / 7);
    },
    look: { level: 0.3, floor: [2, 7, 0.7, 0.5], tints: [blue, deep, red], sky: { top: black, low: deep } },
  }),
  // 机台里的八区
  coil: (film) => corridor(film, {
    part: 'coil', pal: 'brass', every: 8, stagger: 4, v: 6.4, seed: 11, fill: machine(), gates: [{ s: 18, side: 1, at: 2203 }], path: [[-30, 0], [16, 0], [40, -18], [72, 10], [104, -14], [136, 8], [210, 0]],
    look: { floor: [2, 7, 0.7, 0.5], tints: [yellow, orange, blue], sky: PRESS(cream, yellow) },
  }),
  spinner: (film) => corridor(film, {
    part: 'spinner', pal: 'carnival', every: 8, stagger: 4, v: 6.2, turn: 0.6, seed: 12, fill: machine({ v: 12 }), gates: [{ s: 7.5, side: -1, at: 2419 }],
    look: { floor: [3, 3.4, 0, 0.5], tints: [cream, tint, red], sky: PRESS(cream, pink) },
  }),
  bat: (film) => corridor(film, {
    part: 'bat', pal: 'signal', every: 9, stagger: 4.5, v: 6.6, seed: 13, args: { flip: 1 }, fill: machine({ v: 12, clutterV: 4 }),
    vars: (t, shot, ball) => { const [, k] = film.score.beat(film.score.snap, t); const a = k < 3 ? k / 3 : Math.exp(-(k - 3) / 7); return [N, [0.35 - 1.05 * a, 1, 0]]; },
    look: { floor: [4, 5, 0.9, 0.5], tints: [red, rust, cream], sky: PRESS(yellow, orange) },
  }),
  pins: (film) => corridor(film, {
    part: 'pins', pal: 'bone', every: 2.8, stagger: 1.4, v: 2.3, k: 1.7, lift: (side) => (side > 0 ? 0.75 : -0.1), seed: 14, args: { kind: 1, long: 3 }, fill: machine({ v: 11, only: 1, clutter: false }),
    vars: (t) => { const k = t - CLOSE; return [N, N, [k < 0 ? -2.6 : -2.6 * Math.exp(-k / 2.4) * Math.cos(k * 0.55), 1, 0]]; },
    look: { floor: [6, 2.2, 0, 0], tints: [blue, tint, red], sky: PRESS(tint, blue) },
  }),
  lamp: (film) => corridor(film, {
    part: 'lamp', pal: 'ink', every: 5, stagger: 2.5, v: 5, seed: 15, fill: machine({ v: 11 }), light: chaseLamps(30),
    look: { mono: true, level: 0.62, floor: [5, 3, 0, 0.5], tints: [blue, tint, cream], sky: { top: deep, low: blue, horizon: 0.3 } },
  }),
  bumper: (film) => corridor(film, {
    part: 'bumper', pal: 'paper', every: 7.4, stagger: 3.7, v: 6.6, seed: 16, fill: machine({ v: 13 }), len: 205, gates: [{ s: 14, side: 1, at: 4256 }],
    look: { mono: true, floor: [3, 3, 0, 0.5], tints: [cream, tint, blue], sky: PRESS(tint, cream) },
  }),
  speaker: (film) => corridor(film, {
    part: 'speaker', pal: 'paper', every: 6.2, stagger: 3.1, v: 4.6, seed: 17, fill: machine({ v: 12, clutter: false, wireZ: 8 }), len: 205, gates: [{ s: 7, side: 1, at: 4688 }],
    look: { mono: true, floor: [6, 3, 0, 0], tints: [tint, blue, cream], sky: PRESS(cream, tint, 20) },
  }),
  target: (film) => corridor(film, {
    part: 'target', pal: 'ink', every: 9, stagger: 4.5, v: 6.2, turn: 0.6, seed: 18, fill: machine({ v: 11 }), len: 205, gates: [{ s: 17, side: -1, at: 5119 }],
    look: { mono: true, floor: [2, 5, 1, 0.5], tints: [cream, tint, blue], sky: PRESS(blue, tint) },
  }),
  // 城市里的八区，和机台里一一对应
  lampCity: (film) => corridor(film, {
    part: 'lamp', pal: 'night', city: true, every: 5, stagger: 2.5, v: 5, seed: 15, fill: town({ v: 9 }), light: chaseLamps(34), len: 260,
    ...storm(film, 0.34, { floor: [1, 6, 0, 0], tints: [blue, cream, yellow] }),
  }),
  // 俯视用的圆楼群：楼矮一截，屋顶全露出来，和机台里的桩盖对得上
  bumperRoof: (film) => corridor(film, {
    part: 'bumper', pal: 'night', alt: 'neon', city: true, every: 7.4, stagger: 3.7, v: 6.6, seed: 16, args: { h: 2.6 }, fill: town({ v: 14 }), len: 260,
    ...storm(film, 0.42, { floor: [1, 6, 0, 0], tints: [blue, cream, red] }),
  }),
  speakerCity: (film) => corridor(film, {
    part: 'speaker', pal: 'neon', alt: 'night', city: true, every: 6.2, stagger: 3.1, v: 4.6, seed: 17, fill: town({ v: 13, low: false }), len: 260,
    ...storm(film, 0.4, { floor: [1, 6, 0, 0], tints: [blue, cream, yellow] }),
  }),
  targetCity: (film) => corridor(film, {
    part: 'target', pal: 'night', alt: 'neon', city: true, every: 6.4, stagger: 3.2, v: 6, turn: 0.95, seed: 18, fill: town({ v: 10 }), len: 320,
    ...storm(film, 0.34, { floor: [1, 6, 0, 0], tints: [blue, cream, red] }),
  }),
  coilCity: (film) => corridor(film, {
    part: 'coil', pal: 'day', city: true, every: 8, stagger: 4, v: 6.4, seed: 11, fill: town(),
    look: { floor: [1, 6, 0, 0], tints: [cream, blue, yellow], sky: PRESS(yellow, cream) },
  }),
  spinnerCity: (film) => corridor(film, {
    part: 'spinner', pal: 'day', city: true, every: 12, stagger: 6, v: 6.6, turn: 0.45, seed: 12, fill: town({ low: false }),
    look: { floor: [1, 6, 0, 0], tints: [cream, blue, red], sky: PRESS(cream, orange) },
  }),
  pinsCity: (film) => corridor(film, {
    part: 'pins', pal: 'day', city: true, every: 4, stagger: 2, v: 4.2, seed: 14, fill: town({ v: 9 }),
    look: { floor: [1, 6, 0, 0], tints: [cream, red, blue], sky: PRESS(cream, tint) },
  }),
};
