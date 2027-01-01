// 按总平面搭一张真能运作的台面。俯瞰和终段用原大，主歌一放大 ZOOM 倍，零件的位置、尺寸和开口全取自 plan.js，
// 和球路自查用的是同一套数。凡是会碰到球的面，在球心那个高度上正好压在 plan.js 的轮廓上。
import { Net } from './track.js';
import { CLS, FX } from './geom.js';
import { INK, PART, arch, block, bulb, marquee, plastic, rail } from './kit.js';
import { LAYER } from './art.js';
import { BAR, BLOCKS, FIELD, FLIPPERS, INSERTS, NOSE, PARTS, TRACK, WALLS } from './plan.js';
import { DOOR, lampSpot, lanes, opened, part, rise } from './route.js';
import { SEAT } from './plays.js';
import { stroke, thrust } from './rally.js';
import { clamp, smooth } from './timeline.js';

const { cream, tint, blue, deep, black, red, yellow, orange } = INK;
const TAU = Math.PI * 2;
const rad = (d) => ((d ?? 0) * Math.PI) / 180;
const O = [0, 0, 0, 0];
// 机关号。前四个数在着色器里管动作和亮度
// RISE 是两根升降柱升到多高。PUSH 起八格是主动机关朝球顶出去的行程和方向，顺序见 STRUCK。KICK 起是红轨边上的踢板。BAR 是裙板弹条
export const V = { LEFT: 1, RIGHT: 2, WHEEL: 3, POP: 4, CONE: 7, SIDE: 8, STOP: 9, DROP: 10, GATE: 11, ROD: 12, MAIN: 13, GLOW: 14, RUB: 18, SLING: 19, RISE: 20, PUSH: 22, KICK: 30, BAR: 39 };
export const STRUCK = ['A', 'C', 'Q', 'E', 'P', 'wheel', 'stop', 'sling'];
// 挨打前往里绷紧多少，碰上以后朝球顶出去多远。弹弓和裙板弹条绷得更紧、顶得更远
export const SHOVE = (id) => (id === 'sling' ? { pull: 0.45, kick: 0.9 } : id === 'bar' ? { pull: 0.4, kick: 0.9 } : { pull: 0.3, kick: 0.72 });

// 从球路里读出每个机关这一刻的位置和亮度，交给着色器。off 是断电的那一帧，从那以后只剩一点反光
export function gears(play, t, { score, off = Infinity }) {
  const on = t < off ? 1 : 0;
  const v = Array.from({ length: V.BAR + 1 }, () => [0, on ? 1 : 0.05, 0, 0]);
  const { state, met, zoom: z } = play;
  const last = (test) => { let k = 1e4; let hit; for (const m of met) if (m.at <= t && test(m) && t - m.at < k) [k, hit] = [t - m.at, m]; return [k, hit]; };
  const flash = (k, n = 9) => (k < 1 ? 0 : Math.exp(-(k - 1) / n));
  FLIPPERS.forEach((f, i) => (v[V.LEFT + i] = [rad(state.flip(i, t) - f.rest), on ? 1 : 0.05, 0]));
  for (let i = 0; i < 3; i++) {
    const [k] = last((m) => m.id === 'bumper' && m.n === i);
    const deep = 0.3 + 0.24 * z;
    v[V.POP + i] = [k < 1 ? 0 : k < 3 ? deep * (k / 3) : deep * Math.exp(-(k - 3) / 4), on ? 1 : 0.05, flash(k)];
  }
  // 音箱挨撞前先把纸盆吸进去，碰上那一刻顶出来
  {
    let x = on * 0.1 * score.squat(t);
    let g = 0;
    for (const m of met) if (m.id === 'speaker') {
      const k = t - m.at;
      if (k > -26 && k <= 0) x = -0.3 * (z > 1.5 ? 1 : 0.5) * Math.min(1, (k + 26) / 18) * (k > -2 ? -k / 2 : 1);
      if (k > 0 && k < 40) x = (z > 1.5 ? 0.85 : 0.34) * Math.min(1, k / 2) * Math.exp(-k / 7) * Math.cos(Math.max(0, k - 2) * 0.55);
      if (k > 0) g = Math.max(g, flash(k, 12));
    }
    v[V.CONE] = [x, v[V.CONE][1], g];
  }
  // 计分轮挨一下猛转一阵
  {
    let a = 0;
    for (const m of met) if (m.id === 'wheel' && t > m.at) a += 5.2 * (1 - Math.exp(-(t - m.at) / 26));
    v[V.WHEEL] = [-a, v[V.WHEEL][1], flash(last((m) => m.id === 'wheel')[0], 12)];
  }
  const l = Math.hypot(NOSE.tip[0] - NOSE.from[0], NOSE.tip[1] - NOSE.from[1]);
  v[V.SIDE] = [state.side(t) * l * z, v[V.SIDE][1], flash(last((m) => m.what === '侧针')[0])];
  v[V.STOP] = [state.up('stop', t), v[V.STOP][1], flash(last((m) => m.what === '挡针')[0], 12)];
  v[V.MAIN] = [state.up('mainpin', t), v[V.MAIN][1], flash(last((m) => m.what === '主撞针')[0], 12)];
  {
    // 落靶撞倒以后隔一阵自己抬起来，断了电就停在原处
    const k = last((m) => m.id === 'targets')[0] - Math.max(0, t - off);
    v[V.DROP] = [k < 1 ? 0 : k < 5 ? 0.24 * k : k < 170 ? 0.96 : 0.96 * (1 - clamp((k - 170) / 6)), v[V.DROP][1], flash(k)];
  }
  v[V.GATE] = [-rad(state.gate(t)), v[V.GATE][1], flash(last((m) => m.what === '回收门')[0], 14)];
  v[V.ROD] = [(state.plunger?.(t) ?? SEAT - 0.5) * z, v[V.ROD][1], 0];
  v[V.GLOW] = [0, on ? 0.85 : 0.05, flash(last((m) => m.what === '坡道裙板')[0])];
  v[V.RUB] = [0, on ? 0.8 : 0.05, flash(last((m) => m.what === '拨板导轨')[0])];
  v[V.SLING] = [0, on ? 0.8 : 0.05, flash(last((m) => m.what === '右侧弹弓')[0])];
  // 撞环、胶带、针身挨打之后朝球顶出去再缩回来，看得见是它在使劲
  STRUCK.forEach((id, i) => {
    const mine = new Map((play.struck ?? []).filter(([n]) => n.on === id));
    if (!mine.size) return;
    const { p, glow } = thrust((n) => mine.get(n), [...mine.keys()], t, SHOVE(id));
    v[V.PUSH + i] = [Math.hypot(...p), on ? 1 : 0.05, glow, Math.atan2(p[1], p[0])];
  });
  {
    const mine = (play.struck ?? []).filter(([n]) => n.by === 'bar');
    if (mine.length) { const q = stroke(mine[0][1], mine.map(([n]) => n), t, SHOVE('bar')); v[V.BAR] = [q.x, on ? 1 : 0.05, q.glow, Math.PI / 2]; }
  }
  for (let i = 0; i < 2; i++) v[V.RISE + i] = [state.up('rise', t, i), on ? 1 : 0.05, v[V.PUSH + 3 + i][2]];
  const [, k] = score.beat(score.snap, t);
  v[15] = [0.3 - 0.95 * (on ? (k < 3 ? k / 3 : Math.exp(-(k - 3) / 6)) : 0), 1, 0];
  return v;
}

// 台面上的灯。撞响的机关自己亮，坡道通了箭头才亮，球靠近缺口红灯就急。别的灯跟着脆击换班，由每场戏自己定
export function lamplight(play, t, l, { ball, snaps, sSnap }) {
  const ago = (test) => { let k = 1e4; for (const m of play.met) if (m.at < t && test(m)) k = Math.min(k, t - m.at); return k; };
  const base = (snaps + (l.group ?? 0)) % 2 ? 0.5 + 0.45 * Math.exp(-sSnap / 9) : 0.26;
  if (l.kind === 'rail') {
    // 球身后八个球径亮着，前面一串灯领路
    const d = l.s - ball.s;
    return d > -8 && d < 0 ? 1 + d / 12 : d >= 0 && d < 14 ? 0.9 - d / 18 : 0.32;
  }
  if (l.kind === 'pop') return Math.max(base * 0.7, 1.2 * Math.exp(-ago((m) => m.id === 'bumper' && m.n === l.i) / 16));
  if (l.kind === 'target') return Math.max(base, 1.2 * Math.exp(-ago((m) => m.id === 'targets') / 30));
  if (l.kind === 'count') return play.met.filter((m) => m.id === 'wheel' && m.at < t).length > l.i ? 1.1 : 0.12;
  if (l.kind === 'path') {
    // 坡道口的箭头一格追一格往里跑
    const step = (((l.i - Math.floor(t / 5)) % 4) + 4) % 4;
    return play.open && !play.open(t) ? 0.1 : [1.1, 0.7, 0.42, 0.26][step];
  }
  // 台面上的平灯一颗追一颗，每记脆击换一轮
  if (l.kind === 'floor') return (l.i - snaps * 2 - Math.floor(Math.min(sSnap, 24) / 6) - l.group) % 3 ? 0.2 : 1;
  if (l.kind === 'drain') {
    const [x, y] = play.route.spot(t);
    const near = 1 - smooth((Math.hypot(x - 9.2, y - 7.05) - 1.2) / 4);
    return 0.16 + near * (Math.floor(t / 6) % 2 ? 1 : 0.35);
  }
  return undefined;
}

// 球走过的路留下的印子。按实际球路倒着量回去，长 len，单位是真球径。rim 是衬在底下的墨边，远景里靠它从奶油色台面上跳出来
export function trail(b, play, t, len, wide = 0.46, { inks: [near, far] = [cream, yellow], cls = CLS.BURST, last = 420, rim = 0 } = {}) {
  const z = play.zoom;
  const at = (k) => { const [x, y, h] = play.route.spot(k); return [x * z, y * z, h + 0.035]; };
  const pts = [at(t)];
  let [sum, k] = [0, t];
  const stop = Math.max(play.from - 30, t - last);
  while (sum < len && k > stop) {
    k -= 0.25;
    const p = at(k);
    const d = Math.hypot(p[0] - pts.at(-1)[0], p[1] - pts.at(-1)[1]);
    if (d < 0.3 && sum + d < len) continue;
    sum += d;
    pts.push(p);
  }
  b.free();
  const n = pts.length - 1;
  for (const edge of rim ? [rim, 0] : [0]) {
    b.set({ id: edge ? 3 : 2, cls: edge ? CLS.SET : cls, s: !edge && cls === CLS.BURST ? 0.9 : 0, n: 0, fx: O, hub: O });
    for (let i = 0; i < n; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const side = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
      const w = (j) => (0.06 + wide * Math.sqrt(1 - j / n)) * (j ? 1 : 0.9) + edge;
      const P = (o, j, d) => [o[0] + side[0] * d * w(j), o[1] + side[1] * d * w(j), o[2] - (edge ? 0.02 : 0)];
      b.set({ ink: edge ? black : i / n < 0.3 ? near : far });
      b.quad(P(q, i + 1, 1), P(q, i + 1, -1), P(p, i, -1), P(p, i, 1));
    }
  }
}

// 发射槽的路程从 0 起，外轨从 1000 起，坡道从 2000 起
export const RAILS = ['slot', 'orbit', 'ramp'];
export class Rails extends Net {
  constructor(zoom) {
    super(lanes(zoom));
    this.zoom = zoom;
  }
  ball(play, t) { return this.ride(play.route, t); }
}

export function playfield(set, { zoom = 1, C, city = false, lamps = 1 }) {
  const rails = set.track;
  const z = zoom;
  // 局部坐标的单位都是真球径。p 是总平面上的位置，turn 是朝向
  const at = (x, y, turn = 0, side = 1, k = 1, tall = 1) => {
    const b = set.at(x * z, side);
    b.place([x * z, y * z, 0], [Math.cos(turn), Math.sin(turn), 0], [-Math.sin(turn), Math.cos(turn), 0], [0, 0, tall], k);
    b.at = { s: x * z, side };
    return b;
  };
  const ink = (b, colour, o = {}) => b.set({ ink: colour, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O, ...o });
  const mech = (b, colour, n, o = {}) => b.set({ ink: colour, id: set.id(), cls: CLS.MECH, s: 1, n, fx: O, hub: O, ...o });
  const drop = (n, k = 1) => ({ fx: [FX.SINK, n, k, 0], hub: O });
  // 朝球顶出去的那一截。up 给出它平时升到多高的那一格
  const shove = (id, up = 0) => ({ fx: [FX.PUSH, V.PUSH + STRUCK.indexOf(id), up, 0], hub: O });

  // 彩绘台面
  {
    const b = set.at(0, 0).free();
    const n = [0, 0, 1];
    b.set({ ink: cream, id: 1, cls: CLS.SKIN, s: 0, n: LAYER.field, fx: O, hub: O });
    const q = [[0, 0], [FIELD.w, 0], [FIELD.w, FIELD.h], [0, FIELD.h]];
    const P = q.map(([x, y]) => [x * z, y * z, -0.03]);
    const U = q.map(([x, y]) => [x / FIELD.w, y / FIELD.h]);
    b.tri(P[0], P[1], P[2], n, n, n, U[0], U[1], U[2]);
    b.tri(P[0], P[2], P[3], n, n, n, U[0], U[2], U[3]);
  }

  // 三条红轨。开口处不画红边，坡道两侧一直砌到台面
  const half = TRACK.half * z;
  const E = 0.17;
  RAILS.forEach((name, i) => {
    const lane = rails.lanes[name];
    const open = (s, side) => { const p = lane.map(s - i * 1000, side * (half + E / 2), 0); return opened(name, side, p[0] / z, p[1] / z); };
    rail(set, { from: i * 1000, to: i * 1000 + lane.length, half, guard: 0.3, gap: name === 'slot' ? 0 : 1.96 * z, lampR: Math.max(0.09, 0.062 * z), open });
    if (name !== 'ramp') return;
    // 坡道低处砌实，高处是木架，从底下看得见另一边
    const tall = 0.5 * z;
    const deck = (s) => rise(s / z) * z;
    for (let s = 0; s < lane.length; s += 0.5) {
      const e = Math.min(s + 0.5, lane.length);
      const [h0, h1] = [deck(s), deck(e)];
      if (Math.max(h0, h1) < 0.03) continue;
      const b = set.at(lane.at(s).p[0], 1).free();
      for (const side of [1, -1]) {
        if (open(2000 + s, side)) continue;
        const P = (v, h) => { const p = lane.map(v, side * (half + E), 0); return [p[0], p[1], h]; };
        const low = Math.max(h0, h1) < tall;
        const foot = low ? [0, 0] : [h0 - 0.42, h1 - 0.42];
        ink(b, low && Math.floor(s / (1.1 * z)) % 2 ? C.b : C.a2 ?? C.a, { id: 5 });
        const q = [P(s, foot[0]), P(e, foot[1]), P(e, h1 - 0.05), P(s, h0 - 0.05)];
        if (side > 0) b.quad(q[1], q[0], q[3], q[2]);
        else b.quad(...q);
      }
    }
    const bay = 1.05 * z;
    for (let s = 0; s < lane.length - bay; s += bay) {
      if (deck(s) < tall || open(2000 + s, 1) || open(2000 + s, -1)) continue;
      const b = set.at(lane.at(s).p[0], 1).free();
      const P = (v, side, h) => { const p = lane.map(v, side * half, 0); return [p[0], p[1], h]; };
      const r = 0.07 * z;
      for (const side of [1, -1]) {
        ink(b, C.c).tube([P(s, side, 0), P(s, side, deck(s) - 0.1)], r, 6);
        ink(b, C.b).lathe([[r * 2.2, 0], [r * 2.2, 0.12], [r, 0.2]], 10, (x, y, h) => { const p = P(s, side, 0); return [p[0] + x, p[1] + y, h]; });
        if (deck(s + bay) >= tall) ink(b, C.a).tube([P(s, side, 0.15), P(s + bay, side, deck(s + bay) - 0.35)], r * 0.6, 5);
      }
      ink(b, C.a).tube([P(s, 1, 0.15), P(s, -1, deck(s) - 0.35)], r * 0.6, 5);
    }
  });

  // 坡道朝里的裙板，外面箍一道胶圈。球撞的是胶圈
  const band = (line, w, { h = 0.8, body = C.b, top = C.c, rubber = red, n = V.RUB, act = {} }) => {
    const pts = line.map((p) => [p[0] * z, p[1] * z]);
    const outline = (r) => {
      const out = [];
      const side = (list) => list.forEach((p, i) => {
        const [a, c] = [list[Math.max(0, i - 1)], list[Math.min(list.length - 1, i + 1)]];
        const t = Math.atan2(c[1] - a[1], c[0] - a[0]);
        if (i === 0) for (let k = 0; k <= 6; k++) { const q = t + Math.PI + (k / 6) * (Math.PI / 2); out.push([p[0] + Math.cos(q) * r, p[1] + Math.sin(q) * r]); }
        else if (i === list.length - 1) for (let k = 0; k <= 6; k++) { const q = t - Math.PI / 2 + (k / 6) * (Math.PI / 2); out.push([p[0] + Math.cos(q) * r, p[1] + Math.sin(q) * r]); }
        else {
          const [u, v] = [Math.atan2(p[1] - a[1], p[0] - a[0]), Math.atan2(c[1] - p[1], c[0] - p[0])];
          const m = (u + v) / 2 - Math.PI / 2;
          const l = r / Math.max(0.4, Math.cos((v - u) / 2));
          out.push([p[0] + Math.cos(m) * l, p[1] + Math.sin(m) * l]);
        }
      });
      side(pts);
      side(pts.slice().reverse());
      return out;
    };
    const x = (pts[0][0] + pts.at(-1)[0]) / 2;
    const b = set.at(x, 1).free();
    ink(b, body).prism(outline(w * z * 0.8), 0, h, { top: { ink: top } });
    if (rubber) mech(b, rubber, n, act).prism(outline(w * z), 0.36, 0.64, { side: { ink: rubber } });
    for (const p of [pts[0], pts.at(-1)]) ink(b, top).lathe([[w * z * 0.72, h], [w * z * 0.72, h + 0.16], [0, h + 0.26]], 12, (u, v, q) => [p[0] + u, p[1] + v, q]);
  };
  for (const w of WALLS) {
    if (w.id === 'skirt') { band(w.line, w.w, { h: 0.7, body: C.b, top: C.b, n: V.GLOW }); continue; }
    const guide = ['kick', 'link', 'inlane', 'upper', 'lower', 'back'].includes(w.id);
    band(w.line, w.w, { h: guide ? 0.72 : 0.95, body: C.b, top: guide ? C.c : C.d, rubber: guide && !['kick', 'inlane'].includes(w.id) ? null : red, ...(w.id === 'sling' && { n: V.SLING, act: shove('sling') }) });
  }
  // 裙板弹条：平时和裙板的胶圈齐平，挨到球就整条弹出来。后半截藏在坡道底下
  {
    const w = WALLS.find((q) => q.id === 'skirt');
    const b = at(BAR.x, w.line[0][1] + w.w);
    const move = { fx: [FX.PUSH, V.BAR, 0, 0], hub: O };
    const l = BAR.half * z;
    mech(b, red, V.BAR, move).box(-l, -1.1, 0.3, l, 0, 0.7, { side: { ink: red } });
    mech(b, yellow, V.BAR, move).box(-l, -1.2, 0.7, l, -0.06, 0.82, { side: { ink: yellow } });
    for (const x of [-0.5, 0, 0.5]) ink(b, C.b, move).box((x - 0.09) * l * 2 * 0.7, -1.1, 0.82, (x + 0.09) * l * 2 * 0.7, -0.14, 0.85, { side: { ink: C.b } });
  }
  // 右侧弹弓上面盖一块三角塑料片
  {
    const [p, q] = WALLS.find((w) => w.id === 'sling').line;
    const b = at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.42, rad(12));
    ink(b, C.d).prism([[-1.35, 0.3], [1.35, 0.3], [0.9, -0.28], [-0.8, -0.28]].map(([x, y]) => [x * z, y * z]).reverse(), 1.1, 1.22, { side: { ink: C.c } });
    for (const x of [-0.9, 0.9]) ink(b, C.c).lathe([[0.1 * z, 0], [0.1 * z, 1.1]], 10, (u, v, h) => [x * z + u, v, h]);
  }

  // 胶圈桩：红胶圈露在帽子外面，外沿就是总平面上的圆，撞上时上面那圈金属环往下一砸
  part('bumper') && PARTS.filter((p) => p.id === 'bumper').forEach((p, i) => {
    const r = p.r * z;
    const h = 1.02 + 0.3 * r;
    const [a, c] = [[C.a, C.c], [city ? C.d : C.a, C.c], [C.a, C.c]][i];
    const b = at(p.x, p.y);
    ink(b, C.c).lathe([[r * 0.94, 0], [r * 0.94, 0.12], [r * 0.8, 0.16]], 40);
    ink(b, C.b).lathe([[r * 0.7, 0.12], [r * 0.7, h]], 32);
    mech(b, red, V.POP + i, shove(['A', 'C', 'Q'][i])).lathe([[r * 0.7, 0.24], [r * 0.95, 0.32], [r, 0.42], [r, 0.58], [r * 0.95, 0.68], [r * 0.7, 0.76]], 44);
    mech(b, C.c, V.POP + i, drop(V.POP + i, -1)).lathe([[r * 0.7, h - 0.1], [r * 0.96, h - 0.02], [r * 0.96, h + 0.1], [r * 0.7, h + 0.16]], 40);
    const cap = h + 0.2;
    ink(b, C.b).lathe([[r * 0.72, cap], [r * 0.86, cap + 0.06], [r * 0.86, cap + 0.16], [r * 0.8, cap + 0.2]], 40);
    const n = 12;
    const ids = [set.id(), set.id()];
    for (let k = 0; k < n; k++) {
      b.set({ ink: k % 2 ? a : c, id: ids[k % 2], cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
      for (let m = 0; m < 3; m++) {
        const [u, v] = [((k + m / 3) / n) * TAU, ((k + (m + 1) / 3) / n) * TAU];
        const [R0, R1, z0, z1] = [r * 0.8, r * 0.3, cap + 0.2, cap + 0.2 + r * 0.16];
        b.quad([Math.cos(u) * R0, Math.sin(u) * R0, z0], [Math.cos(v) * R0, Math.sin(v) * R0, z0], [Math.cos(v) * R1, Math.sin(v) * R1, z1], [Math.cos(u) * R1, Math.sin(u) * R1, z1]);
      }
    }
    bulb(set, b, [0, 0, cap + 0.18 + r * 0.15], r * 0.27, { group: i % 2, kind: 'pop', i });
    if (z > 1.5) for (let k = 0; k < 10; k++) bulb(set, b, [Math.cos((k / 10) * TAU) * r * 0.73, Math.sin((k / 10) * TAU) * r * 0.73, cap + 0.22], 0.12, { group: k % 2, bare: true, kind: 'pop', i });
  });

  // 拨板。轮廓和总平面一致：转轴处半径 R，尖端半径 r
  FLIPPERS.forEach((f, i) => {
    const k = (f.long / 5) * z;
    const b = at(f.pivot[0], f.pivot[1], rad(f.rest), 1, k, Math.min(1, 0.58 / k)); // 放大的台面上板子也只比球心高一点，贴着看得见球
    PART.bat(set, b, FLIP, false, { v: i ? V.RIGHT : V.LEFT, own: true });
  });

  // 音箱。正面朝机头，底下一条胶边挡球，纸盆攒足了劲往外顶
  {
    const p = part('speaker');
    const b = at(p.x, p.y, rad(p.turn));
    const [w, d] = [p.w * z, p.h * z];
    const h = 1.5 + 0.95 * z;
    ink(b, C.b).box(-w / 2, -d / 2 + 0.05, 0, w / 2, d / 2, h, { top: { ink: C.b2 ?? C.b } });
    ink(b, C.c);
    for (const [x0, z0, x1, z1] of [[-w / 2, h - 0.12 * z, w / 2, h], [-w / 2, 0.8, -w / 2 + 0.1 * z, h], [w / 2 - 0.1 * z, 0.8, w / 2, h]]) b.box(x0, -d / 2, z0, x1, -d / 2 + 0.06, z1);
    mech(b, red, V.CONE).box(-w / 2, -d / 2, 0.3, w / 2, -d / 2 + 0.06, 0.7, { side: { ink: red } });
    const horn = (x, h0, r) => {
      const out = (px, py, pz) => [x + px, -d / 2 + 0.02 - pz, h0 + py];
      const move = (m) => ({ fx: [FX.SLIDE, V.CONE, m, 0], hub: [0, 0, 0, -Math.PI / 2] });
      ink(b, C.c).lathe([[r, 0], [r, 0.1], [r * 0.9, 0.12]], 32, out);
      ink(b, C.d, move(0.5)).lathe([[r * 0.9, 0.08], [r * 0.8, 0.15], [r * 0.72, 0.07]], 32, out);
      ink(b, z > 1.5 ? yellow : C.b, move(1)).lathe([[r * 0.72, 0.07], [r * 0.46, 0.01]], 32, out);
      ink(b, C.c, move(1)).lathe([[r * 0.46, 0.02], [r * 0.4, 0.02]], 32, out);
      ink(b, z > 1.5 ? red : C.b, move(1)).lathe([[r * 0.4, 0.01], [r * 0.28, -0.03]], 32, out);
      mech(b, C.a, V.CONE, move(1)).lathe([[r * 0.28, -0.02], [r * 0.18, 0.1], [0, 0.14]], 24, out);
    };
    const m = (h + 0.72) / 2;
    const R = (h - 0.9) / 2 - 0.08;
    for (const x of [-w / 4, w / 4]) horn(x, m, Math.min(R, w / 4 - 0.12));
    // 俯视也认得出来：顶上再画一圈纸盆
    for (const x of [-w / 4, w / 4]) for (const [r, colour] of [[0.62, C.c], [0.52, C.d], [0.36, C.b], [0.14, C.a]]) ink(b, colour).lathe([[r * z, h + 0.02 + (0.62 - r) * 0.1], [0, h + 0.03 + (0.62 - r) * 0.1]], 28, (px, py, pz) => [x + px, py + d * 0.04, pz]);
  }

  // 落靶。球撞到的那一块往下沉
  {
    const p = part('targets');
    const b = at(p.x, p.y, rad(p.turn));
    const [w, d, n] = [p.w * z, p.h * z, 5];
    const h = 0.9 + 0.5 * z;
    ink(b, C.b).box(-w / 2, -d / 2 + 0.16, 0, w / 2, d / 2, 0.3, { top: { ink: C.c } });
    ink(b, C.b).box(-w / 2, d / 2 - 0.12 * z, 0, w / 2, d / 2, h * 0.8, { top: { ink: C.d } });
    for (let i = 0; i < n; i++) {
      const [x, half2] = [(-0.5 + (i + 0.5) / n) * w, (w / n) * 0.46];
      const colour = [C.d, C.c, C.a, C.c, C.d][i];
      const act = i === n - 1 ? { ...drop(V.DROP, -h), cls: CLS.MECH, s: 1, n: V.DROP } : {};
      ink(b, colour, act).box(x - half2, -d / 2, 0.05, x + half2, -d / 2 + 0.16, h, { side: { ink: colour } });
      const disc = (r, col, y) => ink(b, col, act).lathe([[r, 0], [r, 0.02], [0, 0.02]], 22, (px, py, pz) => [x + px, -d / 2 - y - pz, h * 0.62 + py]);
      disc(half2 * 0.72, i % 2 ? C.b : C.c, 0);
      disc(half2 * 0.48, i % 2 ? C.d : C.b, 0.02);
      disc(half2 * 0.2, red, 0.04);
      bulb(set, b, [x, d / 2 - 0.06 * z, h * 0.8], 0.09 * z, { group: i % 2, bare: true, kind: 'target', i });
    }
  }

  // 计分轮
  {
    const p = part('wheel');
    const b = at(p.x, p.y);
    const r = p.r * z;
    const h = 0.9 + 0.42 * z;
    ink(b, C.b).lathe([[r * 0.93, 0], [r * 0.93, h]], 56);
    mech(b, red, V.WHEEL, shove('wheel')).lathe([[r * 0.86, 0.3], [r, 0.4], [r, 0.6], [r * 0.86, 0.7]], 60);
    const spin = { fx: [FX.SWING, V.WHEEL, 1, 0], hub: [0, 0, 0, 99] };
    const n = 12;
    const ids = [set.id(), set.id()];
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const [u, v] = [((i + j / 4) / n) * TAU, ((i + (j + 1) / 4) / n) * TAU];
      b.set({ ink: i % 2 ? (city ? red : C.a) : C.c, id: ids[i % 2], cls: CLS.SET, s: 0, n: 0, ...spin });
      b.tri([Math.cos(u) * r * 0.97, Math.sin(u) * r * 0.97, h], [Math.cos(v) * r * 0.97, Math.sin(v) * r * 0.97, h], [0, 0, h + 0.1 * r]);
      b.set({ ink: i % 2 ? C.b : city ? yellow : C.c, id: ids[i % 2] });
      b.quad([Math.cos(u) * r * 0.97, Math.sin(u) * r * 0.97, h - 0.16], [Math.cos(v) * r * 0.97, Math.sin(v) * r * 0.97, h - 0.16], [Math.cos(v) * r * 0.97, Math.sin(v) * r * 0.97, h], [Math.cos(u) * r * 0.97, Math.sin(u) * r * 0.97, h]);
    }
    // 轮面上的指针和四颗记数灯，撞响一次点亮一颗
    ink(b, C.b, spin).box(-0.06 * z, 0, h + 0.1 * r, 0.06 * z, r * 0.86, h + 0.1 * r + 0.1, { side: { ink: C.b } });
    ink(b, C.d).lathe([[r * 0.24, h + 0.06 * r], [r * 0.24, h + 0.16 * r], [0, h + 0.2 * r]], 24);
    for (let i = 0; i < 4; i++) bulb(set, at(p.x - 1.35 + i * 0.9, p.y + 2.5), [0, 0, 0], 0.22 * z, { kind: 'count', i });
  }

  // 侧针：针座装在机台左壁上，圆头伸进外轨
  {
    const [fx, fy] = NOSE.from;
    const [dx, dy] = [NOSE.tip[0] - fx, NOSE.tip[1] - fy];
    const l = Math.hypot(dx, dy);
    const b = at(fx, fy, Math.atan2(dy, dx));
    const r = NOSE.r * z;
    const move = { fx: [FX.SLIDE, V.SIDE, 1, 0], hub: O };
    mech(b, red, V.SIDE, move).lathe([[0, 0.14], [r * 0.9, 0.16], [r, 0.3], [r, 0.7], [r * 0.9, 0.84], [0, 0.9]], 24);
    ink(b, C.c, move).box(-l * z - 0.6, -r * 0.55, 0.3, -r * 0.3, r * 0.55, 0.72, { side: { ink: C.c } });
    ink(b, C.d).box(-l * z * 0.9, -r * 1.7, 0.95, -0.1 * z, r * 1.7, 1.25, { side: { ink: C.b } });
  }
  // 主撞针和挡针，不用的时候和台面齐平
  for (const [id, n, tall] of [['mainpin', V.MAIN, 1.85], ['stop', V.STOP, 1.35]]) {
    const p = part(id);
    const b = at(p.x, p.y);
    const r = p.r * z;
    // 收下去时台面上只剩一圈座子和针顶，球从上面滚过去
    ink(b, C.b).lathe([[r * 1.35, 0.005], [r * 1.35, 0.03], [r * 1.04, 0.04]], 32);
    ink(b, yellow).lathe([[r * 1.04, 0.01], [r * 0.8, 0.01]], 32);
    ink(b, red).lathe([[r * 0.8, 0.012], [0, 0.012]], 32);
    const up = id === 'stop' ? shove('stop', V.STOP) : drop(n);
    mech(b, cream, n, up).lathe([[r, -tall - 0.4], [r, -0.42]], 32);
    mech(b, id === 'stop' ? black : yellow, n, up).lathe([[r * 1.005, -0.78], [r * 1.005, -0.6]], 32);
    mech(b, red, n, up).lathe([[r, -0.42], [r, -0.12], [r * 0.86, -0.02], [0, 0]], 32);
  }
  // 两根升降柱：平时只露一圈座子和柱顶，升起来是主动的弹射柱，红钢圈朝球顶出去
  PARTS.filter((p) => p.id === 'rise').forEach((p, i) => {
    const b = at(p.x, p.y);
    const r = p.r * z;
    const tall = 1.5;
    ink(b, C.b).lathe([[r * 1.3, 0.005], [r * 1.3, 0.03], [r * 1.04, 0.04]], 36);
    ink(b, C.c).lathe([[r * 1.04, 0.01], [0, 0.01]], 36);
    const n = V.RISE + i;
    const [up, out] = [drop(n), shove(['E', 'P'][i], n)];
    mech(b, C.b, n, up).lathe([[r * 0.7, -tall - 0.5], [r * 0.7, -0.1]], 32);
    for (const [z0, z1] of [[-0.36, -0.24], [-0.62, -0.5]]) mech(b, C.c, n, up).lathe([[r * 0.71, z0], [r * 0.71, z1]], 32);
    mech(b, C.b, n, up).lathe([[r * 0.92, -0.16], [r * 0.92, 0.02], [r * 0.84, 0.1]], 36);
    // 顶上一颗星，跟胶圈桩的伞盖分得开
    mech(b, red, n, up).lathe([[r * 0.84, 0.1], [0, 0.12]], 36);
    const star = Array.from({ length: 10 }, (_, k) => { const [a, q] = [(k / 10) * TAU + 0.3, r * (k % 2 ? 0.3 : 0.74)]; return [Math.cos(a) * q, Math.sin(a) * q]; });
    mech(b, yellow, n, up).prism(star, 0.12, 0.18, { side: { ink: C.b } });
    mech(b, red, n, out).lathe([[r * 0.7, -tall + 0.24], [r * 0.95, -tall + 0.32], [r, -tall + 0.42], [r, -tall + 0.58], [r * 0.95, -tall + 0.68], [r * 0.7, -tall + 0.76]], 40);
  });
  // 推杆和弹簧座
  {
    const b = at(0, 1.5);
    const move = { fx: [FX.SLIDE, V.ROD, 1, 0], hub: O };
    mech(b, red, V.ROD, move).lathe([[0, 0], [0.3, 0], [0.34, -0.12], [0.34, -0.3], [0.16, -0.32], [0.16, -2.2]].map(([r, h]) => [r, h]), 16, (x, y, h) => [h, x, 0.5 + y]);
    ink(b, C.b).box(-0.5, -0.55, 0, 0.35, 0.55, 1.05, { top: { ink: C.d } });
  }
  // 回收门：一根横杆上挂着 U 形钢丝，底下一横包着黄胶，球顶的就是它。钢丝细，球从底下过的时候一直看得见
  {
    const p = part('gate');
    const b = at(p.x, p.y);
    const w = (p.w * z) / 2;
    ink(b, C.c).lathe([[0.13, 0], [0.13, DOOR.top + 0.1], [0.2, DOOR.top + 0.12], [0, DOOR.top + 0.28]], 14, (u, v, h) => [w + 0.12 + u, v, h]);
    ink(b, C.c).lathe([[0.07, 0], [0.07, DOOR.top + 0.1]], 10, (u, v, h) => [-w - 0.12 + u, v, h]).tube([[-w - 0.12, 0, DOOR.top + 0.06], [w + 0.12, 0, DOOR.top + 0.06]], 0.06, 8);
    const swing = { fx: [FX.SWING, V.GATE, 1, 0], hub: [0, 0, DOOR.top, 0] };
    const low = DOOR.top - DOOR.long;
    for (const x of [-w + 0.06, w - 0.06]) mech(b, red, V.GATE, swing).tube([[x, 0, DOOR.top + 0.05], [x, 0, low]], 0.05, 8);
    mech(b, yellow, V.GATE, swing).tube([[-w, 0, low], [w, 0, low]], DOOR.half, 10);
  }
  // 灯排：八列三行
  {
    const p = part('lamps');
    const b = at(p.x, p.y);
    ink(b, C.b).box((-p.w / 2) * z, (-p.h / 2) * z, 0, (p.w / 2) * z, (p.h / 2) * z, 0.08, { top: { ink: C.b } });
    for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) { const [x, y] = lampSpot(p, i, j); bulb(set, at(x, y), [0, 0, 0.06], 0.2 * z, { kind: 'bank', i, group: j }); }
  }
  // 坡道口前的导光箭头，三道，通了才亮。缺口里一盏红灯，重来一次的字灯在两块拨板中间
  const insert = (x, y, turn, shape, o) => {
    const b = at(x, y, rad(turn), 0);
    const n = set.lamps.length;
    set.lamps.push({ p: b.world([0, 0, 0.1]), r: 0.12, high: 0.1, i: n, s: x * z, right: false, group: 0, ...o });
    ink(b, C.b, { fx: O }).prism(shape.map(([u, v]) => [u * z * 1.16, v * z * 1.16]), -0.02, 0.008, { side: false });
    b.set({ ink: o.red ? [0.2, 1, 0, 0] : [0.5, 0, 0, 0.2], id: set.id(), cls: CLS.LAMP, s: 1, n, fx: O, hub: O }).prism(shape.map(([u, v]) => [u * z, v * z]), 0, 0.02, { side: false });
  };
  const arrow = [[0.42, 0], [-0.12, 0.46], [-0.12, 0.2], [-0.42, 0.2], [-0.42, -0.2], [-0.12, -0.2], [-0.12, -0.46]];
  for (let i = 0; i < 2; i++) insert(12.3 + i * 1.05, 8, 0, arrow, { kind: 'path', i });
  insert(15.75, 8, 0, arrow.map(([u, v]) => [u * 0.6, v * 0.6]), { kind: 'path', i: 2 });
  for (let i = 0; i < 2; i++) insert(8 - i * 1.15, 7.05, 180, arrow.map(([u, v]) => [u * 1.15, v * 1.15]), { kind: 'drain', i, red: true });
  for (let i = 0; i < 4; i++) insert(24.6 + i * 0.95, 9.75 + (i % 2) * 0.12, 0, arrow.map(([u, v]) => [u * 0.7, v * 0.7]), { kind: 'path', i: 4 + i });
  // 其余几串平灯，按顺序追着亮。做成菱形，顺着这一串的走向，免得和球看混
  const gem = [[1.25, 0], [0, 0.8], [-1.25, 0], [0, -0.8]];
  INSERTS.forEach((q, group) => q.at.forEach(([x, y], i) => {
    const [[x0, y0], [x1, y1]] = [q.at[Math.max(0, i - 1)], q.at[Math.min(q.at.length - 1, i + 1)]];
    insert(x, y, q.turn ?? (Math.atan2(y1 - y0, x1 - x0) * 360) / TAU, (q.turn ? arrow : gem).map(([u, v]) => [u * q.r * (q.turn ? 1.9 : 1.15), v * q.r * (q.turn ? 1.9 : 1.15)]), { kind: 'floor', i, group, n: q.at.length });
  }));

  // 台面上其余的零件，不挡球路
  const m = (k) => k * z;
  const face = city;
  for (const p of PARTS) {
    if (p.id === 'coil') PART.coil(set, at(p.x, p.y, 0, 1, m(0.38), face ? 0.66 : z > 1.5 ? 0.46 : 0.72), C, face);
    if (p.id === 'spinner') PART.spinner(set, at(p.x, p.y - 0.4, 0, 1, m(face ? 0.36 : 0.42), face ? 0.34 : 0.62), C, face);
    if (p.id === 'bat') PART.bat(set, at(p.x + 1.6, p.y + 1.1, rad(p.turn), 1, m(0.72), 0.7), ROAD, false, { v: 15 });
    // 机头弯里侧那三根压矮，不挡弯道上的球。放大时底座也跟着变长，弯外侧那一列往外退，让开红轨
    if (p.id === 'pins') for (let i = 0; i < p.n; i++) PART.pins(set, at(p.x + (z > 1.5 && p.n > 4 ? 0.85 : 0), p.y + (i - (p.n - 1) / 2) * 1.05, Math.PI / 2, 1, m(0.42), (face ? 1 : 0.8) * (z < 1.5 && p.n < 4 ? 0.45 : 1)), C, face, { kind: i, v: 0 });
    if (p.id === 'bulbs') for (let i = 0; i < 5; i++) PART.lamp(set, at(p.x - 2.4 + i * 1.2, p.y, 0, 1, m(z > 1.5 ? 0.36 : 0.42), face ? 1 : z > 1.5 ? 0.46 : 0.7), C, false, { group: i % 2 }); // 放大时灯柱压矮，不挡后面的外轨
    if (p.id === 'signs') for (let i = 0; i < 4; i++) marquee(at(p.x - 2.85 + i * 1.9, p.y - 0.1), set, set.pick(16), { z: 0.3 * z, h: 0.86 * z, d: 0.12 * z, s: i, lamps: 0.62 });
  }
  if (city) for (const q of BLOCKS) {
    const n = Math.max(1, Math.round(q.w / 1.25));
    for (let i = 0; i < n; i++) {
      const w = q.w / n - 0.1;
      const h = 0.8 + set.rand() * 1.1;
      block(at(q.x - q.w / 2 + (i + 0.5) * (q.w / n), q.y - q.h / 2), set, { w, d: q.h, h, layer: LAYER.wall + [0, 5, 3, 1][Math.floor(set.rand() * 4)], tile: 1.6, roof: [red, yellow, blue][Math.floor(set.rand() * 3)], trim: cream, s: i });
    }
  } else for (const q of BLOCKS) plastic(set, at(q.x, q.y, (set.rand() - 0.5) * 0.3), C, set.pick(16), { h: Math.min(q.w / 1.9, 1.2) * z, z: 0.9 + set.rand() * 0.6 });
  const over = part('arch');
  arch(set, 2000 + rails.lanes.ramp.near(over.x * z, over.y * z), { ...C, c: cream }, { k: 0.235 * z, r: 0.09 * z, fx: { fx: O, hub: O } });
}
// 拨板用黄面红胶圈，在米白的台面上一眼就能找到
const FLIP = { a: orange, b: blue, c: yellow, d: red };
const ROAD = { a: yellow, b: blue, c: cream, d: red };
