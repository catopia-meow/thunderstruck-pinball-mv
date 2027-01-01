// 台面全图和整机。第二次副歌的俯瞰、终段的两轮连撞、整间弹珠厅和断电都在这张 40 × 19 D 的台面上。
// 台面和零件在 playfield.js，球走哪条路、撞什么在 plays.js，这里只管机台外壳、灯和镜头。
import { World, RIG, aimAt, seen, star } from '../world.js';
import { lerp, ride, soft, still, swoop } from '../cams.js';
import { CLS, FX } from '../geom.js';
import { Gears } from '../gear.js';
import { Kicks } from '../kicks.js';
import { dock, glide, washes } from './room.js';
import { INK, bulb, card } from '../kit.js';
import { LAYER } from '../art.js';
import { PAL } from './zones.js';
import { BLOCKS, BOB, FIELD, PARTS, TRACK as LANE } from '../plan.js';
import { part } from '../route.js';
import { bob, plays } from '../plays.js';
import { RAILS, Rails, V, gears, lamplight, playfield, trail } from '../playfield.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, rust, yellow, orange } = INK;
export const T = { HIT: 9761, DIVE: 9986, CUT: 10068, BACK: 15976, WIDE: 16216, TURN: 16555, LAST: 16713, TILT: 16819, LAMP: 16965, GATE: 17069 };
const FIELD_RAILS = new Rails(1);
const [PIN, GATE] = [part('mainpin'), part('gate')];
// 邻座的机台按离这台多远分三圈，每圈单双两拨，各占一个机关号。断电时一圈一圈往外灭
const OTHER = [[16, 17], [35, 36], [37, 38]];
const OUT = [16836, 16848, 16860];

const D = PAL.day;
const [W, H] = [FIELD.w, FIELD.h];
// 一台机器的外壳：四边木框，侧板，机头背箱，四条腿。给了 slot 的是别的机台，F15976 才露面，背箱上是一块字牌，台面从简
function shell(set, [ox, oy] = [0, 0], { slot = 0, ring = 0, odd = 0, trim = red, edge = yellow, word = 0 } = {}) {
  const none = [0, 0, 0, 0];
  const fx = slot ? [FX.SHOW, T.BACK, 0, 0] : none;
  const body = slot ? { cls: CLS.MECH, s: 0, n: slot, fx, hub: none } : { cls: CLS.SET, s: 0, n: 0, fx, hub: none };
  const skin = (layer) => ({ ink: blue, id: set.id(), hub: none, fx, n: layer, ...(slot ? { cls: CLS.CROWD, s: slot * 10 + 1 } : { cls: CLS.SKIN, s: 0 }) });
  const go = (x, side = slot ? 0 : 1, act = '') => set.at(ox + x, side, act).place([ox, oy, 0]);
  const head = slot ? '' : 'head'; // 自己的背箱单独一批，镜头换到机头那一角往回看的时候不画
  const box = (x0, y0, z0, x1, y1, z1, ink, top) => go(x0).set({ ink, id: set.id(), ...body }).box(x0, y0, z0, x1, y1, z1, { top: { ink: top ?? ink }, side: { ink } });
  box(-1.5, -1.3, 0, W + 1, -0.02, 1.7, blue, trim);
  box(-1.5, H + 0.02, 0, W + 1, H + 1.3, 1.7, blue, trim);
  box(-1.5, -1.3, 0, -0.02, H + 1.3, 1.25, blue, edge);
  box(W + 0.02, -1.3, 0, W + 1.3, H + 1.3, 2.4, blue, blue);
  const wall = (x0, y0, x1, y1, z0, z1, u) => {
    const b = go(x0, 0);
    const l = Math.hypot(x1 - x0, y1 - y0);
    const n = [(y1 - y0) / l, (x0 - x1) / l, 0];
    b.set(skin(LAYER.panel));
    const [a, c] = [u, u + l / 42];
    const h = (z1 - z0) / ((42 * 9) / 16);
    b.tri([x0, y0, z0], [x1, y1, z0], [x1, y1, z1], n, n, n, [a, 0.1], [c, 0.1], [c, 0.1 + h]);
    b.tri([x0, y0, z0], [x1, y1, z1], [x0, y0, z1], n, n, n, [a, 0.1], [c, 0.1 + h], [a, 0.1 + h]);
  };
  wall(-1.5, -1.3, W + 1.3, -1.3, -13, 0, 0);
  wall(W + 1.3, H + 1.3, -1.5, H + 1.3, -13, 0, 0);
  wall(-1.5, H + 1.3, -1.5, -1.3, -13, 0, 1.2);
  {
    // 投币门和发射杆
    const b = go(-2);
    b.set({ ink: deep, id: set.id(), ...body }).box(-1.75, 5.5, -11, -1.5, 13.5, -3.6, { side: { ink: cream } });
    for (const y of [7.4, 11.6]) b.set({ ink: red, id: set.id() }).box(-1.95, y - 0.8, -9.4, -1.7, y + 0.8, -6.2, { side: { ink: yellow } });
    b.set({ ink: cream, id: set.id() }).lathe([[0.35, 0], [0.35, 3.4], [0.8, 3.5], [0.8, 4.4], [0, 4.7]], 14, (x, y, z) => [-1.5 - z, 1.5 + y, -2.4 + x]);
  }
  for (const [x, y] of [[-0.6, -0.9], [-0.6, H + 0.9], [W, -0.9], [W, H + 0.9]]) {
    const b = go(x);
    b.set({ ink: cream, id: set.id(), ...body }).box(x - 0.8, y - 0.55, -36, x + 0.8, y + 0.55, -9, { side: { ink: tint } });
    b.set({ ink: red, id: set.id() }).lathe([[1.5, -36.6], [1.5, -36], [0.6, -35.4]], 14, (a, c, z) => [x + a, y + c, z]);
  }
  // 背箱
  const [x, z0, z1] = [W + 2.2, 4.5, 4.5 + 24 * 0.72];
  const b = go(x, undefined, head);
  b.set({ ink: blue, id: set.id(), ...body }).box(x, -3.4, z0 - 2.4, x + 5, H + 3.4, z1 + 1.4, { side: { ink: trim } });
  b.set({ ink: cream, id: set.id() }).box(x - 0.2, -3, z0 - 0.5, x, H + 3, z1 + 0.6, { side: { ink: edge } });
  const face = (list, n, layer, [u0, v0, u1, v1]) => {
    const c = go(list[0][0], 0, head);
    c.set(skin(layer));
    c.tri(list[0], list[1], list[2], n, n, n, [u0, v0], [u1, v0], [u1, v1]);
    c.tri(list[0], list[2], list[3], n, n, n, [u0, v0], [u1, v1], [u0, v1]);
  };
  const pane = (a, c, d) => [[H + 2.5, a], [-2.5, a], [-2.5, c], [H + 2.5, c]].map(([y, z]) => [x - d, y, z]);
  if (slot) {
    const m = (z0 + z1) / 2;
    b.set({ ink: edge, id: set.id() }).box(x - 0.3, -2.5, z0, x - 0.2, H + 2.5, z1, { side: { ink: edge } });
    face(pane(m - 6.4, m + 6.4, 0.34), [-1, 0, 0], LAYER.word + word, [0, 0, 1, 1]);
    face([[0, 0, 0], [W, 0, 0], [W, H, 0], [0, H, 0]], [0, 0, 1], LAYER.field, [0, 0, 1, 1]);
    const c = go(W / 2, 0);
    for (const [half, z, ink] of [[1, 0.06, red], [0.66, 0.12, black]]) {
      c.set({ ink, id: set.id(), ...body });
      for (const lane of RAILS.map((k) => FIELD_RAILS.lanes[k])) {
        const n = Math.ceil(lane.length / 0.8);
        const P = (j, v) => { const p = lane.map((j / n) * lane.length, v, 0); return [p[0], p[1], p[2] + z]; };
        for (let i = 0; i < n; i++) c.quad(P(i, -half), P(i + 1, -half), P(i + 1, half), P(i, half));
      }
    }
    for (const [i, p] of PARTS.filter((q) => q.r).entries()) c.set({ ink: [yellow, red, cream][(i + word) % 3], id: set.id(), ...body }).lathe([[p.r, 0], [p.r, 1.3], [p.r * 0.4, 1.9], [0, 1.95]], 16, (a, e, z) => [p.x + a, p.y + e, z]);
    for (const [i, q] of BLOCKS.entries()) c.set({ ink: blue, id: set.id(), ...body }).box(q.x - q.w / 2, q.y - q.h / 2, 0, q.x + q.w / 2, q.y + q.h / 2, 1.4, { top: { ink: [red, yellow, cream][(i + word) % 3] }, side: { ink: blue } });
  } else {
    const h = (z1 - z0) / (((H + 5) * 9) / 16);
    face(pane(z0, z1, 0.24), [-1, 0, 0], LAYER.glass, [0, 0.5 - h / 2, 1, 0.5 + h / 2]);
  }
  for (let i = 0; i < 14; i += slot ? 2 : 1) for (const z of slot ? [z1 + 0.5] : [z0 - 0.4, z1 + 0.5]) {
    const e = set.at(ox + x - 1, 0, head);
    e.place([ox + x - 0.3, oy - 2.4 + i * ((H + 4.8) / 13), z], [0, -1, 0], [1, 0, 0], [0, 0, 1]);
    e.at = { s: ox + x, side: 1 };
    bulb(set, e, [0, 0, -0.3], slot ? 0.5 : 0.3, { bare: true, group: slot ? odd : i % 2, ring, kind: slot ? 'other' : 'edge', fx });
    e.free();
  }
}
// 轨边的踢板。机头弯外侧那根两趟都抽在同一处，只装一根
let kicks;
const kickers = (score) => (kicks ??= (() => {
  const { route, paddles } = plays(score).back;
  return new Kicks(paddles.map(([f], i) => {
    const b = route.at(f + 0.01);
    return { at: f, s: b.s, v: b.side, side: -1, like: i === 5 ? 1 : undefined, map: (s, v, z) => b.lane.map(s, v, z) };
  }), { first: V.KICK, slots: 5, out: 1.35 });
})());

// 倾斜摆锤一套：吊杆从头顶下来，中段套着铜圈，圈子上头是 TILT 灯牌，两面都有字。球撞上锤头，杆子荡开磕到铜圈，灯牌亮，全厅断电
const HANG = 12; // 吊杆的转轴离台面多高
const RING = 4.2;
function tilter(gears, set) {
  const own = (b, ink, more) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0], ...more });
  gears.add((b) => {
    const at = (x, y, z) => [x, y, z - HANG];
    own(b, cream).lathe([[0.12, 2.9], [0.12, HANG + 14]], 12, at);
    // 锤头在球心那个高度上是一圈直的钢箍，球就碰在这里
    own(b, red).lathe([[0, 0.05], [0.13, 0.08], [0.24, 0.2]], 20, at);
    own(b, cream).lathe([[0.24, 0.2], [BOB.r, 0.22], [BOB.r, 0.9], [0.3, 1.02]], 20, at);
    own(b, red).lathe([[0.3, 1.02], [0.82, 1.5], [0.9, 1.95], [0.82, 2.35]], 22, at);
    own(b, yellow).lathe([[0.82, 2.35], [0.62, 2.6], [0.2, 2.8], [0.2, 3.0], [0, 3.02]], 22, at);
  }, (t) => { const [z, x] = bob(t); return { p: [BOB.x, BOB.y, z - 0.08 + HANG], tilt: Math.asin(clamp(x / (HANG - 0.5), -1, 1)), show: z < 40 }; });
  gears.add((b) => {
    const turn = (list, n, z) => own(b, yellow).lathe(list, n, (x, y, h) => [x, y, z + h]);
    turn([[0.62, 0], [0.98, 0], [0.98, 0.3], [0.62, 0.3], [0.62, 0]], 28, RING);
    for (const y of [-1.3, 1.3]) {
      own(b, cream).box(-0.09, Math.min(y, y * 0.7), RING + 0.06, 0.09, Math.max(y, y * 0.7), RING + 0.24);
      own(b, cream).lathe([[0.1, 0], [0.1, 30]], 8, (x, a, z) => [x, y + a, RING + 0.06 + z]);
    }
    // 灯牌平时是块暗板，碰上了才亮
    for (const side of [1, -1]) {
      b.place([side * 0.32, 0, 0], [0, side, 0], [-side, 0, 0], [0, 0, 1]);
      card(b, set, { x: 0, y: -0.1, z: 5.1, w: 4.6, h: 4.6, d: 0.12, layer: LAYER.tilt, s: -1, side: red, fx: [FX.SHOW, T.TILT + 1, 0, 0], hub: [0, 0.3, 7.4, 0] });
      b.free();
    }
    own(b, deep).box(-0.3, -2.3, 5.1, 0.3, 2.3, 9.7, { side: { ink: deep } });
    for (const z of [4.95, 9.65]) own(b, red).box(-0.42, -2.45, z, 0.42, 2.45, z + 0.2);
    for (const y of [-2.45, 2.27]) own(b, red).box(-0.42, y, 4.95, 0.42, y + 0.18, 9.85);
  }, (t) => ({ p: [BOB.x, BOB.y, bob(t)[0] - 0.08], turn: SIGN, show: bob(t)[0] < 40 }));
}
const SIGN = 0.8; // 灯牌正对着玩家那头的机位

let gear;
function build(set, score) {
  playfield(set, { zoom: 1, C: D, city: true });
  shell(set);
  kickers(score).build(set, (s, o) => set.at(o[0], 0));
  gear = new Gears(set, D, plays(score).back);
  tilter(gear, set);
  // 同一间厅里的别的机台，退远了才看见。单双数两拨，跟着脆击轮流亮
  let n = 0;
  for (const ox of [0, 92, 184]) for (let oy = -108; oy <= 108; oy += 36, n++) {
    if (!ox && !oy) continue;
    const ring = Math.min(2, Math.abs(oy) / 36 - (ox ? 0 : 1) + ox / 92);
    shell(set, [ox, oy], { slot: OTHER[ring][n % 2], ring, odd: n % 2, trim: [red, yellow, cream][n % 3], edge: [yellow, red, cream][(n + 1) % 3], word: (n * 3) % 8 });
  }
  // 房间地面。低鼓一到，整台机器在地上一跳，画面跟着机器走，看上去是地面往下掉
  {
    const b = set.at(0, 0).free();
    const n = [0, 0, 1];
    b.set({ ink: blue, id: 1, cls: CLS.GROUND, s: 0, n: 0, fx: [FX.HOP, -1.5, 0, 0], hub: [0, 0, 0, 0] });
    // 花样从机台正中量起，亮格才能一圈圈往外推
    const q = [[-200, -260], [400, -260], [400, 280], [-200, 280]];
    const V = q.map(([x, y]) => [x, y, -36.6]);
    const U = q.map(([x, y]) => [x - W / 2, y - H / 2]);
    b.tri(V[0], V[1], V[2], n, n, n, U[0], U[1], U[2]);
    b.tri(V[0], V[2], V[3], n, n, n, U[0], U[2], U[3]);
  }
}

const playAt = (score, t) => (t < 12000 ? plays(score).over : plays(score).back);
export const tableBall = (score, t) => FIELD_RAILS.ball(playAt(score, t), t);

const dark = (t) => t > T.TILT; // 碰上那一帧灯还亮着，下一帧全黑
const SIZE = { 胶圈桩: 2.1, 计分轮: 2.1, 音箱: 2, 落靶: 2, 左拨板: 1.8, 右拨板: 1.5, 侧针: 1.6, 右侧弹弓: 1.6, 坡道裙板: 1.4, 拨板导轨: 1.4 };
// 每次接触都顺着实际受力的方向后坐一点。断电以后只有落进回收门那一下是重的
const HARD = new Set([16055, 16082, 16109, 16135, 16187, 16214, 16555, 16582, 16608, 16713, 16739, 16766, 16793]);
const hits = (score) => {
  const { over, back } = plays(score);
  const low = over.met.filter((m) => SIZE[m.what]).map((m) => ({ at: m.at, level: 'low', stay: true, dir: m.normal, p: m.p, size: SIZE[m.what] }));
  // 自然回弹不爆花，免得和重音抢
  const main = back.met.filter((m) => SIZE[m.what] && m.at !== T.LAMP && !back.hits.find(([f]) => f === m.at)[2])
    .map((m) => ({ at: m.at, level: HARD.has(m.at) ? 'mid' : 'low', stay: true, push: [...m.normal, 0], p: m.p, size: HARD.has(m.at) ? 2.4 : 1.7 }));
  return [
    ...low, ...main, ...kickers(score).hits(Object.fromEntries(back.paddles.map(([f]) => [f, 'mid']))),
    { at: T.HIT, level: 'big', dir: [0.95, 0.1], p: [PIN.x + PIN.r, PIN.y, 0.5] },
    { at: T.TILT, level: 'big', push: [1, 0, 0], p: [BOB.x + BOB.r, BOB.y, 0.5], quiet: true },
    { at: T.GATE, level: 'big', plate: false, dir: [0.4, -0.8], p: back.met.find((m) => m.at === T.GATE).p, size: 1.3 },
  ].sort((a, b) => a.at - b.at);
};

// 终段台面的底色。球快、镜头远的时候只用两种深色，球和它身后的亮轨自己跳出来。实测里更重的那几下才荡开换一套
const NIGHT = [blue, deep];
const DUSK = [deep, blue];
const EMBER = [rust, deep];
const HOT = [red, rust];
const SUN = [yellow, orange];
const TONES = [[16055, HOT], [16082, DUSK], [16135, HOT], [16187, NIGHT], [16214, DUSK], [16267, NIGHT], [16292, DUSK], [16449, NIGHT], [16476, DUSK], [16502, NIGHT], [16529, DUSK], [16555, NIGHT], [16608, HOT], [16660, NIGHT], [16687, EMBER], [16713, HOT], [16739, SUN], [16766, HOT], [16793, SUN]];

export const overShot = (score) => ({ set: 'table', rig: 'top', right: true, ball: (t) => tableBall(score, t), view: overView });
export const backShot = (score) => ({ ...overShot(score), view: backView });

export const table = (film) => {
  const { score } = film;
  const back = plays(score).back;
  const paint = washes(TONES.map(([f]) => ({ at: f, p: tableBall(score, f).p })), [DUSK, ...TONES.map(([, c]) => c)].map(([a, b]) => [a, b, cream]), 2.8);
  const tone = (t) => TONES.findLast(([f]) => f < t)?.[1] ?? DUSK;
  return new World(film, {
    track: FIELD_RAILS, seed: 61, half: LANE.half, build: (set) => build(set, score), hits: hits(score), key: [-0.46, 0.38, 0.8],
    on: (act, t) => t < T.TURN || t >= T.LAST,
    extra: (w) => gear.mount(w),
    vars: (t) => {
      const v = gears(playAt(score, t), t, { score, off: T.TILT + 1 });
      kickers(score).vars(t, v);
      if (dark(t)) for (let i = 0; i < 5; i++) v[V.KICK + i][1] = 0.05;
      // 邻座的机台每圈两拨，跟着脆击轮流亮。断电从我们这台往外传，一圈一圈灭
      const [snaps, q] = score.beat(score.snap, t);
      OTHER.forEach((pair, r) => pair.forEach((slot, odd) => (v[slot] = [0, t >= OUT[r] ? 0 : (snaps + odd) % 2 ? 0.3 + 0.4 * Math.exp(-q / 11) : 0.2, 0])));
      // 断电以后拨板是死的，球碰上去那一刻灯排亮起来，照出两块板和中间的缺口
      if (dark(t)) for (const i of [V.LEFT, V.RIGHT]) v[i][1] = mix(0.05, 0.6, smooth((t - T.LAMP + 2) / 8) * (1 - 0.7 * smooth((t - 17010) / 40)));
      return v;
    },
    light: (t, l, c) => {
      if (l.kind === 'other') return t < T.BACK || t >= OUT[l.ring] ? 0 : (c.snaps + l.group) % 2 ? 0.55 + 0.5 * Math.exp(-c.sSnap / 9) : 0.3;
      if (dark(t)) {
        // 只剩灯排一列一列追着球亮
        if (l.kind !== 'bank' || t < T.LAMP) return 0;
        const d = clamp(((c.ball.p[0] - part('lamps').x) / (part('lamps').w - 0.7)) * 7 + 3.5, 0, 7) - l.i;
        return smooth((t - T.LAMP) / 6) * Math.max(Math.exp(-d * d * (d < 0 ? 0.35 : 1.6)), l.i ? 0 : 0.75 * smooth((t - 17030) / 14));
      }
      return lamplight(playAt(score, t), t, l, c) ?? ((c.snaps + (l.group ?? 0)) % 2 ? 0.55 + 0.5 * Math.exp(-c.sSnap / 9) : 0.3);
    },
    look: {
      // 退远以后换细笔勾线，小零件才不会糊成一团黑
      pen: (t) => (t < T.BACK ? 1 : mix(1, 0.6, clamp((far(t) - 30) / 60))) + (dark(t) ? 0.3 * smooth((t - T.TILT - 30) / 60) : 0),
      // 终段台面压暗一档，每下低鼓整台机器亮一下
      level: (t) => {
        if (dark(t)) return 0;
        if (t < T.BACK) return 1;
        const [, k, hard] = score.beat(score.low, t);
        // 镜头退远、球变小的时候再压一档，球和它的星芒、亮轨不跟着暗，手机上也找得到
        const low = t < T.TURN ? mix(0.8, 0.5, smooth((t - 16258) / 36)) : t < T.LAST ? 0.64 : 0.8;
        return mix(1, low + (1 - low) * hard * Math.min(1, k / 2) * Math.exp(-Math.max(0, k - 2) / 10), smooth((t - T.BACK - 40) / 60));
      },
      paint: (t) => t >= T.BACK, tints: (t) => (t < T.BACK ? [blue, deep, cream] : paint.tints(t)), wash: (t) => (t < T.BACK || dark(t) ? null : paint.wash(t)),
      off: dark, edge: 1, floor: [8, 11, 0, 0], margin: -9, ground: 0,
      sky: (t) => (dark(t) ? { top: black, low: black } : { top: deep, low: blue, horizon: 0.1 }), streak: 0.7, rush: 0.08,
      wipe: (t) => (t < 9900 ? [PIN.x + 0.6, PIN.y, Math.max(0.5, (t - T.HIT - 2) * 3.1), 0.04] : [0, 0, 0, 0]),
    },
    pose(w, t) {
      gear.pose(t);
      w.uniforms.uEdge.value = dark(t) ? 0.05 : 1;
      w.uniforms.uFloor.value.z = dark(t) ? 0 : smooth((t - T.BACK - 30) / 60);
      w.uniforms.uSquat.value *= t > 15000 ? 0.75 : 0.5;
    },
    // 球身后的亮轨，加上衬在球后面的星芒，每下低鼓胀一次。镜头退得越远，两样都越大
    sparks(b, t, shot, w) {
      const play = playAt(score, t);
      const ball = tableBall(score, t);
      const { eye } = w.view(t, shot);
      const away = Math.hypot(...ball.p.map((x, i) => x - eye[i]));
      if (dark(t)) {
        // 断电后全场只剩球上这一点反光，镜头贴近了就收掉
        const r = Math.max(1.5, away * 0.05) * (1 - smooth((t - 16940) / 45));
        if (r > 0.6) star(b.free(), ball.p, eye, r, 0.12, true);
        return;
      }
      const over = t < 12000;
      const on = over ? smooth((t - T.HIT - 4) / 20) * (1 - smooth((t - T.DIVE) / 50)) : smooth((t - T.BACK - 4) / 24);
      if (on < 0.03) return;
      const k = over ? 0 : smooth((away - 34) / 50);
      const [, q, hard] = score.beat(score.low, t);
      const beat = 0.82 + 0.5 * hard * Math.min(1, q / 2) * Math.exp(-Math.max(0, q - 2) / 7);
      // 亮轨跟着速度走：慢的时候短而细，挨了一下才长起来
      const v = over ? 0 : Math.hypot(...[0, 1].map((i) => tableBall(score, t).p[i] - tableBall(score, t - 1).p[i]));
      const bright = !over && tone(t) === SUN;
      trail(b, play, t, (over ? 9 : (5 + 9 * smooth(v / 0.9)) * (1 + 0.9 * k)) * on, over ? 0.46 : 0.42 + 0.34 * k, { rim: 0.16 + 0.24 * k, inks: bright ? [cream, deep] : [cream, yellow] });
      // 快碰上的时候星芒收进球后面，看得见撞在哪里，碰完再弹开
      const near = play.met.reduce((m, h) => { const d = t - h.at; return Math.max(m, d < -9 || d > 5 ? 0 : d < 0 ? smooth((d + 9) / 7) : d < 2 ? 1 : 1 - (d - 2) / 3); }, 0);
      const size = over ? Math.max(1.55, away * 0.027) : away * mix(0.036, 0.046, k);
      star(b, ball.p, eye, on * size * mix(1, over ? 0.42 : 0.6, near) * beat, 0.12);
    },
  });
};

// F9764 起：贴着撞点拔到正上方停住，球自己在台面上弹。左拨板把球打回坡道，镜头跟着压下去，落到球后面
export function overView(t, w) {
  const ball = (n) => tableBall(w.film.score, n).p;
  const punch = w.punch ?? 0;
  const above = (n) => {
    const p = ball(n);
    const up = 1 - Math.exp(-Math.max(0, n - 9764) / 6.5);
    const [cx, cy, top] = [FIELD.w / 2, FIELD.h / 2, 35.5];
    // 正俯视，画面上方是机台左侧
    const near = [p[0] - 1.9, p[1] - 6.5, 2.9];
    return aimAt(lerp(near, [cx, cy - 0.35, top], up), lerp(p, [cx, cy, 0], up), [mix(0.44, 0.5, up), mix(0.56, 0.5, up)], mix(54, 34.5, up) + punch * 0.3);
  };
  // 坡道正朝机头，镜头从右后方高过线圈和翻面幕墙，一路跟在球后
  const g = RIG.street;
  const behind = (n) => { const p = ball(n); return aimAt([p[0] + g.at[0], p[1] + g.at[1], 3.2], p, g.xy, g.fov + punch * 0.5); };
  return swoop(t, [T.DIVE, T.CUT - 12], above, behind, ball);
}
// ── 终段的机位 ──────────────────────────────────
// 第一轮连撞在机台左侧定住，球横着从画面这头打到那头；坡顶挨了一抽，镜头退出去，看见整间弹珠厅；推杆一响又扑回来，先赶到侧针那里等着。
// 第二轮从机头右角往回看，球撞完转盘一路退到拨板跟前。最后一记长射换到玩家这头，球从镜头跟前打到最远处再弹回来，撞上摆锤断电。
// 几个机位都量过：每个撞点上球至少露出八成，不被坡道和转盘挡住
const line = (keys) => { const at = glide(keys); return (t) => { const k = at(t); return still(k.slice(0, 3), k.slice(3, 6), k[6]); }; };
let cams;
const CAMS = () => (cams ??= {
  side: still([20.4, 21, 32], [20.4, 11, 0], 27.6), // 够陡，球钻到音箱背后也看得见
  hall: line([
    [T.WIDE, 20.4, 21, 32, 20.4, 11, 0, 27.6],
    [16288, 20.6, 34, 35, 20.6, 10.4, 0, 32],
    [16392, -34, 68, 78, 15, 9.5, -4, 37],
    [16424, -36, 60, 72, 15, 9.5, -4, 37],
    [16494, -6, 14, 27, 20, 9.8, 0, 40],
    [T.TURN, 5, 8, 17, 28.4, 14.6, 0.4, 36],
  ]),
  corner: line([
    [T.TURN, 46, 3, 25, 25, 12.6, 0, 34],
    [T.LAST, 38, 2, 18, 15.6, 8.8, 0, 35],
  ]),
  player: line([
    [T.LAST, 0.6, -2.4, 11.4, 15, 9.6, 0.2, 42],
    [16766, 4, -1.4, 9.8, 19, 10.6, 1.4, 45],
    [T.TILT, 5.4, 0, 7.5, 18.4, 11.8, 3.3, 48],
  ]),
});
let joins;
export function backView(t, w) {
  const { score } = w.film;
  const { side, hall, corner, player } = CAMS();
  const ball = (n) => tableBall(score, n).p;
  const open = (cam) => ({ ...cam, fov: cam.fov + (w.punch ?? 0) * 0.4, far: 520 });
  // 刀口两侧球在同一处。换过去以后二十来帧里镜头平着挪回自己的取景
  joins ??= (() => {
    const last = (cam, f) => seen(cam(f - 0.01), ball(f - 0.01));
    const one = dock(corner, last(hall, T.TURN), ball, T.TURN, 24);
    return { corner: one, player: dock(player, last(one, T.LAST), ball, T.LAST, 24) };
  })();
  if (t < T.TURN) {
    // 刀口接着点名段最后一镜：球后面偏左，贴着台面。球绕着机头弯跑，镜头升起来往左侧让
    const g = RIG.street;
    // 路边立着两只线圈，镜头升起来贴到球道上方才过得去，不然球要被挡住三帧
    const low = (n) => { const p = ball(n); const k = smooth((n - T.BACK - 1) / 12); return aimAt([p[0] + g.at[0], p[1] - g.at[1] * mix(1, 0.4, k), mix(g.at[2], 3.5, k)], p, g.xy, g.fov); };
    return open(t < 16054 ? ride(t, [T.BACK + 4, 16054], low, () => side, ball, { via: [[16012, 0.3, 0.42], [16034, 0.14, 0.62]] }) : t < T.WIDE ? side : hall(t));
  }
  if (t < T.LAST) return open(joins.corner(t));
  if (t <= T.TILT + 26) return open(joins.player(t));
  // 断电后停一拍，压到两块拨板跟前停住，看球碰上死掉的左拨板、滑到板尖、从中间的缺口漏下去，再跟着它到回收门
  const from = player(T.TILT);
  const q = smooth((t - T.TILT - 26) / 100);
  const r = smooth((t - 16992) / 62);
  const [post, door] = [[-1.7, 0.9, 9.4], [GATE.x - 5.6, GATE.y - 3.6, 6.6]];
  // 球在后墙和回收门上还要弹两下，镜头跟匀开的那条线
  const p = soft(ball, t, 10);
  const held = lerp(seen(from, p), seen(aimAt(post, [7.9, 6.7, 0.3], [0.5, 0.5], 44), p), q);
  return { ...aimAt(lerp(lerp(from.eye, post, q), door, r), p, lerp(held, [0.45, 0.555], r), mix(from.fov, 44, q)), far: 520 };
}
// 这一帧镜头离台面多远，勾线粗细跟着它变
const far = (t) => { const { side, hall } = CAMS(); const e = (t < T.WIDE || t >= T.TURN ? side : hall(t)).eye; return Math.hypot(e[0] - 20, e[1] - 10, e[2]); };
// 台面上每次接触的缝隙，供自查。F17069 是事件表里的首触，其余压在重音上
const gap = (play, m) => (t) => play.gaps(m, t);
export const CONTACTS = (score) => [{ at: T.GATE, name: '回收门', gap: gap(plays(score).back, plays(score).back.met.find((m) => m.at === T.GATE)) }];
