// 前奏、出膛和收尾的布景、机关和灯。
import * as THREE from 'three';
import { Builder, PathField, CLS, rng, segDist } from '../geom.js';
import { END, EV, DESIGN, ROWS, clamp, mix, ramp, smooth } from '../timeline.js';
import * as P from '../path.js';
import { SHEET } from '../art.js';
import { plateFrame } from '../hits.js';

const rad = (d) => (d * Math.PI) / 180;
const GROUND = 0.18; // 台面高度，槽底为 0
const HALF = 0.78; // 槽道半宽
const EDGE = 1.0; // 红边外沿
const TOP = 0.3; // 红边顶面高度
export const ID = { GROUND: 1, TROUGH: 2, EDGE: 3 };

const INK = {
  cream: [0, 0, 0, 0],
  tint: [0.28, 0, 0, 0],
  blue: [1, 0, 0, 0],
  deep: [1, 0, 0, 0.55],
  red: [0, 1, 0, 0],
  yellow: [0, 0, 1, 0],
  black: [1, 0, 0, 1],
};

const slotDir = [Math.cos(rad(P.SLOT_DEG)), Math.sin(rad(P.SLOT_DEG))];
// 发射槽坐标：s 沿槽，n 向左上，z 向上
const slot = (s, n, z = 0) => [slotDir[0] * s - slotDir[1] * n, slotDir[1] * s + slotDir[0] * n, z];

let nextId = 10;
const newId = () => (nextId = nextId >= 240 ? 10 : nextId + 1);

export function buildLaunch(shapes) {
  nextId = 10;
  const lines = P.centreline();
  const field = new PathField(lines, { x0: -9, y0: -9, x1: 62, y1: 42, h: 0.08, reach: 5 });
  const gate = (x, y) => {
    // 撞针穿过红边的缺口，返回有符号距离，内部为负
    let m = 9;
    for (const p of P.PINS) {
      const u = [-Math.cos(rad(p.axis)), -Math.sin(rad(p.axis))];
      const d = [x - p.at[0], y - p.at[1]];
      const along = d[0] * u[0] + d[1] * u[1];
      const side = Math.abs(-d[0] * u[1] + d[1] * u[0]);
      m = Math.min(m, Math.max(side - 0.36, -along, along - 2));
    }
    return m;
  };

  const fixed = new Builder();
  const ground = new Builder();
  const casters = new Builder();
  const lamps = []; // {x, y, z, kind, s}

  // 槽底、红边、台面
  const trough = field.regions((d, x, y) => Math.min(d - HALF, gate(x, y)));
  fixed.set({ ink: INK.deep, id: ID.TROUGH, cls: CLS.TROUGH, s: 0, n: 0 });
  for (const r of trough) fixed.prism(r.outer, -0.2, 0, { holes: r.holes, side: false });
  roadMarks(fixed, field, gate);
  const band = field.regions((d, x, y) => Math.max(HALF - d, d - EDGE, -gate(x, y)));
  const withS = (l) => l.map((p) => [p[0], p[1], P.nearestTravel(p[0], p[1])]);
  for (const r of band) {
    const o = { outer: withS(r.outer), holes: r.holes.map(withS) };
    fixed.set({ ink: INK.red, id: ID.EDGE, cls: CLS.EDGE, n: 0 });
    fixed.prism(o.outer, 0, TOP, { holes: o.holes, side: { ink: [0.55, 1, 0, 0.1] } });
  }
  const [x1, y1] = [SHEET.x + SHEET.w, SHEET.y + SHEET.h];
  const rect = [[SHEET.x, SHEET.y], [x1, SHEET.y], [x1, y1], [SHEET.x, y1]];
  const hole = field.regions((d, x, y) => Math.min(d - EDGE, gate(x, y)));
  ground.set({ ink: INK.blue, id: ID.GROUND, cls: CLS.SET });
  ground.prism(rect, 0, GROUND, {
    holes: hole.map((h) => h.outer.slice().reverse()),
    side: false,
    uv: (p) => [(p[0] - SHEET.x) / SHEET.w, (p[1] - SHEET.y) / SHEET.h],
  });

  bankOfLamps(fixed, casters, lamps);
  const posts = postSpots(field);
  railLamps(fixed, lamps, field, posts);
  pinHouses(fixed, casters, shapes.pins);
  exitPosts(fixed, casters, posts, shapes.pins);
  return { fixed, ground, casters, lamps, field, pins: buildPins(shapes.pins), gear: new Gear(), chips: buildChips() };
}

// 八排灯，像一小片看台。第八排离槽最近
const BANK_GAP = 1.38;
const BANK_S = (col) => 0.42 + col * BANK_GAP;
function bankOfLamps(b, cast, lamps) {
  for (let r = 0; r < 8; r++) {
    const n = 1.62 + (7 - r) * 0.72;
    const z = GROUND + 0.1 + (7 - r) * 0.17;
    const id = newId();
    const top = { ink: r % 2 ? INK.cream : INK.tint };
    b.set({ ink: INK.red, id, cls: CLS.SET, s: 0, n: 0 });
    const loop = [slot(-0.5, n - 0.36), slot(10.75, n - 0.36), slot(10.75, n + 0.36), slot(-0.5, n + 0.36)].map((p) => [p[0], p[1]]);
    b.prism(loop, 0, z, { top });
    if (r === 0) cast.prism(loop, GROUND, z);
    for (let j = 0; j < 8; j++) {
      const s = BANK_S(j);
      const c = slot(s, n, z);
      const i = lamps.length;
      lamps.push({ x: c[0], y: c[1], z: z + 0.16, kind: 'bank', row: r, col: j, s, i });
      bulb(b, c, 0.19, i);
    }
  }
}

function bulb(b, [x, y, z], r, index, cls = CLS.LAMP) {
  const at = (px, py, pz) => [x + px, y + py, z + pz];
  b.set({ ink: INK.deep, id: newId(), cls, s: 0, n: index });
  b.lathe([[r * 1.35, 0], [r * 1.35, r * 0.35], [r * 0.95, r * 0.5]], 14, at);
  b.set({ ink: [0.5, 0, 0, 0.2], id: newId(), cls, s: 1, n: index });
  const dome = [];
  for (let k = 0; k <= 6; k++) {
    const a = rad(-20 + (110 * k) / 6);
    dome.push([Math.max(r * Math.cos(a), 0), r * 0.9 + r * Math.sin(a)]);
  }
  dome[dome.length - 1][0] = 0;
  b.lathe(dome, 14, at);
}

// 槽底印的箭头，间距大于每帧位移的两倍，追拍时看得出快慢
function roadMarks(b, field, gate) {
  const total = P.ROUTE.at(-1)[2];
  for (let s = 1.9; s < total; s += 1.7) {
    const [x, y, dx, dy] = along(s);
    const M = (u, v) => [x + dx * u - dy * v, y + dy * u + dx * v];
    for (const side of [1, -1]) {
      const q = [[-0.3, 0.5], [-0.06, 0.5], [0.3, 0], [0.06, 0]].map(([u, v]) => M(u, v * side));
      const loop = side > 0 ? q.slice().reverse() : q;
      if (loop.some((p) => field.at(...p) > HALF - 0.06 || gate(...p) < 0)) continue;
      b.set({ ink: INK.blue, id: ID.TROUGH, cls: CLS.TROUGH, s, n: 1 });
      b.prism(loop, 0, 0.012, { side: false });
    }
  }
}

function along(s) {
  const R = P.ROUTE;
  let i = 0;
  while (i < R.length - 2 && R[i + 1][2] < s) i++;
  const [ax, ay, as] = R[i];
  const [bx, by, bs] = R[i + 1];
  const w = clamp((s - as) / (bs - as));
  const l = Math.hypot(bx - ax, by - ay) || 1;
  return [mix(ax, bx, w), mix(ay, by, w), (bx - ax) / l, (by - ay) / l];
}

// 红边两侧的小灯，间距大于每帧位移的两倍
function railLamps(b, lamps, field, posts) {
  const total = P.ROUTE.at(-1)[2];
  for (const side of [1, -1]) {
    for (let s = 11.6; s < total - 2; s += 1.5) {
      const [x, y, dx, dy] = along(s + (side > 0 ? 0 : 0.75));
      const p = [x - dy * side * 1.42, y + dx * side * 1.42, GROUND];
      const d = field.at(p[0], p[1]);
      if (d < 1.34) continue;
      if (P.PINS.some((q) => {
        const u = [-Math.cos(rad(q.axis)), -Math.sin(rad(q.axis))];
        return segDist(p[0], p[1], q.at[0], q.at[1], q.at[0] + u[0] * 5, q.at[1] + u[1] * 5) < 0.95;
      })) continue;
      if (lamps.some((l) => Math.hypot(l.x - p[0], l.y - p[1]) < 0.7)) continue;
      if (posts.some((q) => Math.hypot(q.at[0] - p[0], q.at[1] - p[1]) < 0.85)) continue;
      const i = lamps.length;
      lamps.push({ x: p[0], y: p[1], z: GROUND + 0.12, kind: 'rail', s });
      bulb(b, p, 0.13, i, CLS.RAIL);
    }
  }
}

// 撞针三款，外形和面漆取自 assets/2d/look。针帽宽 0.55 D，针座放大到手机上也看得清
const HEAD_W = 0.55;
const BASE_UP = 2.1;
const SHAFT_W = 1.35;
const spanY = (loop) => Math.max(...loop.map((p) => p[1])) - Math.min(...loop.map((p) => p[1]));
// 第一块挤出成实体，其余色块一层层贴在顶面，共用一个勾线编号，中间不描边
function paintPart(b, part, at, z0, z1, style, cast) {
  const [body, ...paint] = part;
  const id = newId();
  const loop = body.loop.map(at);
  b.set({ ink: body.ink, id, ...style });
  b.prism(loop, z0, z1);
  if (cast) cast.prism(loop, z0, z1);
  paint.forEach((q, i) => {
    b.set({ ink: q.ink, id, ...style });
    b.prism(q.loop.map(at), z1, z1 + 0.004 * (i + 1), { side: false });
  });
}
const pinFrame = (p) => {
  const a = rad(p.axis);
  const [ux, uy] = [Math.cos(a), Math.sin(a)];
  return ([x, y]) => [p.at[0] + ux * (x - 0.5) - uy * y, p.at[1] + uy * (x - 0.5) + ux * y];
};
// 针座固定在红边外，套筒口离首触面 2.05 D
function pinHouses(b, cast, pins) {
  P.PINS.forEach((p, i) => {
    const M = pinFrame(p);
    const k = (HEAD_W / spanY(pins[i].head[0].loop)) * BASE_UP;
    const mouth = Math.max(...pins[i].base[0].loop.map((q) => q[0]));
    paintPart(b, pins[i].base, ([x, y]) => M([(x - mouth) * k - 2.05, y * k]), GROUND, 0.92, { cls: CLS.PIN, s: 0, n: i }, cast);
  });
}
function buildPins(pins) {
  return P.PINS.map((p, i) => {
    const b = new Builder();
    const { head, shaft } = pins[i];
    const k = HEAD_W / spanY(head[0].loop);
    const [neck, tail] = [Math.max(...shaft[0].loop.map((q) => q[0])), Math.min(...shaft[0].loop.map((q) => q[0]))];
    // 杆长按机关行程定，从针帽里面一直伸进针座
    const long = (4.1 + neck * k) / (neck - tail);
    paintPart(b, shaft, ([x, y]) => [neck * k + (x - neck) * long, y * k * SHAFT_W], 0.22, 0.56, { cls: CLS.PIN, s: 0, n: i });
    paintPart(b, head, ([x, y]) => [x * k, y * k], 0.2, 0.64, { cls: CLS.PIN, s: 0.35, n: i });
    return b;
  });
}

// 第三枚针以后的撞针走廊，三款针帽轮着用。同侧间隔 5.2 D，再密的话追拍时每秒掠过的次数就太多
const EXIT_DIR = [Math.cos(rad(P.EXIT_DEG)), Math.sin(rad(P.EXIT_DEG))];
function postSpots(field) {
  const out = [];
  for (let k = 0; k < 6; k++) for (const side of [1, -1]) {
    const s = 3.6 + k * 5.2 + (side > 0 ? 0 : 2.6);
    const at = [P.C[0] + EXIT_DIR[0] * s - EXIT_DIR[1] * side * 1.55, P.C[1] + EXIT_DIR[1] * s + EXIT_DIR[0] * side * 1.55];
    if (field.at(...at) >= 1.5) out.push({ at, side, kind: (k * 2 + (side > 0 ? 0 : 1)) % 3 });
  }
  return out;
}
function exitPosts(b, cast, posts, pins) {
  const [ux, uy] = EXIT_DIR;
  for (const { at: c, side, kind } of posts) {
    // 针尖朝轨道
    const M = ([x, y]) => [c[0] + side * (uy * x + ux * y), c[1] + side * (uy * y - ux * x)];
    const { head, base } = pins[kind];
    const w = 0.78 / spanY(head[0].loop);
    const mouth = Math.max(...base[0].loop.map((q) => q[0]));
    paintPart(b, base, ([x, y]) => M([(x - mouth) * w * 1.7 - 0.3, y * w * 1.7]), GROUND, 0.85, { cls: CLS.SET, s: 0, n: 0 }, cast);
    paintPart(b, head, ([x, y]) => M([x * w, y * w]), 0.22, 0.64, { cls: CLS.SET, s: 0, n: 0 });
  }
}

// 弹簧、皮碗、棘轮和槽口弹片，每帧按位置重建
class Gear {
  build(t) {
    const b = new Builder();
    const cup = P.cupAt(t) - 0.5;
    const gear = { cls: CLS.GEAR, s: 0, n: 0 };
    // 皮碗
    b.set({ ink: INK.red, id: 241, ...gear });
    const ax = (x, y, z) => {
      const c = slot(cup, 0, 0.5);
      const v = [slotDir[0] * z - slotDir[1] * x, slotDir[1] * z + slotDir[0] * x, y];
      return [c[0] + v[0], c[1] + v[1], c[2] + v[2]];
    };
    b.lathe([[0.0, -0.42], [0.2, -0.42], [0.24, -0.2], [0.42, -0.06], [0.45, 0.12], [0.36, 0.16], [0.3, 0.02], [0, -0.04]], 20, ax);
    // 弹簧
    const from = -5.2;
    const to = cup - 0.34;
    const turns = 10;
    const line = [];
    for (let i = 0; i <= turns * 18; i++) {
      const w = i / (turns * 18);
      const a = w * turns * Math.PI * 2;
      const s = mix(from, to, w);
      const p = slot(s, Math.cos(a) * 0.4, 0.5 + Math.sin(a) * 0.4);
      line.push(p);
    }
    b.set({ ink: INK.cream, id: 242 }).tube(line, 0.072, 7);
    b.set({ ink: INK.blue, id: 243 }).tube([slot(from - 1, 0, 0.5), slot(cup - 0.36, 0, 0.5)], 0.12, 10);
    // 棘条随弹簧座走，齿距等于一格
    const rack = [];
    const r0 = cup - 0.25;
    const teeth = 16;
    for (let i = 0; i < teeth; i++) {
      const s = r0 - i * 0.26;
      rack.push([s, -1.36], [s - 0.02, -1.62], [s - 0.24, -1.36]);
    }
    const loop = [...rack, [r0 - teeth * 0.26, -1.12], [r0, -1.12]].map(([s, n]) => slot(s, n).slice(0, 2));
    b.set({ ink: INK.cream, id: 244 });
    const area = loop.reduce((m, p, i) => m + p[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * p[1], 0);
    b.prism(area > 0 ? loop : loop.slice().reverse(), GROUND + 0.02, GROUND + 0.3);
    // 卡爪
    const k1 = t - (ROWS.findLast((r) => r[0] <= t)?.[0] ?? -99);
    const k2 = t - EV.RELEASE;
    let lift = k1 >= 1 && k1 < 4 ? 0.2 * Math.sin((k1 / 4) * Math.PI) : 0;
    if (k2 >= 1) lift = 0.55 * ramp(k2, 0, 3);
    if (t >= DESIGN.BACK) lift = t > EV.CUP ? 0.2 * Math.abs(Math.sin((t - EV.CUP) * 0.9)) * Math.exp((EV.CUP - t) / 5) : 0;
    const c = [-1.5, -2.35];
    const rot = (x, y) => {
      const a = -lift;
      return slot(c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a)).slice(0, 2);
    };
    b.set({ ink: INK.red, id: 245 });
    b.prism([[-1.35, 0.6], [-0.2, -0.24], [0.24, -0.2], [0.24, 0.2], [-0.15, 0.24], [-1.1, 0.78]].map(([x, y]) => rot(x, y)), GROUND + 0.04, GROUND + 0.34);
    b.set({ ink: INK.blue, id: 246 });
    const pv = slot(c[0], c[1], GROUND + 0.34);
    b.lathe([[0.13, 0], [0.13, 0.07], [0, 0.1]], 12, (x, y, z) => [pv[0] + x, pv[1] + y, pv[2] + z]);
    // 槽口弹片：球压上第一枚针后在身后合上
    const [hinge, tip] = P.flapAt(t);
    const w = [(hinge[1] - tip[1]) * 0.022, (tip[0] - hinge[0]) * 0.022];
    const leaf = [[hinge, -1], [tip, -1], [tip, 1], [hinge, 1]].map(([q, k]) => [q[0] + w[0] * k, q[1] + w[1] * k]);
    b.set({ ink: INK.cream, id: 247 }).prism(leaf, 0.04, 0.5);
    b.set({ ink: INK.blue, id: 248 });
    b.lathe([[0.15, 0], [0.15, 0.26], [0, 0.3]], 12, (x, y, z) => [hinge[0] + x, hinge[1] + y, TOP + z]);
    return b;
  }
}

// 碎屑，只往红边外飞
function buildChips() {
  const r = rng(77);
  const chips = [];
  const burst = (at, count, out, power, from) => {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(out[1], out[0]) + (r() - 0.5) * 2.5;
      const v = power * (0.4 + r() * 0.8);
      chips.push({
        t0: at + 1, x: from[0] + (r() - 0.5) * 0.9, y: from[1] + (r() - 0.5) * 0.3, z: 0.5,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 0.05 + r() * 0.13, size: 0.07 + r() * 0.15,
        spin: (r() - 0.5) * 0.9, ink: [INK.red, INK.cream, INK.yellow, INK.red][i % 4], life: 26 + r() * 22, a: r() * 6,
      });
    }
  };
  const off = (p, d) => [p.at[0] - Math.cos(rad(p.axis)) * d, p.at[1] - Math.sin(rad(p.axis)) * d];
  burst(EV.HIT1, 9, [0.82, 0.57], 0.11, off(P.PINS[0], 1.5));
  burst(EV.HIT2, 46, [0.1, -1], 0.24, off(P.PINS[1], 1.5));
  burst(EV.HIT3, 18, [0.1, -1], 0.15, off(P.PINS[2], 1.5));
  return chips;
}
// 朝镜头的星形。相机正对上坡，画面右固定是 +x，画面上只随俯角变
const facing = (pitch) => {
  const [c, s] = [Math.cos(pitch), Math.sin(pitch)];
  return (o, pts, lift) => pts.map(([x, y]) => [o[0] + x, o[1] + y * s - c * lift, o[2] + y * c + s * lift]);
};
const fan = (b, c, pts) => pts.forEach((p, i) => b.tri(c, p, pts[(i + 1) % pts.length]));
const spikes = (n, R, k, a0) => Array.from({ length: n * 2 }, (_, i) => {
  const a = a0 + (i / (n * 2)) * Math.PI * 2;
  const r = (i % 2 ? k : 1) * (Array.isArray(R) ? R[i % R.length] : R);
  return [Math.cos(a) * r, Math.sin(a) * r];
});

// 新灯亮起时的四角星芒，八帧收完
const GLINT = [1.1, 1.9, 1.75, 1.45, 1.1, 0.78, 0.5, 0.25];
function glints(b, lamps, t, face) {
  for (const l of lamps) {
    if (l.kind !== 'bank') continue;
    const k = t - ROWS[l.row][l.col];
    if (k < 0 || k >= GLINT.length || t > EV.RELEASE) continue;
    const R = GLINT[k] * (l.row === 7 && l.col === 7 ? 1.5 : Math.min(1, 0.52 + 0.08 * l.row));
    const c = [l.x, l.y, l.z + 0.1];
    const turn = k * 0.05;
    const star = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = turn + (i * Math.PI) / 4;
      const r = i % 2 ? R * 0.2 : i % 4 ? R * 1.15 : R * 0.82;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
    b.set({ ink: INK.yellow, id: 236, cls: CLS.CHIP, s: 0, n: 0 });
    fan(b, face(c, [[0, 0]], 0.5)[0], face(c, star, 0.5));
    b.set({ ink: INK.cream, id: 237 });
    fan(b, face(c, [[0, 0]], 0.6)[0], face(c, star.map(([x, y]) => [x * 0.55, y * 0.55]), 0.6));
  }
}

// 撞点的爆花，平躺在红边、撞针和球的下面。首触当帧没有，后一帧才炸开
const BURST = [0.8, 1, 1, 0.94, 0.8, 0.6, 0.38, 0.18];
function bursts(b, t) {
  for (const [i, size] of [[0, 1.75], [1, 2.9], [2, 2.1]]) {
    const p = P.PINS[i];
    const k = t - p.hit - 1;
    if (k < 0 || k >= BURST.length) continue;
    const r = rng(500 + i * 40 + (k >> 1));
    const u = [Math.cos(rad(p.axis)), Math.sin(rad(p.axis))];
    const c = [p.at[0] - u[0] * 0.5, p.at[1] - u[1] * 0.5];
    const n = 13;
    const R = Array.from({ length: n * 2 }, () => size * BURST[k] * (0.72 + r() * 0.5));
    const a0 = r() * 6;
    const lay = (scale, z, ink, id) => {
      b.set({ ink, id, cls: CLS.BURST, s: ink === INK.cream ? 1 : 0, n: 0 });
      const pts = spikes(n, R, 0.56, a0).map(([x, y]) => [c[0] + x * scale, c[1] + (y * scale) / Math.sin(rad(55)), z]);
      fan(b, [c[0], c[1], z], pts);
    };
    // 压着台面和槽底，垫在红边下面
    lay(1, TOP - 0.015, INK.red, 238);
    lay(0.8, TOP - 0.01, INK.yellow, 239);
    lay(0.5, TOP - 0.005, INK.cream, 240);
  }
}

export function sparkMesh({ chips, lamps }, t, pitch) {
  const b = new Builder();
  glints(b, lamps, t, facing(pitch));
  bursts(b, t);
  // 墨版两帧里碎屑还挤成一团，等颜色回来再画
  if (plateFrame(t)) return b;
  chips.forEach((c, i) => {
    const k = t - c.t0;
    if (k < 0 || k > c.life) return;
    const drag = (1 - Math.exp(-k * 0.075)) / 0.075;
    const x = c.x + c.vx * drag;
    const y = c.y + c.vy * drag;
    const z = Math.max(c.z + c.vz * k - 0.0055 * k * k, GROUND + 0.05);
    const a = c.a + c.spin * Math.min(k, 30);
    const s = c.size * (k > c.life - 8 ? (c.life - k) / 8 : 1);
    const tilt = Math.cos(a * 1.7);
    b.set({ ink: c.ink, id: 200 + (i % 40), cls: CLS.CHIP, s: 0, n: 0 });
    const q = [0, 2.2, 3.9].map((o) => [x + Math.cos(a + o) * s, y + Math.sin(a + o) * s * (0.4 + 0.6 * Math.abs(tilt)), z + Math.sin(a + o) * s * tilt * 0.7]);
    b.tri(q[0], q[1], q[2], [0, 0, 1], [0, 0, 1], [0, 0, 1]);
  });
  return b;
}

// 64 下拨弦：帧号、排、列
const PLUCKS = ROWS.flatMap((r, i) => r.map((f, j) => [f, i, j]));
const ROW8 = ROWS[7];
// 机台整体的底光。前奏每咬一格亮一档，断电以后只剩一点
const wakeAt = (t) => {
  if (t >= DESIGN.BACK) return 0.3 * (1 - smooth((t - EV.CUP) / 60));
  let v = 0;
  for (let i = 0; i < 7; i++) v += (i ? 0.13 : 0.22) * smooth((t - ROWS[i][0]) / 10);
  return Math.min(v, 1);
};
// 收尾的灯：球经过一盏亮一盏，倒滚回来再一盏盏灭掉。开场第一盏一直亮到 F17555
function endLight(t, l) {
  const fade = t < EV.OUT ? 1 : Math.exp(-(t - EV.OUT) / 5);
  if (l.kind !== 'bank') return 0;
  if (l.row === 0 && l.col === 0) return (0.9 + 0.35 * (t > EV.CUP ? Math.exp((EV.CUP - t) / 9) : 0)) * fade * (t > END - 8 ? 0 : 1);
  if (l.row < 7) return 0;
  const [up, down] = P.passes(l.s);
  if (up === down || t < up) return 0;
  return t < down ? 0.95 + 0.35 * Math.exp((up - t) / 6) : Math.exp((down - t) / 7);
}

// 每帧的灯。返回所有灯的亮度，以及红边和机关的亮度
export function lightsAt(t, lamps) {
  const sBall = P.travelAt(t);
  const last = PLUCKS.findLast(([f]) => f <= t)?.[0] ?? -99;
  const wake = wakeAt(t);
  if (t >= DESIGN.BACK) {
    return { fuse: [-9, 0.62, 0], dim: 0.1 * wake, wake, lamps: Float32Array.from({ length: 256 }, (_, i) => (lamps[i] ? endLight(t, lamps[i]) : 0)), waves: [], edge: 0.3 * wake, front: 40, sBall, pin: [0.03, 0.03, 0.03], gear: wake * 0.9 };
  }
  const out = new Float32Array(256);
  const after = t - EV.RELEASE;
  lamps.forEach((l, i) => {
    let v = 0;
    if (l.kind === 'bank') {
      const lit = (at, hold) => (t < at ? 0 : t < hold ? 1 + 0.35 * Math.exp(-(t - last) / 5) : Math.max(0.16, Math.exp(-(t - hold) / 16)));
      const on = ROWS[l.row][l.col];
      if (l.row === 7) v = lit(on, EV.RELEASE);
      else if (l.row === 6) v = lit(on, EV.LAST_ROW);
      else if (t >= on) {
        // 亮满一排，下一排开始时落到三成多。第七排再把它们一列一列收暗，好让最后一排跳出来
        const [next, off] = [ROWS[l.row + 1][0], ROWS[6][l.col]];
        const low = 0.05 + 0.02 * l.row;
        v = t < next ? 1 + 0.35 * Math.exp(-(t - on) / 5) : low + 0.3 + (0.7 - low) * Math.exp(-(t - next) / 16);
        if (t >= off) v = low + (v - low) * Math.exp(-(t - off) / 5);
      } else if (l.i === 0 && t >= EV.FIRST) v = 0.16 * smooth((t - EV.FIRST) / 5);
      // 咬一格，已经亮着的几排从球旁往槽口涌一道光
      ROWS.forEach((r, i) => {
        const k = t - r[0];
        if (i < 1 || i > 6 || l.row >= i || k < 1 || k > 30) return;
        const d = l.s - k * 0.62 + (i - l.row) * 0.3;
        v = Math.max(v, (0.5 + 0.09 * i) * Math.exp(-(d * d) / 3));
      });
      // 每拨一下，同一列的灯从新亮的那盏往看台高处扫一道
      for (const [f, row, col] of PLUCKS) {
        const k = t - f - (row - l.row) * 0.9;
        if (l.col === col && l.row <= row && k >= 0 && after < 1) v = Math.max(v, (1 - (row - l.row) * 0.08) * Math.exp(-k / 6));
      }
      if (after >= 1) {
        // 弹簧放开，亮光从球旁沿八排追到槽口
        const front = after * 0.62 - (7 - l.row) * 0.55;
        const d = front - l.s;
        v = Math.max(v * (l.row === 7 ? 0.7 : 1), d > 0 ? 1.15 * Math.exp(-d / 5.5) : 0, l.row === 7 ? 0.22 : 0.06);
        const k = t - EV.HIT1;
        if (k >= 1) v = Math.max(0.05, k < 4 ? 1.2 : 1.2 * Math.exp(-(k - 3) / (3.5 + (l.s / 11) * 4)));
      }
    } else {
      v = after < 1 ? 0 : 0.1;
      const lead = l.s - sBall;
      if (after >= 1 && lead > -2 && lead < 8) v = Math.max(v, lead < 1 ? 0.55 * (1 + lead / 3) : 1 - (lead - 1) / 8);
      // 撞击后的灯浪沿红轨跑到球前面
      for (const [f, s0, gain] of [[EV.HIT1, 11, 0.8], [EV.HIT2, P.S_B, 1.2], [EV.HIT3, P.S_C, 0.9]]) {
        const k = t - f;
        if (k < 1 || k > 34) continue;
        const d = Math.abs(l.s - s0) - k * 1.15;
        v = Math.max(v, gain * Math.exp(-(d * d) / 5) * (1 - k / 40));
      }
      // 第三枚针启动，灯从它那里往两头亮出去
      const arm = t - EV.PIN3;
      if (arm >= 1 && arm < 30) { const d = Math.abs(l.s - P.S_C) - arm * 1.5; v = Math.max(v, 1.2 * Math.exp(-(d * d) / 7) * (1 - arm / 34)); }
      // F1905 灯往回扫
      const k = t - EV.SWEEP;
      if (k >= 0 && k < 26) {
        const d = l.s - (mix(P.S_B + 19, P.S_B - 2, k / 25));
        v = Math.max(v, 1.15 * Math.exp(-(d * d) / 4));
      }
    }
    out[i] = Math.min(v, 1.25);
  });
  // 红边上的亮度波，和小灯同一套相位
  const waves = [];
  for (const [f, s0, gain] of [[EV.HIT1, 11, 0.7], [EV.HIT2, P.S_B, 1.1], [EV.HIT3, P.S_C, 0.8]]) {
    const k = t - f;
    if (k >= 1 && k <= 34) for (const d of [1, -1]) waves.push([s0 + d * k * 1.15, 1.9, gain * (1 - k / 40)]);
  }
  const edge = after < 1 ? 0 : 0.62;
  // 第八排每亮一盏，槽道的红边跟着往槽口亮一截
  const step = ROW8.filter((f) => f <= t).length;
  const fuse = [step ? mix(BANK_S(step - 1), BANK_S(step), clamp((t - ROW8[step - 1] + 1) / 3)) - BANK_GAP / 2 : -9, 0.62, Math.exp(-(t - last) / 7) * (after < 1 ? 1 : 0)];
  const pin = [0, 1, 2].map((i) => {
    const p = P.PINS[i];
    const rise = t <= p.start ? 0.1 : clamp(0.1 + (t - p.start) / 4);
    const back = i === 0 ? 1880 : i === 1 ? EV.SWEEP + 4 : EV.HIT3 + 44;
    return (t < back ? rise : Math.max(0.12, 1 - (t - back) / 14)) * wake;
  });
  return { fuse, dim: 0.13 * wake, wake, lamps: out, waves: waves.slice(0, 4), edge, front: after < 1 ? -99 : after * 3.2, sBall, pin, gear: wake * (t < EV.RELEASE ? 0.62 : 0.85) };
}
