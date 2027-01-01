// 零件箱。十组零件各一套几何，机台版和城市版只换外皮、灯和尺寸。
// 每件放在红轨旁：局部 x 沿轨、y 朝外、z 朝上，红轨永远在 y 的负方向。
import { CLS, FX } from './geom.js';
import { LAYER } from './art.js';
import { mix } from './timeline.js';

export const INK = {
  cream: [0, 0, 0, 0], tint: [0.28, 0, 0, 0], blue: [1, 0, 0, 0], deep: [1, 0, 0, 0.55], black: [1, 0, 0, 1], red: [0, 1, 0, 0], rust: [0.45, 1, 0, 0.05],
  yellow: [0, 0, 1, 0], orange: [0, 0.42, 1, 0], pink: [0, 0.3, 0, 0], sand: [0, 0.08, 0.35, 0],
};
const TAU = Math.PI * 2;
const STILL = [0, 0, 0, 1]; // 只跟着低鼓下蹲

// 把后面画的东西放到路程 s、离轨 v 处。side 1 在左，-1 在右。返回那一段的网格
export function seat(set, s, v, side = 1, { turn = 0, z = 0, k = 1, flat = false, base = false } = {}) {
  const b = set.at(s, base ? 0 : side);
  const f = set.track.at(s);
  const o = set.track.map(s, v * side, 0);
  const a = f.yaw + (side < 0 ? Math.PI : 0) + turn;
  b.place([o[0], o[1], (flat ? 0 : o[2]) + z], [Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1], k);
  b.at = { s, side };
  return b;
}
const paint = (b, set, ink, o = {}) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: STILL, hub: [0, 0, 0, 0], ...o });

// 一盏灯。灯罩亮度走灯表，编号就是在灯表里的位置
export function bulb(set, b, [x, y, z], r, o = {}) {
  const i = set.lamps.length;
  const p = b.world([x, y, z + r]);
  set.lamps.push({ p, r, i, s: b.at?.s ?? 0, right: b.at?.side < 0, act: b.act, kind: 'set', group: 0, ...o });
  const at = (px, py, pz) => [x + px, y + py, z + pz];
  if (!o.bare) paint(b, set, INK.deep, { cls: CLS.LAMP, s: 0, n: i, fx: o.fx ?? STILL }).lathe([[r * 1.35, 0], [r * 1.35, r * 0.35], [r * 0.95, r * 0.5]], 10, at);
  paint(b, set, o.red && !o.plain ? [0.2, 1, 0, 0] : [0.5, 0, 0, 0.2], { cls: CLS.LAMP, s: 1, n: i, fx: o.fx ?? STILL });
  b.lathe([[r * 0.9, r * 0.45], [r, r * 0.9], [r * 0.72, r * 1.55], [r * 0.3, r * 1.85], [0, r * 1.92]], 10, at);
  return i;
}

// 平板：正面朝 -y，贴一张图。over 的背面是翻过来看的，一片片翻完还能拼成整幅
export function card(b, set, { x = 0, y = 0, z = 0, w, h, d = 0.18, layer, back, s = 0, side = INK.blue, fx = STILL, hub = [0, 0, 0, 0], uv = [0, 0, 1, 1], over = false }) {
  const id = set.id();
  const [x0, x1, y0, y1, z0, z1] = [x - w / 2, x + w / 2, y, y + d, z, z + h];
  const face = (a, c, e, f, n, map) => {
    b.tri(a, c, e, n, n, n, map[0], map[1], map[2]);
    b.tri(a, e, f, n, n, n, map[0], map[2], map[3]);
  };
  const [u0, v0, u1, v1] = uv;
  b.set({ ink: side, id, cls: CLS.SKIN, s, n: layer, fx, hub });
  face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  b.set({ n: back ?? layer });
  face([x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [0, 1, 0], over ? [[u1, v1], [u0, v1], [u0, v0], [u1, v0]] : [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  b.set({ cls: CLS.SET, s: 0, n: 0 });
  b.quad([x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]);
  b.quad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]);
  b.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  b.quad([x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]);
}
// 灯箱外形的招牌，正面朝 -y。h 是高，宽约两倍
export function marquee(b, set, kind, { x = 0, y = 0, z = 0, h = 2, d = 0.35, s = 0, fx = STILL, hub = [0, 0, 0, 0], lamps = 0 }) {
  const { loop, rim } = set.shapes.boards[kind];
  const up = (px, py, pz) => [x + px * h, y - pz, z + h / 2 + py * h];
  b.set({ ink: rim, id: set.id(), cls: CLS.SKIN, s, n: 0, fx, hub });
  const uv = (p) => [0.5 + p[0] / 2, 0.5 + p[1]];
  b.prism(loop, -d, 0, { map: up, side: { cls: CLS.SET, s: 0 }, top: { n: LAYER.board + kind }, uv });
  b.prism(loop.map(([u, v]) => [-u, v]).reverse(), 0, d, { map: (u, v, w) => up(-u, v, -w), side: false, top: { n: LAYER.board + kind }, uv: (p) => [0.5 + p[0] / 2, 0.5 + p[1]] });
  const n = lamps ? Math.max(6, Math.round((h * 5) / lamps)) : 0;
  const len = loop.map((p, i) => Math.hypot(loop[(i + 1) % loop.length][0] - p[0], loop[(i + 1) % loop.length][1] - p[1]));
  const all = len.reduce((m, v) => m + v, 0);
  for (let k = 0; k < n; k++) {
    let want = (k / n) * all;
    let i = 0;
    while (want > len[i]) want -= len[i++];
    const [p, q] = [loop[i], loop[(i + 1) % loop.length]];
    const e = up(mix(p[0], q[0], want / len[i]) * 0.93, mix(p[1], q[1], want / len[i]) * 0.87, 0);
    bulb(set, b, [e[0], e[1], e[2]], 0.1, { kind: 'edge', group: k % 2, bare: true, fx });
  }
}
// 墙面：四面贴楼面图，顶上一圈檐口
export function block(b, set, { w, d, h, layer, z = 0, x = 0, y = 0, tile = 7, roof = INK.blue, trim = INK.cream, fx = STILL, hub = [0, 0, 0, 0], s = 0 }) {
  const id = set.id();
  const [x0, x1, y0, y1] = [x - w / 2, x + w / 2, y, y + d];
  const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  let run = 0;
  b.set({ ink: roof, id, cls: CLS.SKIN, s, n: layer, fx, hub });
  P.forEach((p, i) => {
    const q = P[(i + 1) % 4];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l, 0];
    const [u0, u1, v1] = [run / tile, (run + l) / tile, h / tile];
    b.tri([...p, z], [...q, z], [...q, z + h], n, n, n, [u0, 0], [u1, 0], [u1, v1]);
    b.tri([...p, z], [...q, z + h], [...p, z + h], n, n, n, [u0, 0], [u1, v1], [u0, v1]);
    run += Math.ceil(l / tile) * tile;
  });
  b.set({ ink: trim, id: set.id(), cls: CLS.SET, s: 0, n: 0 });
  b.box(x0 - 0.12, y0 - 0.12, z + h, x1 + 0.12, y1 + 0.12, z + h + 0.28, { top: { ink: roof } });
}
// 圆筒墙
export function drum(b, set, { r, z = 0, h, layer, tile = 4, seg = 28, fx = STILL, hub = [0, 0, 0, 0], s = 0 }) {
  b.set({ ink: INK.blue, id: set.id(), cls: CLS.SKIN, s, n: layer, fx, hub });
  const turns = Math.max(1, Math.round((TAU * r) / tile));
  for (let i = 0; i < seg; i++) {
    const [a, c] = [(i / seg) * TAU, ((i + 1) / seg) * TAU];
    const [p, q] = [[Math.cos(a) * r, Math.sin(a) * r], [Math.cos(c) * r, Math.sin(c) * r]];
    const [m, n] = [[Math.cos(a), Math.sin(a), 0], [Math.cos(c), Math.sin(c), 0]];
    const [u0, u1, v1] = [(i / seg) * turns, ((i + 1) / seg) * turns, h / tile];
    b.tri([...p, z], [...q, z], [...q, z + h], m, n, n, [u0, 0], [u1, 0], [u1, v1]);
    b.tri([...p, z], [...q, z + h], [...p, z + h], m, n, m, [u0, 0], [u1, v1], [u0, v1]);
  }
}
// 圆盖：放射扇面轮着两种色
function fan(b, set, { r, z, a, c, n = 16, dome = 0.25, fx = STILL }) {
  const [i, j] = [set.id(), set.id()];
  for (let k = 0; k < n; k++) {
    const [p, q] = [(k / n) * TAU, ((k + 1) / n) * TAU];
    b.set({ ink: k % 2 ? a : c, id: k % 2 ? i : j, cls: CLS.SET, s: 0, n: 0, fx, hub: [0, 0, 0, 0] });
    for (let m = 0; m < 2; m++) {
      const [u, v] = [mix(p, q, m / 2), mix(p, q, (m + 1) / 2)];
      b.tri([Math.cos(u) * r, Math.sin(u) * r, z], [Math.cos(v) * r, Math.sin(v) * r, z], [0, 0, z + dome]);
    }
  }
}

// ── 红轨 ──────────────────────────────────────────
// 槽底、两道红边、远侧护壁、路标和轨边小灯。half 是槽道半宽，open 说哪一段的哪一侧没有红边，用在两条轨并线的地方
export function rail(set, { from, to, half = 1.5, guard = 1, gap = 2.5, skip, open = () => false, under, ink = INK.red, lampR = 0.15, act = { fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] } } = {}) {
  const { track } = set;
  const M = (s, v, z) => [...track.map(s, v, z), s];
  const cut = (s) => skip?.(s);
  const E = 0.17;
  const g = guard > 0.35 ? guard : 0.3;
  for (let s = from; s < to; s += 0.5) {
    const e = Math.min(s + 0.5, to);
    if (cut(s)) continue;
    const b = set.at(s, 0).free();
    const strip = (pts, style) => {
      b.set({ ...act, ...style });
      for (let i = 0; i < pts.length - 1; i++) b.quad(M(s, ...pts[i]), M(s, ...pts[i + 1]), M(e, ...pts[i + 1]), M(e, ...pts[i]));
    };
    strip([[half, 0], [-half, 0]], { ink: INK.deep, id: 2, cls: CLS.TROUGH, s: 0, n: 0 });
    if (!open(s, -1)) strip([[-half, 0], [-half, 0.3], [-half - E, 0.3], [-half - E, -0.12]], { ink, id: 3, cls: CLS.EDGE, n: 0 });
    if (!open(s, 1)) {
      if (g > 0.35) strip([[half, g - 0.14], [half, 0]], { ink: INK.deep, id: 2, cls: CLS.TROUGH, s: 0, n: 0 });
      strip([[half + E, -0.12], [half + E, g], [half, g], [half, g > 0.35 ? g - 0.14 : 0]], { ink, id: 3, cls: CLS.EDGE, n: 0 });
    }
    if (under) strip([[half + E, -0.12], [half + E - 0.2, -under], [-half - E + 0.2, -under], [-half - E, -0.12]], { ink: INK.blue, id: 5, cls: CLS.SET, s: 0, n: 0 });
  }
  // 路标：箭头，间距大于每帧位移的两倍。窄轨上跟着收窄，不伸到红边外面
  const wide = Math.min(0.9, half * 0.85);
  for (let s = Math.ceil(from / 2.5) * 2.5; s < to; s += 2.5) {
    if (cut(s)) continue;
    const b = set.at(s, 0).free();
    b.set({ ink: INK.blue, id: 2, cls: CLS.TROUGH, n: 1, ...act });
    for (const d of [1, -1]) {
      const q = [[-0.42, wide], [-0.06, wide], [0.42, 0], [0.06, 0]].map(([x, v]) => M(s + x, v * d, 0.012));
      q.forEach((p) => (p[3] = s));
      if (d > 0) b.quad(q[3], q[2], q[1], q[0]);
      else b.quad(q[0], q[1], q[2], q[3]);
    }
  }
  if (gap) for (const side of [1, -1]) {
    let i = 0;
    for (let s = from + (side > 0 ? 0 : gap / 2); s < to; s += gap, i++) {
      if (cut(s) || open(s, side)) continue;
      const b = seat(set, s, half + 0.52, side, { base: true });
      bulb(set, b, [0, 0, 0.02], lampR, { kind: 'rail', i, right: false, fx: act.fx, hub: act.hub });
    }
  }
}
// 台面：沿轨一条宽带，花样在着色器里画
export function floor(set, { from, to, wide = 60, z = -0.02, half = 1.5, flat = false }) {
  const { track } = set;
  const n = [0, 0, 1];
  for (let s = from; s < to; s += 2) for (const d of [1, -1]) {
    const e = Math.min(s + 2, to);
    const [p, q] = [half + 0.16, wide];
    const c = [[s, p], [e, p], [e, q], [s, q]].map(([x, v]) => [x, v * d]);
    const w = c.map(([x, v]) => {
      const o = track.map(x, v, 0);
      return [o[0], o[1], (flat ? 0 : o[2]) + z];
    });
    const o = d > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
    const b = set.at(s, 0).free();
    b.set({ ink: INK.blue, id: 1, cls: CLS.GROUND, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
    b.tri(w[o[0]], w[o[1]], w[o[2]], n, n, n, c[o[0]], c[o[1]], c[o[2]]);
    b.tri(w[o[0]], w[o[2]], w[o[3]], n, n, n, c[o[0]], c[o[2]], c[o[3]]);
  }
}

// ── 十组零件 ──────────────────────────────────────
export const PART = {
  // 线圈和水塔：一样的绕线筒，水塔架在四条腿上、加一顶尖顶
  coil(set, b, C, city) {
    const [r, z0, h, n] = city ? [1.7, 4.2, 3.6, 9] : [1.6, 0.75, 4.6, 13];
    if (city) {
      paint(b, set, C.b);
      for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) b.tube([[x * 1.75, y * 1.75, 0], [x * 1.2, y * 1.2, z0]], 0.13, 6);
      paint(b, set, C.c);
      for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[-1, 1], [-1, -1]]]) {
        b.tube([[p[0] * 1.7, p[1] * 1.7, 0.4], [q[0] * 1.3, q[1] * 1.3, 3.6]], 0.06, 5);
        b.tube([[q[0] * 1.7, q[1] * 1.7, 0.4], [p[0] * 1.3, p[1] * 1.3, 3.6]], 0.06, 5);
      }
    } else paint(b, set, C.b).box(-2.2, -2.2, 0, 2.2, 2.2, 0.35, { top: { ink: C.c } });
    paint(b, set, C.c).lathe([[r + 0.1, z0 - 0.3], [r + 0.55, z0 - 0.3], [r + 0.55, z0], [r, z0]], 28);
    const ids = [set.id(), set.id()];
    for (let i = 0; i < n; i++) {
      const [p, q] = [z0 + (h * i) / n, z0 + (h * (i + 1)) / n];
      const m = (p + q) / 2;
      b.set({ ink: i % 2 ? C.a : C.a2, id: ids[i % 2], cls: CLS.SET, s: 0, n: 0, fx: STILL });
      b.lathe([[r + 0.02, p], [r + 0.16, m - (q - p) * 0.2], [r + 0.16, m + (q - p) * 0.2], [r + 0.02, q]], 28);
    }
    paint(b, set, C.c).lathe([[r, z0 + h], [r + 0.55, z0 + h], [r + 0.55, z0 + h + 0.3], [0, z0 + h + 0.3]], 28);
    if (city) {
      fan(b, set, { r: r + 0.75, z: z0 + h + 0.3, a: C.d, c: C.b, n: 12, dome: 1.7 });
      bulb(set, b, [0, 0, z0 + h + 2], 0.22, { red: true, group: 1 });
    } else {
      // 铁芯随低鼓往下吸
      paint(b, set, C.d, { fx: [FX.PUMP, 1.9, 1, 1] }).lathe([[0.62, z0 + h + 0.3], [0.62, z0 + h + 1.5], [0.85, z0 + h + 1.5], [0.85, z0 + h + 1.75], [0, z0 + h + 1.75]], 20);
      for (const x of [-1.6, 1.6]) bulb(set, b, [x, -1.9, 0.35], 0.2, { group: x > 0 ? 1 : 0 });
    }
  },
  // 胶圈桩和圆楼
  bumper(set, b, C, city, { h = 7.5 } = {}) {
    if (city) {
      drum(b, set, { r: 2, h, layer: LAYER.wall + (C.wall ?? 5), tile: 8 });
      paint(b, set, C.d).lathe([[2.1, h], [2.75, h + 0.25], [2.75, h + 0.75], [2, h + 0.8]], 28);
      fan(b, set, { r: 2.6, z: h + 0.78, a: C.a, c: C.c, dome: 0.7 });
      bulb(set, b, [0, 0, h + 1.45], 0.42, { group: 1 });
      for (let k = 0; k < 10; k++) bulb(set, b, [Math.cos((k / 10) * TAU) * 2.72, Math.sin((k / 10) * TAU) * 2.72, h + 0.72], 0.13, { group: k % 2, bare: true });
      paint(b, set, C.c).lathe([[2.5, 0], [2.5, 0.5], [2.05, 0.55]], 28);
      return;
    }
    paint(b, set, C.c).lathe([[2.2, 0], [2.2, 0.4], [1.8, 0.45]], 30);
    paint(b, set, C.d).lathe([[1.8, 0.45], [2.45, 0.75], [2.55, 0.95], [2.45, 1.15], [1.6, 1.2]], 30);
    paint(b, set, C.b).lathe([[1.5, 1.15], [1.5, 2.3]], 30);
    paint(b, set, C.c);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU;
      b.tube([[Math.cos(a) * 1.56, Math.sin(a) * 1.56, 1.2], [Math.cos(a) * 1.56, Math.sin(a) * 1.56, 2.3]], 0.09, 5);
    }
    const down = [FX.PUMP, 0.9, 1, 1];
    paint(b, set, C.d, { fx: down }).lathe([[1.6, 2.35], [2.35, 2.45], [2.45, 2.7], [2.25, 2.85]], 30);
    fan(b, set, { r: 2.25, z: 2.85, a: C.a, c: C.c, dome: 0.35, fx: down });
    bulb(set, b, [0, 0, 3.15], 0.5, { group: 1, fx: down });
    for (let k = 0; k < 8; k++) bulb(set, b, [Math.cos((k / 8 + 0.06) * TAU) * 2.0, Math.sin((k / 8 + 0.06) * TAU) * 2.0, 2.86], 0.12, { group: k % 2, bare: true, fx: down });
  },
  // 喇叭墙和音箱楼。纸盆随低鼓整面鼓进鼓出
  speaker(set, b, C, city) {
    const floors = city ? 3 : 1;
    const [w, h] = [5.4, 5];
    for (let f = 0; f < floors; f++) {
      const z = f * (h + 0.15) + (city ? 0.6 : 0);
      paint(b, set, f % 2 ? C.b : C.b2 ?? C.b).box(-w / 2, 0, z, w / 2, city ? 5 : 1.6, z + h, { top: { ink: C.c } });
      paint(b, set, C.c);
      for (const [x0, z0, x1, z1] of [[-w / 2, z, w / 2, z + 0.18], [-w / 2, z + h - 0.18, w / 2, z + h], [-w / 2, z, -w / 2 + 0.18, z + h], [w / 2 - 0.18, z, w / 2, z + h]]) b.box(x0, -0.1, z0, x1, 0, z1);
      cone(set, b, C, [-0.55, 0, z + 2.05], 1.75);
      cone(set, b, C, [1.65, 0, z + 3.95], 0.72);
      cone(set, b, C, [-0.9, 0, z + 4.35], 0.42);
      if (!city) for (const x of [1.35, 2.1]) bulb(set, b, [x, -0.25, z + 0.7], 0.2, { group: x > 2 ? 1 : 0 });
    }
    if (city) {
      paint(b, set, C.d).box(-w / 2 - 0.3, -0.35, 0, w / 2 + 0.3, 5.3, 0.6);
      marquee(b, set, C.board ?? 7, { y: 0.4, z: floors * (h + 0.15) + 0.9, h: 1.9, lamps: 0.7, s: 1 });
      paint(b, set, C.b);
      for (const x of [-1.2, 1.2]) b.box(x - 0.08, 0.6, floors * (h + 0.15) + 0.6, x + 0.08, 0.76, floors * (h + 0.15) + 1.4);
    }
  },
  // 转片架和翻面幕墙。每下脆击翻一面，一格晚一帧
  spinner(set, b, C, city) {
    const [cols, rows, w, h, z0] = city ? [4, 5, 2.1, 1.7, 1.4] : [2, 3, 2.7, 1.35, 0.7];
    const W = cols * (w + 0.18);
    if (city) block(b, set, { w: W + 0.8, d: 5, h: rows * (h + 0.16) + 2.2, y: 0.75, layer: LAYER.wall + 2, tile: 7, roof: C.b, trim: C.c });
    else {
      paint(b, set, C.c);
      for (let i = 0; i <= cols; i++) b.box(-W / 2 + i * (w + 0.18) - 0.12, -0.12, 0, -W / 2 + i * (w + 0.18) + 0.04, 0.12, z0 + rows * (h + 0.16) + 0.2);
      paint(b, set, C.d).box(-W / 2 - 0.3, -0.35, z0 + rows * (h + 0.16) + 0.2, W / 2 + 0.3, 0.35, z0 + rows * (h + 0.16) + 0.6);
    }
    const [front, back] = [set.pick(16), set.pick(8)];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = -W / 2 + (i + 0.5) * (w + 0.18);
      const z = z0 + j * (h + 0.16);
      const hub = [x, 0, z + h / 2, 0];
      const fx = [FX.FLIP, i + (rows - 1 - j), 0, 1];
      if (city) card(b, set, { x, y: -0.05, z, w, h, d: 0.1, layer: LAYER.board + front, back: LAYER.word + back, side: C.c, fx, hub, s: 1, uv: [i / cols, j / rows, (i + 1) / cols, (j + 1) / rows] });
      else {
        const k = (i + j) % 2;
        const face = (ink, y0, y1) => paint(b, set, ink, { fx, hub }).box(x - w / 2, y0, z, x + w / 2, y1, z + h, { side: { ink } });
        face(k ? C.a : C.d, -0.07, 0);
        face(k ? C.b : C.a, 0, 0.07);
        paint(b, set, C.c, { fx, hub }).box(x - w * 0.3, -0.1, z + h * 0.32, x + w * 0.3, 0.1, z + h * 0.68, { side: { ink: C.c } });
      }
    }
    for (const x of [-W / 2, W / 2]) bulb(set, b, [x, 0, city ? rows * (h + 0.16) + 3.9 : z0 + rows * (h + 0.16) + 0.6], 0.2, { group: x > 0 ? 1 : 0 });
  },
  // 拨板。绕竖轴甩，角度走机关表第 v 号。own 是让它的亮度也跟着那一号走
  bat(set, b, C, city, { v = 1, flip = 1, long = 5, own = false } = {}) {
    const loop = (R, r) => {
      const out = [];
      const t = Math.asin((R - r) / long);
      for (let i = 0; i <= 14; i++) {
        const a = Math.PI / 2 + t + ((Math.PI - 2 * t) * i) / 14;
        out.push([Math.cos(a) * R, Math.sin(a) * R]);
      }
      for (let i = 0; i <= 10; i++) {
        const a = -Math.PI / 2 - t + ((Math.PI + 2 * t) * i) / 10;
        out.push([long + Math.cos(a) * r, Math.sin(a) * r]);
      }
      return out;
    };
    const act = { fx: [FX.SWING, v, flip, own ? 0 : 1], hub: [0, 0, 0, 99], ...(own && { cls: CLS.MECH, s: 0, n: v }) };
    const { fx } = act;
    paint(b, set, C.d, act).prism(loop(0.95, 0.52), 0.35, 0.85);
    paint(b, set, C.c, act).prism(loop(0.78, 0.36), 0.3, 1.02, { side: { ink: C.a } });
    paint(b, set, C.a, act).lathe([[0.55, 1.02], [0.55, 1.2], [0.3, 1.34], [0, 1.34]], 18);
    paint(b, set, C.b).lathe([[1.1, 0], [1.1, 0.3], [0, 0.3]], 20);
    if (city) for (let i = 0; i < 5; i++) bulb(set, b, [0.9 + i * 0.9, 0, 1.02], 0.13, { group: i % 2, fx, bare: true });
  },
  // 撞针列。针从两侧伸向红轨，城市里是一排立柱
  pins(set, b, C, city, { i = 0, kind = i, v = 2, long = 0 } = {}) {
    if (city) {
      paint(b, set, C.c).lathe([[0.9, 0], [0.9, 0.5], [0.62, 0.7]], 16);
      paint(b, set, C.b).lathe([[0.55, 0.7], [0.48, 7.2]], 16);
      paint(b, set, C.d).lathe([[0.56, 1.4], [0.58, 1.8], [0.56, 2.2]], 16);
      paint(b, set, C.d).lathe([[0.56, 5.4], [0.58, 5.8], [0.56, 6.2]], 16);
      paint(b, set, C.c).lathe([[0.48, 7.2], [1.05, 7.6], [1.05, 8], [0, 8]], 16);
      bulb(set, b, [0, -0.62, 4.2], 0.24, { group: kind % 2 });
      return;
    }
    const { head, shaft, base } = set.shapes.pins[kind % 3];
    const span = (l) => Math.max(...l.map((p) => p[1])) - Math.min(...l.map((p) => p[1]));
    const k = 0.95 / span(head[0].loop);
    // 原稿针尖朝 +x，这里转成朝 -y，也就是朝红轨
    const M = ([x, y]) => [y * k, -x * k];
    const part = (list, z0, z1, fx) => {
      const id = set.id();
      list.forEach((q, i) => {
        b.set({ ink: q.ink, id, cls: CLS.SET, s: 0, n: 0, fx, hub: [0, 0, 0, -Math.PI / 2] });
        b.prism(q.loop.map(M), i ? z1 : z0, i ? z1 + 0.004 * i : z1, i ? { side: false } : long ? { side: { ink: list === head ? C.d : C.c } } : {});
      });
    };
    const slide = [FX.SLIDE, v, 1, 0.4];
    part(shaft, 0.26, 0.72, slide);
    part(head, 0.22, 0.82, slide);
    if (long) {
      // 针林用的长杆，根部伸到布景里，不露底座
      const y0 = Math.max(...shaft[0].loop.map((q) => -q[0])) * k - 0.05;
      b.set({ ink: C.c, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: slide, hub: [0, 0, 0, -Math.PI / 2] });
      b.box(-0.24, y0, 0.26, 0.24, y0 + long, 0.72, { side: { ink: C.c } });
      for (let i = 0; i < 3; i++) b.set({ ink: C.a }).box(-0.34, y0 + 0.5 + i * 0.55, 0.18, 0.34, y0 + 0.8 + i * 0.55, 0.82, { side: { ink: C.a } });
      return;
    }
    const mouth = Math.max(...base[0].loop.map((q) => q[0]));
    b.set({ fx: STILL });
    const id = set.id();
    base.forEach((q, i) => {
      b.set({ ink: q.ink, id, cls: CLS.SET, s: 0, n: 0, fx: STILL });
      b.prism(q.loop.map(([x, y]) => M([(x - mouth) * 1.7 - 1.3 / k, y * 1.7])), i ? 0.92 : 0, i ? 0.92 + 0.004 * i : 0.92, i ? { side: false } : {});
    });
  },
  // 大灯泡和路灯
  lamp(set, b, C, city, { group = 0 } = {}) {
    if (city) {
      paint(b, set, C.b).lathe([[0.42, 0], [0.42, 0.5], [0.16, 0.8], [0.13, 5.2]], 12);
      paint(b, set, C.b).tube([[0, 0, 5.1], [0, -0.35, 5.7], [0, -1, 5.95], [0, -1.6, 5.8]], 0.12, 7);
      paint(b, set, C.d).lathe([[0.75, 5.35], [0.5, 5.72], [0.2, 5.85]], 16, (x, y, z) => [x, y - 1.6, z]);
      const n = bulb(set, b, [0, -1.6, 4.6], 0.42, { group, bare: true });
      set.lamps[n].high = 5;
      return;
    }
    paint(b, set, C.b).lathe([[1.1, 0], [1.1, 0.35], [0.75, 0.45]], 22);
    const ids = [set.id(), set.id()];
    for (let i = 0; i < 5; i++) {
      b.set({ ink: i % 2 ? C.a : C.a2, id: ids[i % 2], cls: CLS.SET, s: 0, n: 0, fx: STILL });
      b.lathe([[0.62, 0.45 + i * 0.2], [0.72, 0.55 + i * 0.2], [0.62, 0.65 + i * 0.2]], 22);
    }
    const r = 1.05;
    const n = set.lamps.length;
    set.lamps.push({ p: b.world([0, 0, 2.6]), r: 0.62, high: 2.6, i: n, s: b.at.s, right: b.at.side < 0, act: b.act, kind: 'set', group });
    paint(b, set, [0.35, 0, 0, 0.05], { cls: CLS.LAMP, s: 1, n });
    b.lathe([[0.6, 1.45], [0.72, 1.75], [r, 2.35], [r * 1.04, 2.75], [r * 0.86, 3.25], [r * 0.45, 3.58], [0, 3.68]], 24);
    // 灯丝
    paint(b, set, INK.red, { cls: CLS.MECH, s: 0.4 }).tube([[-0.35, 0, 1.6], [-0.4, 0, 2.6], [-0.15, 0, 2.3], [0.05, 0, 2.75], [0.2, 0, 2.3], [0.4, 0, 2.6], [0.35, 0, 1.6]], 0.05, 5);
  },
  // 落靶和招牌。脆击时单双数换着倒
  target(set, b, C, city, { side, low } = {}) {
    if (city) {
      const single = side === low;                  // 俯拍时镜头这一侧只立一块矮的，免得擦着镜头过去挡住主球
      const kind = set.pick(16);
      const h = 2.6 + set.rand() * 0.9;
      const z = (0.9 + set.rand() * 1.4) * (single ? 0.5 : 1);
      const second = set.pick(16);
      paint(b, set, C.b);
      for (const x of [-1.3, 1.3]) b.box(x - 0.1, 0.35, 0, x + 0.1, 0.55, z + (single ? h * 0.6 : h + 2.4));
      marquee(b, set, kind, { z, h, s: b.at.s | 0, lamps: 0.62 });
      if (!single) marquee(b, set, second, { z: z + h + 0.35, h: 1.8, s: (b.at.s | 0) + 1, lamps: 0.62 });
      return;
    }
    const n = 5;
    paint(b, set, C.b).box(-n * 0.72 - 0.2, -0.5, 0, n * 0.72 + 0.2, 0.9, 0.35, { top: { ink: C.c } });
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * 1.4;
      const fx = [FX.DROP, 2.3, i % 2, 1];
      const ink = [C.d, C.c, C.a, C.c, C.d][i];
      paint(b, set, ink, { fx }).box(x - 0.6, -0.2, 0.1, x + 0.6, 0.12, 2.9, { side: { ink } });
      const ring = (r, col, y) => paint(b, set, col, { fx }).lathe([[r, 0], [r, 0.03], [0, 0.03]], 20, (px, py, pz) => [x + px, y - pz, 2 + py]);
      ring(0.44, i % 2 ? C.b : C.c, -0.2);
      ring(0.29, i % 2 ? C.d : C.b, -0.24);
      ring(0.13, C.c, -0.28);
      bulb(set, b, [x, -0.42, 0.35], 0.14, { group: i % 2, bare: true });
    }
  },
  // 后台：航空箱、电子管功放、线缆盘
  crate(set, b, C, city, { tall = 3 } = {}) {
    let z = 0;
    for (let i = 0; i < tall; i++) {
      const [w, h, d] = [3.4 - (i % 2) * 0.7, 1.5 + ((i * 7) % 3) * 0.4, 2.2];
      const x = (i % 2) * 0.3;
      paint(b, set, i % 2 ? C.b2 ?? C.a : C.b).box(x - w / 2, 0, z, x + w / 2, d, z + h);
      paint(b, set, C.c);
      for (const [a, e] of [[z, z + 0.16], [z + h - 0.16, z + h], [z + h * 0.62, z + h * 0.62 + 0.1]]) b.box(x - w / 2 - 0.05, -0.07, a, x + w / 2 + 0.05, d + 0.05, e);
      for (const e of [-w / 2 - 0.04, w / 2 - 0.12]) b.box(x + e, -0.07, z, x + e + 0.16, 0.06, z + h);
      paint(b, set, C.d).box(x - 0.35, -0.12, z + h * 0.3, x + 0.35, -0.02, z + h * 0.46);
      z += h + 0.06;
    }
  },
  tubes(set, b, C) {
    paint(b, set, C.b).box(-3, 0, 0, 3, 2.6, 1.7);
    paint(b, set, C.c).box(-3.1, -0.08, 1.55, 3.1, 2.7, 1.75).box(-3.1, -0.08, 0, 3.1, 0.02, 0.18);
    for (let i = 0; i < 5; i++) paint(b, set, C.c).lathe([[0.2, 0], [0.2, 0.12], [0, 0.14]], 12, (x, y, z) => [-2 + i + x, -0.02 - z, 0.8 + y]);
    for (let i = 0; i < 4; i++) {
      const x = -2.1 + i * 1.4;
      paint(b, set, C.c).lathe([[0.5, 1.75], [0.5, 2.05], [0.42, 2.1]], 14, (p, q, z) => [x + p, 1.3 + q, z]);
      const n = set.lamps.length;
      set.lamps.push({ p: b.world([x, 1.3, 3]), r: 0.4, high: 3, i: n, s: b.at.s, right: b.at.side < 0, act: b.act, kind: 'tube', group: i % 2, red: i % 2 === 1 });
      paint(b, set, [0.3, 0, 0, 0], { cls: CLS.LAMP, s: 1, n }).lathe([[0.42, 2.1], [0.55, 2.5], [0.55, 3.5], [0.4, 3.95], [0.12, 4.1], [0, 4.3]], 16, (p, q, z) => [x + p, 1.3 + q, z]);
    }
  },
  reel(set, b, C) {
    const out = (x, y, z) => [x, y, z + 2];
    for (const y of [-0.55, 0.55]) paint(b, set, C.c).lathe([[2, 0], [2, 0.14], [0, 0.14]], 26, (x, q, z) => [x, y - z, q + 2.05]);
    for (let i = 0; i < 4; i++) paint(b, set, i % 2 ? C.a : C.b).lathe([[1.55, -0.5 + i * 0.25], [1.62, -0.38 + i * 0.25], [1.55, -0.25 + i * 0.25]], 24, (x, q, z) => out(x, z, q));
    paint(b, set, C.b).tube([[1.5, 0, 0.6], [2.4, -0.4, 0.12], [3.6, -0.2, 0.1], [4.6, 0.6, 0.1]], 0.12, 6);
  },
};
function cone(set, b, C, [x, y, z], r) {
  const out = (px, py, pz) => [x + px, y - pz, z + py];
  const move = (w) => ({ fx: [FX.PUMP, w * Math.min(1.5, r), 0, 1], hub: [0, 0, 0, -Math.PI / 2] });
  paint(b, set, C.c).lathe([[r, 0], [r, 0.16], [r * 0.9, 0.2]], 26, out);
  paint(b, set, C.d, move(0.5)).lathe([[r * 0.9, 0.14], [r * 0.82, 0.24], [r * 0.74, 0.12]], 26, out);
  paint(b, set, C.b, move(1)).lathe([[r * 0.74, 0.12], [r * 0.5, 0.02]], 26, out);
  paint(b, set, C.c, move(1)).lathe([[r * 0.5, 0.03], [r * 0.46, 0.03]], 26, out);
  paint(b, set, C.b, move(1)).lathe([[r * 0.46, 0.02], [r * 0.3, -0.06]], 26, out);
  paint(b, set, C.a, move(1)).lathe([[r * 0.3, -0.04], [r * 0.2, 0.14], [0, 0.2]], 20, out);
}

// 歪拱门和桥塔：左肩高、右肩被撞塌一截，缠着黄胶布。坐标是横向 v 和高 z
export const ARCH = [[3.3, 0], [3.2, 2.4], [3.3, 4.6], [2.95, 5.3], [2.3, 5.5], [0.4, 5.32], [-1.5, 5.1], [-2.45, 4.75], [-3.0, 3.9], [-3.42, 3.35], [-3.2, 2.7], [-3.05, 1.6], [-3.25, 0]];
// tape 单独给胶布定亮度，免得塌肩混进背景里
export function arch(set, s, C, { city = false, v = 3, k = 1, keep = 0, fx, tape = {}, r = city ? 0.42 : 0.2 } = {}) {
  const b = seat(set, s, 0, 1);
  const wob = { fx: [FX.WOBBLE, v, 0, 0], hub: [0, 0, 0, Math.PI / 2], n: keep, ...fx };
  const at = ([y, z]) => [0, y * k, z * k];
  paint(b, set, C.c, wob).tube(ARCH.map(at), r, 8);
  if (city) {
    // 桥塔是双排柱，中间拉横梁，外侧挂斜缆
    paint(b, set, C.c, wob).tube(ARCH.map(([y, z]) => [1.6, y * k, z * k]), r, 8);
    paint(b, set, C.d, wob);
    for (const i of [1, 2, 4, 6, 8, 10]) b.tube([[0, ARCH[i][0] * k, ARCH[i][1] * k], [1.6, ARCH[i][0] * k, ARCH[i][1] * k]], 0.16, 6);
    paint(b, set, C.b, wob);
    for (const e of [1, -1]) for (let j = 1; j <= 5; j++) for (const d of [1, -1]) b.tube([[0.8, e * 2.6 * k, (e > 0 ? 4.6 : 3.1) * k], [0.8 + d * j * 3.2, e * 2.1, 0.2]], 0.05, 4);
    for (const i of [2, 4, 5, 6, 8, 9]) bulb(set, b, [-0.45, ARCH[i][0] * k, ARCH[i][1] * k - 0.1], 0.2, { group: i % 2, kind: 'arch', fx: wob.fx });
  }
  // 黄黑胶布
  const [p, q] = [ARCH[7], ARCH[9]];
  for (let i = 0; i < 6; i++) {
    const f = (w) => (w < 0.5 ? [mix(p[0], ARCH[8][0], w * 2), mix(p[1], ARCH[8][1], w * 2)] : [mix(ARCH[8][0], q[0], w * 2 - 1), mix(ARCH[8][1], q[1], w * 2 - 1)]);
    const o = { ...wob, ...tape, ...(i % 2 ? { s: 0 } : {}) };
    paint(b, set, i % 2 ? INK.black : INK.yellow, o).tube([at(f(i / 6)), at(f((i + 1) / 6 + 0.01))], r * (city ? 1.75 : 1.5), 8);
    if (city) paint(b, set, i % 2 ? INK.black : INK.yellow, o).tube([f(i / 6), f((i + 1) / 6 + 0.01)].map(([y, z]) => [1.6, y * k, z * k]), r * 1.75, 8);
  }
}

// ── 填充 ──────────────────────────────────────────
// 机台里：架在胶圈桩上的塑料片、钢丝轨、远处的内壁
export function plastic(set, b, C, kind, { h = 2.4, z = 1.2 } = {}) {
  const { loop, rim } = set.shapes.boards[kind];
  for (const [x, y] of [[-0.72, 0.3], [0.72, 0.3], [0, -0.32]]) {
    paint(b, set, C.c).lathe([[0.24, 0], [0.24, z], [0.36, z]], 12, (px, py, pz) => [x * h + px, y * h + py, pz]);
    paint(b, set, C.d).lathe([[0.24, z * 0.3], [0.42, z * 0.42], [0.42, z * 0.58], [0.24, z * 0.7]], 12, (px, py, pz) => [x * h + px, y * h + py, pz]);
  }
  b.set({ ink: rim, id: set.id(), cls: CLS.SKIN, s: kind, n: 0, fx: STILL, hub: [0, 0, 0, 0] });
  b.prism(loop, z, z + 0.16, { map: (x, y, q) => [x * h, y * h, q], side: { cls: CLS.SET, s: 0 }, top: { n: LAYER.board + kind }, uv: (p) => [0.5 + p[0] / 2, 0.5 + p[1]] });
  for (const [x, y] of [[-0.72, 0.3], [0.72, 0.3], [0, -0.32]]) paint(b, set, C.c).lathe([[0.17, z + 0.16], [0.17, z + 0.34], [0, z + 0.42]], 10, (px, py, pz) => [x * h + px, y * h + py, pz]);
}
export function wire(set, C, { from, to, side = 1, v = 7, z = 3 }) {
  const line = (dv, dz) => {
    const out = [];
    for (let s = from; s <= to; s += 1) out.push(set.track.map(s, side * (v + dv + Math.sin(s * 0.13) * 0.9), z + dz + Math.sin(s * 0.09 + 1) * 0.7));
    return out;
  };
  const b = set.at((from + to) / 2, side).free();
  paint(b, set, C.c);
  const rails = [line(-0.55, 0), line(0.55, 0), line(-0.62, 0.8), line(0.62, 0.8)];
  for (const l of rails) b.tube(l, 0.085, 5);
  paint(b, set, C.d);
  for (let i = 1; i < rails[0].length - 1; i += 4) {
    const c = rails.map((l) => l[i]);
    b.tube([c[2], c[0], c[1], c[3]], 0.1, 5);
    if (i % 8 === 1) b.tube([[(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2, c[0][2]], [(c[0][0] + c[1][0]) / 2, (c[0][1] + c[1][1]) / 2, 0]], 0.13, 6);
  }
}
// 远处一排：机台内壁贴侧板画，城市是天际线
export function skyline(set, { from, to, v = 26, side = 1, C, tall = 16, gap = 0.4, layers = [0, 1, 3, 4, 5], fx = STILL }) {
  for (let s = from; s < to;) {
    const w = 4 + set.rand() * 5;
    const h = tall * (0.45 + set.rand() * 0.75);
    const b = seat(set, s + w / 2, v + set.rand() * 5, side);
    block(b, set, { w, d: 5, h, layer: LAYER.wall + layers[Math.floor(set.rand() * layers.length)], tile: 9, roof: C.b, trim: C.c, s: s | 0, fx });
    if (set.rand() < 0.35) marquee(b, set, set.pick(16), { z: h + 0.5, y: 1, h: 2.6, s: s | 0 });
    s += w + gap + set.rand() * 1.5;
  }
}
// 机台内壁：连着的一长条侧板，上沿一道压边
export function cabinet(set, { from, to, v = 20, side = 1, h = 13, C, scale = 40 }) {
  const id = set.id();
  for (let s = from; s < to; s += 2) {
    const b = set.at(s, side).free();
    const P = (x, z) => [...set.track.map(x, v * side, 0).slice(0, 2), z];
    const [p, q] = [P(s, 0), P(s + 2, 0)];
    const n = [-side * (q[1] - p[1]), side * (q[0] - p[0]), 0].map((x) => -x / Math.hypot(q[0] - p[0], q[1] - p[1]));
    const [u0, u1, w] = [s / scale, (s + 2) / scale, h / ((scale * 9) / 16)];
    b.set({ ink: INK.blue, id, cls: CLS.SKIN, s: 0, n: LAYER.panel, fx: STILL, hub: [0, 0, 0, 0] });
    b.tri(P(s, 0), P(s + 2, 0), P(s + 2, h), n, n, n, [u0, 0], [u1, 0], [u1, w]);
    b.tri(P(s, 0), P(s + 2, h), P(s, h), n, n, n, [u0, 0], [u1, w], [u0, w]);
    b.set({ ink: C.c, id: 7, cls: CLS.SET, n: 0 });
    const I = (x, z) => [...set.track.map(x, (v - 0.5) * side, 0).slice(0, 2), z];
    b.quad(I(s, h), I(s + 2, h), I(s + 2, h + 0.7), I(s, h + 0.7));
    b.quad(I(s, h), P(s, h), P(s + 2, h), I(s + 2, h));
    b.quad(I(s, h + 0.7), I(s + 2, h + 0.7), P(s + 2, h + 0.7), P(s, h + 0.7));
  }
}
// 一排低矮的机台小件：螺柱、保险丝座、线束夹
export function clutter(set, { from, to, v = 4.4, side = 1, C, gap = 3.2 }) {
  let i = 0;
  for (let s = from; s < to; s += gap, i++) {
    const b = seat(set, s, v + (i % 3) * 0.35, side);
    if (i % 3 === 0) paint(b, set, C.c).lathe([[0.34, 0], [0.34, 0.5], [0.2, 0.55], [0.2, 1.05], [0.34, 1.1], [0.34, 1.3], [0, 1.4]], 12);
    else if (i % 3 === 1) paint(b, set, C.d).box(-0.7, -0.3, 0, 0.7, 0.3, 0.45, { side: { ink: C.b } });
    else paint(b, set, C.a).lathe([[0.45, 0], [0.45, 0.4], [0.3, 0.75], [0, 0.8]], 12);
  }
}
