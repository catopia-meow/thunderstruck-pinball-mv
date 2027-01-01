// 第二次副歌。一整面墙的菱形，看着是一座立方体叠出来的城：浅的一组是楼顶，另两组是墙。
// 低鼓一到，浅色换到另一组菱形上，上下就换了一个方向，球跟着往新的“下面”掉。画本身一动没动，骗人的是眼睛。
import { CLS, FX, rng } from '../geom.js';
import { LAYER } from '../art.js';
import { INK } from '../kit.js';
import { Rally, stroke } from '../rally.js';
import { lens, pitched, room, strikes, suite } from './room.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, red, rust, yellow, orange } = INK;
const O = [0, 0, 0, 0];
const C30 = Math.cos(Math.PI / 6);
const EDGE = 3; // 方块的一条棱在画面上多长
const FAR = 3; // 画在球后面多远的一块板上，菱形翻身的时候碰不到球
const VIEW = { at: [1.3, -0.9], tall: 13.6, fov: 12 }; // 主机位看着哪里，画面有多高
const DIST = VIEW.tall / 2 / Math.tan((VIEW.fov * Math.PI) / 360);
// 画板比球远一点，放大一点点才和球对得上
const onto = ([x, z], q) => [VIEW.at[0] + (x - VIEW.at[0]) * (1 + FAR / DIST), FAR - q, VIEW.at[1] + (z - VIEW.at[1]) * (1 + FAR / DIST)];
const REST = 0.41; // 球搁在面上，球心在画面上离面多远
// 三根棱在画面上朝哪边。哪一组面当了楼顶，UP 就是那时候的上方
const AXIS = { x: [C30, 0.5], y: [-C30, 0.5], z: [0, 1] };
const UP = { x: [-C30, -0.5], y: [C30, -0.5], z: [0, 1] };
const add = (p, ...l) => l.reduce((m, [k, v]) => [m[0] + v[0] * k, m[1] + v[1] * k], p);
// 第 a 列第 b 排的方块，三个面共用的那个角
const ORIGIN = [0, 1];
const corner = (a, b) => [ORIGIN[0] + (a + b / 2) * EDGE * 2 * C30, ORIGIN[1] - b * EDGE * 1.5];
const middle = (v, f) => (f === 'z' ? add(v, [EDGE / 2, AXIS.x], [EDGE / 2, AXIS.y]) : f === 'x' ? add(v, [EDGE / 2, AXIS.y], [-EDGE / 2, AXIS.z]) : add(v, [EDGE / 2, AXIS.x], [-EDGE / 2, AXIS.z]));
// 球搁在方块 v 的 f 面上，从正中沿着棱 dir 挪开 far
const on = (f, v, dir, far = 0) => add(middle(v, f), [REST, UP[f]], ...(dir ? [[far, dir]] : []));
const back = (d) => d.map((x) => -x);

// 四次换向：谁是楼顶，楼顶和两面墙各什么颜色，墙上的窗什么颜色
const TURNS = [
  { from: 0, roof: 'z', ink: { z: cream, x: tint, y: blue }, pane: { x: blue, y: yellow }, box: [red, orange, rust] },
  { from: 10150, roof: 'x', ink: { x: yellow, z: red, y: deep }, pane: { z: cream, y: yellow }, box: [cream, tint, blue] },
  { from: 10258, roof: 'y', ink: { y: cream, x: orange, z: blue }, pane: { x: red, z: yellow }, box: [yellow, red, rust] },
  { from: 10422, roof: 'z', ink: { z: yellow, x: red, y: blue }, pane: { x: cream, y: cream }, box: [cream, tint, deep] },
];
const state = (t) => TURNS.findLastIndex((s) => t > s.from);
// 自查用：t 这一刻哪种颜色的菱形算楼顶，球脚离球心多远、朝哪边
export const roofAt = (t) => { const { roof, ink } = TURNS[state(t)]; return { ink: ink[roof], foot: [-UP[roof][0] * REST, 0, -UP[roof][1] * REST] }; };

// 一个面在某种朝向下长什么样。put 把画面上的点放进场景，side 是正面还是翻过来的那一面
function panel(b, set, v, f, turn, { put, side, lit, rand, fx = O, hub = O }) {
  const { roof, ink, pane, box } = turn;
  const c = middle(v, f);
  const N = [0, -side, 0];
  const poly = (list, o, style, uv) => {
    let l = list.map((p) => put(p, o));
    let q = uv;
    const area = l.reduce((m, p, i) => { const n = l[(i + 1) % l.length]; return m + p[0] * n[2] - n[0] * p[2]; }, 0);
    if (area * side < 0) { l = l.slice().reverse(); q = uv?.slice().reverse(); }
    b.set({ cls: CLS.SET, s: 0, n: 0, fx, hub, ...style });
    for (let i = 1; i < l.length - 1; i++) b.tri(l[0], l[i], l[i + 1], N, N, N, q?.[0], q?.[i], q?.[i + 1]);
  };
  const [h, w] = f === roof ? ['x', 'y', 'z'].filter((k) => k !== f).map((k) => AXIS[k]) : [AXIS[['x', 'y', 'z'].find((k) => k !== f && k !== roof)], UP[roof]];
  const at = (s, k) => add(c, [(s - 0.5) * EDGE, h], [(k - 0.5) * EDGE, w]);
  const rect = (s0, k0, s1, k1) => [at(s0, k0), at(s1, k0), at(s1, k1), at(s0, k1)];
  poly(rect(0, 0, 1, 1), 0, { ink: ink[f], id: set.id() });
  const kind = rand();
  if (f === roof) {
    // 楼顶：有的画一圈边，有的搁一间小屋子，看得出哪边朝上
    if (kind < 0.42) {
      const id = set.id();
      const e = 0.09;
      for (const r of [[e, e, 1 - e, e * 1.7], [e, 1 - e * 1.7, 1 - e, 1 - e], [e, e, e * 1.7, 1 - e], [1 - e * 1.7, e, 1 - e, 1 - e]]) poly(rect(...r), 0.01, { ink: box[0], id });
    } else if (kind < 0.72) {
      const [s, k, l] = [0.58, 0.58, 0.32];
      const high = 0.3 * EDGE;
      const lift = (p) => add(p, [high, UP[roof]]);
      const r = rect(s, k, s + l, k + l);
      // 朝镜头的那个角：三个角里离楼顶正上方最远的一个
      const low = r.reduce((m, p, i) => (p[0] * UP[roof][0] + p[1] * UP[roof][1] < r[m][0] * UP[roof][0] + r[m][1] * UP[roof][1] ? i : m), 0);
      const [p, q, o] = [r[low], r[(low + 1) % 4], r[(low + 3) % 4]];
      poly([p, q, lift(q), lift(p)], 0.02, { ink: box[1], id: set.id() });
      poly([p, o, lift(o), lift(p)], 0.02, { ink: box[2], id: set.id() });
      poly(r.map(lift), 0.02, { ink: box[0], id: set.id() });
    }
    return;
  }
  if (kind < 0.12) {
    const r = rect(0.1, 0.26, 0.9, 0.8);
    const u = h[0] * w[1] - h[1] * w[0] > 0 ? [0, 1, 1, 0] : [1, 0, 0, 1]; // 字从左往右读
    poly(r, 0.015, { ink: blue, id: set.id(), cls: CLS.SKIN, s: -1, n: LAYER.board + Math.floor(rand() * 16) }, r.map((_, i) => [u[i], i < 2 ? 0 : 1]));
    return;
  }
  const [cols, rows] = kind < 0.6 ? [2, 2] : [3, 2];
  const [id, m] = [set.id(), 0.12];
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const [s, k] = [mix(m, 1 - m, i / cols), mix(m, 1 - m, j / rows)];
    const [l, n] = [((1 - 2 * m) / cols) * 0.62, ((1 - 2 * m) / rows) * 0.68];
    poly(rect(s + l * 0.3, k + n * 0.24, s + l * 1.3, k + n * 1.24), 0.015, rand() < 0.28 ? { ink: deep, id } : { ink: pane[f], id, cls: CLS.MECH, s: 1, n: lit });
  }
}

const cubes = (enter) => {
  const [from, to] = [10068, 10503];
  const frame = ([x, z, high]) => pitched([x, -high / 2 / Math.tan((VIEW.fov * Math.PI) / 360), z], 0, VIEW.fov);
  const [A, B, Q, P, R, S, U, W] = [corner(-2, 1), corner(-2, 2), corner(1, 0), corner(2, 1), corner(0, 0), corner(-2, 0), corner(-1, -1), corner(-2, 2)];
  const g = (f, k) => UP[f].map((u) => -u * k);
  const slope = back(AXIS.y);
  const start = on('z', A, slope, -1);
  // 先贴着头一块楼顶，往后一退，才看见它是一整座城的一角
  const near = 6.9;
  const first = [start[0] - (enter[0] - 0.5) * near * (16 / 9), start[1] - (0.5 - enter[1]) * near, near];
  const last = 9; // 收尾那一镜画面有多高，和桥头那一镜球一样大
  const exit = add(on('z', W, AXIS.x, 0.7), [1, [8, 3]]);
  const end = [exit[0] + 0.08 * last * (16 / 9), exit[1] + 0.12 * last, last];
  const cam = (t) => {
    const [a, z] = [smooth((t - from - 4) / 62), smooth((t - 10452) / (to - 10452))];
    return frame([0, 1, 2].map((i) => mix(mix(first[i], [...VIEW.at, VIEW.tall][i], a), end[i], z)));
  };
  const level = { 10068: 'mid', 10150: 'mid', 10177: 'mid', 10204: 'mid', 10258: 'mid', 10285: 'mid', 10313: 'mid', 10422: 'mid', 10476: 'mid' };
  const play = new Rally({ up: 0, nodes: [
    { at: from, p: start, by: 'roof', n: UP.z, drag: 0.03 },
    { at: 10106, p: on('z', A, slope, 1.7), g: g('z', 0.021) },
    { at: 10124, p: on('z', B, AXIS.x, -0.6), by: 'roof', g: g('z', 0.021) },
    { at: 10150, p: on('z', B, AXIS.x, 0.5), by: 'roof', g: g('x', 0.029) },
    { at: 10177, p: on('x', Q, slope, -0.8), by: 'roof' },
    { at: 10204, p: on('x', Q, slope, 0.7), by: 'cube', cube: Q, g: g('x', 0.02) },
    { at: 10258, p: on('x', P), by: 'roof', g: g('y', 0.0275) },
    { at: 10285, p: on('y', R, back(AXIS.x), -0.8), by: 'roof' },
    { at: 10313, p: on('y', R, back(AXIS.x), 0.7), by: 'cube', cube: R, g: g('y', 0.022) },
    { at: 10368, p: on('y', S), by: 'roof', g: g('y', 0.022) },
    { at: 10395, p: on('y', U, AXIS.x, -0.5), by: 'roof', g: g('y', 0.02) },
    { at: 10422, p: on('y', U, AXIS.x, 0.5), by: 'roof', g: g('z', 0.0275) },
    { at: 10449, p: on('z', W, AXIS.x, -0.8), by: 'roof' },
    { at: 10476, p: on('z', W, AXIS.x, 0.7), by: 'cube', cube: W, g: g('z', 0.022) },
    { at: to, p: exit },
  ] });
  const hits = strikes(play, level);
  // 城是画在球后面三个球径处的一面墙，球在它前头跑，两样隔着，谈不上穿插
  return { name: 'cubes', play, hits, covers: ['roof', 'cube'], ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: { a: red, b: blue, c: cream, d: yellow }, seed: 101, ground: null,
    build(set, gears) {
      // 窗灯：每挨一下，全城的窗一起亮
      const lit = gears.slot((t) => [0, 1, hits.reduce((m, h) => (t > h.at && h.level !== 'low' ? Math.max(m, Math.exp(-(t - h.at - 1) / 12)) : m), 0), 0]);
      const list = [];
      for (let b = -3; b <= 3; b++) for (let a = -5; a <= 5; a++) { const v = corner(a, b); if (Math.abs(v[0]) < 19 && Math.abs(v[1]) < 14) list.push([v, a * 31 + b * 7 + 400]); }
      const flat = (b, v, k, turn, o) => ['z', 'x', 'y'].forEach((f, i) => panel(b, set, v, f, turn, { lit, rand: rng(k * 3 + i + turn.from), side: 1, put: (p, q) => onto(p, 0.02 + q), ...o?.(f) }));
      // 每次换向，所有菱形从撞点起一片片翻过去。正面是旧的一套，背面是新的一套
      TURNS.slice(1).forEach((next, i) => {
        const now = TURNS[i];
        const o = play.nodes.find((n) => n.at === next.from).p;
        const v = gears.slot((t) => (t < next.from ? [0, 1, 0, 999] : [1, 1, 0, t - next.from]));
        gears.add((b) => {
          for (const [c, k] of list) {
            const act = (f) => { const m = middle(c, f); return { fx: [FX.TURN, v, 1 + Math.hypot(m[0] - o[0], m[1] - o[1]) / 1.7, 0], hub: [...onto(m, 0), 0] }; };
            flat(b, c, k, now, act);
            flat(b, c, k, next, (f) => { const m = middle(c, f); return { ...act(f), side: -1, put: ([x, z], q) => onto([x, 2 * m[1] - z], -0.02 - q) }; });
          }
        }, (t) => ({ p: [0, 0, 0], show: (i === 0 || t >= now.from + 30) && (i === TURNS.length - 2 || t < next.from + 30), cast: false }));
      });
      // 挨打的那一块整个顶出来，把球抛飞
      play.hits.filter((n) => n.cube).forEach((n) => {
        const turn = TURNS[state(n.at)];
        const u = UP[turn.roof];
        const k = list.find(([c]) => Math.hypot(c[0] - n.cube[0], c[1] - n.cube[1]) < 0.1)[1];
        gears.add((b) => flat(b, n.cube, k, turn), (t) => {
          const { x } = stroke(play, [n], t, { pull: 0, kick: 1, back: 6 });
          return { p: [u[0] * x, -0.1, u[1] * x], show: t > n.at && t < n.at + 34, cast: false };
        });
      });
      // 球落在面上的影子
      TURNS.forEach((turn, i) => {
        const [h, w] = ['x', 'y', 'z'].filter((k) => k !== turn.roof).map((k) => AXIS[k]);
        gears.add((b) => {
          b.set({ ink: [1, 0, 0, 0.7], id: 21, cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
          const at = (a) => { const [p, q] = [Math.cos(a), Math.sin(a)].map((k) => k * 0.4); return [h[0] * p + w[0] * q, 0, h[1] * p + w[1] * q]; };
          for (let k = 0; k < 24; k++) b.tri([0, 0, 0], ...[at((k / 24) * Math.PI * 2), at(((k + 1) / 24) * Math.PI * 2)], [0, -1, 0], [0, -1, 0], [0, -1, 0]);
        }, (t) => {
          const u = UP[turn.roof];
          const near = play.hits.filter((n) => state(n.at + 0.01) === i || state(n.at) === i).sort((a, b) => Math.abs(t - a.at) - Math.abs(t - b.at))[0];
          const [x, z] = play.spot(t);
          const up = near ? (x - near.p[0]) * u[0] + (z - near.p[1]) * u[1] : 9;
          const foot = [x - u[0] * (up + REST), z - u[1] * (up + REST)];
          const wide = near ? Math.hypot(x - near.p[0] - u[0] * up, z - near.p[1] - u[1] * up) : 9;
          return { p: onto(foot, 0.05), k: clamp(1 - up / 4, 0.2, 1), show: state(t) === i && up < 3 && up > -0.2 && wide < 2.4, cast: false };
        });
      });
    },
    look: { squat: 0, sunk: false, level: 1, sky: { top: blue, low: blue } },
  }) };
};

export const chorus = suite([cubes], () => [0.42, 0.62]);
