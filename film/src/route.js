// 台面上的球路。一段一段接起来，按帧号取球的位置：沿轨滚，在开放区里带着坡度自由滚，或者贴着拨板被扇出去。
// 挡得住球的东西都列在 solids 里。俯瞰、收尾和主歌一共用这张台面，自查拿它逐帧量球有没有穿过去。
import { Lane } from './track.js';
import { BAR, BOB, FLIPPERS, GAPS, NOSE, PARTS, RISE, TRACK, WALLS, orbit, ramp, slot } from './plan.js';
import { Rally, coast } from './rally.js';
import { clamp, mix, smooth } from './timeline.js';

const rad = (d) => (d * Math.PI) / 180;
// 两头各有一段圆角、中间匀坡
const slope = (x, [a, b], soft) => {
  const [k, l] = [clamp(x - a, 0, b - a), b - a];
  const v = 1 / (l - soft);
  return k < soft ? (v * k * k) / 2 / soft : k > l - soft ? 1 - (v * (l - k) ** 2) / 2 / soft : v * (k - soft / 2);
};
export const rise = (s) => RISE.top * (slope(s, RISE.up, RISE.soft) - slope(s, RISE.down, RISE.soft));
// 三条轨，台面整体放大 zoom 倍
export const lanes = (zoom = 1) => ({ slot: new Lane(slot, { zoom }), orbit: new Lane(orbit, { zoom }), ramp: new Lane(ramp, { zoom, rise }) });
export const part = (id, n = 0) => PARTS.filter((p) => p.id === id)[n];
export const wall = (id) => WALLS.find((w) => w.id === id);

// 拨板在某个朝向下的外形：两头两个圆，中间一段锥。返回点到外沿的距离，里面为负
export function paddle(f, deg, x, y) {
  const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  const [dx, dy] = [x - f.pivot[0], y - f.pivot[1]];
  const [u, v] = [dx * c + dy * s, Math.abs(-dx * s + dy * c)];
  const lean = (f.R - f.r) / f.long;
  const w = clamp((u - (v * lean) / Math.sqrt(1 - lean * lean)) / f.long);
  return Math.hypot(u - w * f.long, v) - mix(f.R, f.r, w);
}
const segment = (x, y, [ax, ay], [bx, by]) => {
  const [dx, dy] = [bx - ax, by - ay];
  const w = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(x - ax - w * dx, y - ay - w * dy);
};
const nearest = (x, y, line) => line.slice(1).reduce((m, p, i) => Math.min(m, segment(x, y, line[i], p)), 1e9);
const box = (p, x, y) => {
  const a = rad(p.turn ?? 0);
  const [dx, dy] = [x - p.x, y - p.y];
  const [u, v] = [Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) - p.w / 2, Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) - p.h / 2];
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0);
};
// 回收门是一根弯成 U 形的钢丝，挂在横杆上，底下那一横和球心差不多高。球顶着它掀起来，从底下过去
export const DOOR = { top: 1.25, long: 0.78, half: 0.09 };
const within = (g, x, y) => x > g.x[0] && x < g.x[1] && y > g.y[0] && y < g.y[1];
// 某条轨某一侧的红边在这一点断没断开
export const opened = (rail, side, x, y) => Object.values(GAPS).some((g) => g.rail === rail && g.side === side && within(g, x, y));

// 沿拨板朝外的方向上，速度 v 有多少
export const along = (deg, v) => v[0] * Math.cos(rad(deg)) + v[1] * Math.sin(rad(deg));

// 首触时球心在哪。beta 是球的半径，台面放大以后球在总平面上就显得小
export const touch = {
  disc: ({ x, y, r }, deg, beta = 0.5) => [x + Math.cos(rad(deg)) * (r + beta), y + Math.sin(rad(deg)) * (r + beta)],
  // 墙的第 i 段、段上比例 u 处，side 1 是走向的左侧
  wall: ({ line, w }, i, u, side, beta = 0.5) => {
    const [a, b] = [line[i], line[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = [(-(b[1] - a[1]) / l) * side, ((b[0] - a[0]) / l) * side];
    return [0, 1].map((k) => mix(a[k], b[k], u) + n[k] * (w + beta));
  },
  // 方件的正面，u 从 -1 到 1。正面朝局部 -y
  front: (p, u, beta = 0.5) => {
    const [c, s] = [Math.cos(rad(p.turn ?? 0)), Math.sin(rad(p.turn ?? 0))];
    const [a, b] = [(u * p.w) / 2, -p.h / 2 - beta];
    return [p.x + a * c - b * s, p.y + a * s + b * c];
  },
  // 贴着拨板，离转轴 d，朝向 deg。side 是球在走向的哪一侧
  flipper: (f, deg, d, side, beta = 0.5) => {
    const [c, s] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
    const lean = (f.R - f.r) / f.long;
    const k = Math.sqrt(1 - lean * lean);
    const [u, v] = [d + lean * (mix(f.R, f.r, d / f.long) + beta), (k * (mix(f.R, f.r, d / f.long) + beta)) * side];
    return [f.pivot[0] + u * c - v * s, f.pivot[1] + u * s + v * c];
  },
};

// 常用撞点的简写，返回首触时的球心
export const contacts = (zoom) => {
  const b = 0.5 / zoom;
  const disc = (id, n) => (deg) => touch.disc(part(id, n), deg, b);
  return {
    beta: b,
    // 侧针把沿着外轨滚来的球顶开，球那时还在轨道中线上
    nose: (() => { const [x, y] = NOSE.tip; const d = NOSE.r + b; const mid = orbit.find((p) => p[0] < 33 && p[1] > 15)[1]; return [x + Math.sqrt(d * d - (y - mid) ** 2), mid]; })(),
    A: disc('bumper', 0), C: disc('bumper', 1), Q: disc('bumper', 2), wheel: disc('wheel', 0), stop: disc('stop', 0), main: disc('mainpin', 0),
    skirt: (x) => [x, wall('skirt').line[0][1] + wall('skirt').w + b],
    speaker: (u) => touch.front(part('speaker'), u, b), targets: (u) => touch.front(part('targets'), u, b),
    sling: (u) => touch.wall(wall('sling'), 0, u, -1, b), inlane: (u) => touch.wall(wall('inlane'), 0, u, 1, b),
    left: (deg, d) => touch.flipper(FLIPPERS[0], deg, d, 1, b), right: (deg, d) => touch.flipper(FLIPPERS[1], deg, d, -1, b),
  };
};
// 拨板打球。球在 at 帧碰上静止的拨板，离转轴 d，随即被推走，要在 till 帧到达 to，路上带着坡度 a。
// 贴着板的时候球沿板面的法线走，来时顺着板面的速度 slide 留着。松手以后板子慢下来，球自己飞。解出松手时转过的角度和转速
// fade 越大，松手以后板子刹得越快，球往板梢滑的时候也追不上它
export function shoot(i, { at, d, to, till, a = [0, 0], drag = 0, slide = 0, zoom = 1, hold = 12, back = 9, fade = 2 }) {
  const f = FLIPPERS[i];
  const [side, sign, b] = [i ? -1 : 1, Math.sign(f.stroke), 0.5 / zoom];
  const slip = Math.sqrt(1 - ((f.R - f.r) / f.long) ** 2) * (mix(f.R, f.r, d / f.long) + b);
  let [q, w] = [20, 8];
  const on = (k) => touch.flipper(f, f.rest + sign * k, d + slip * rad(k) + (slide * k) / w, side, b);
  let v;
  for (let k = 0; k < 400; k++) {
    const free = at + q / w;
    v = coast(free, on(q), till, to, a, drag).v(free);
    const [m, n] = [on(q + 0.05), on(q - 0.05)];
    const u = [0, 1].map((j) => (m[j] - n[j]) / 0.1); // 每转一度，球走多远
    const off = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]) / rad(1);
    q = clamp(q + off * sign * 0.3, 0.5, Math.abs(f.stroke) - 1);
    w = mix(w, Math.hypot(...v) / Math.hypot(...u), 0.4);
  }
  const free = at + q / w;
  const rest = Math.abs(f.stroke) - q;
  const stop = free + (fade * rest) / w; // 减速停在行程尽头
  const turn = (t) => {
    if (t <= at) return 0;
    if (t < free) return w * (t - at);
    if (t < stop) return q + rest * (1 - (1 - (t - free) / (stop - free)) ** fade);
    return Math.abs(f.stroke) * (1 - smooth((t - stop - hold) / back));
  };
  const fly = coast(free, on(q), till, to, a, drag);
  return { i, at, free, stop, q, w, end: d + slip * rad(q) + (slide * q) / w, turn: (t) => sign * turn(t), legs: [path(at, free, (t) => on(w * (t - at))), { t0: free, t1: till, xy: fly.at, v: fly.v }] };
}
// 几次击球合成一块拨板的朝向
export const blade = (i, ...shots) => (t) => FLIPPERS[i].rest + shots.reduce((m, s) => (Math.abs(s.turn(t)) > Math.abs(m) ? s.turn(t) : m), 0);

// 一段路。t0、t1 是起止帧，at 返回总平面坐标和高度
export const run = (lane, t0, s0, t1, s1, v0, v1 = v0) => ({ t0, t1, lane, s: (t) => {
  const [n, k] = [t1 - t0, (t - t0) / (t1 - t0)];
  const [a, b] = [k * k * (3 - 2 * k), k * (1 - k)];
  return mix(s0, s1, a) + n * b * ((1 - k) * v0 - k * v1);
} });
export const roll = (t0, p0, t1, p1, { a = [0, 0], hop = 0 } = {}) => {
  const n = t1 - t0;
  const v = [0, 1].map((i) => (p1[i] - p0[i]) / n - (a[i] * n) / 2);
  return { t0, t1, hop, xy: (t) => [0, 1].map((i) => p0[i] + v[i] * (t - t0) + (a[i] * (t - t0) ** 2) / 2), v: (t) => v.map((x, i) => x + a[i] * (t - t0)) };
};
// 任意曲线，自己给位置。h 是离台面的高度
export const path = (t0, t1, xy, h) => ({ t0, t1, xy, h });
// 两头的位置和速度都给定的一段
export const curve = (t0, p0, v0, t1, p1, v1) => {
  const n = t1 - t0;
  return path(t0, t1, (t) => {
    const k = clamp((t - t0) / n);
    return [0, 1].map((i) => mix(p0[i], p1[i], k * k * (3 - 2 * k)) + n * k * (1 - k) * ((1 - k) * v0[i] - k * v1[i]));
  });
};
// 一口气滚过几条轨。list 每项 [轨, 从哪, 到哪]，warp 把时间按重音揉一下
export function glide(t0, list, t1, v0, v1, warp = (t) => t) {
  const all = list.reduce((m, [, a, b]) => m + b - a, 0);
  const go = run(null, t0, 0, t1, all, v0, v1).s;
  const u = (t) => go(warp(t));
  const legs = [];
  let [sum, from] = [0, t0];
  list.forEach(([lane, a, b], i) => {
    let [lo, hi] = [from, t1];
    if (i < list.length - 1) for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (u(m) < sum + b - a) lo = m; else hi = m; }
    const base = a - sum;
    legs.push({ t0: from, t1: hi, lane, s: (t) => base + u(t) });
    [sum, from] = [sum + b - a, hi];
  });
  return legs;
}

// 沿轨跑，路边的小拨板一下下从身后抽它。kicks 每项 [帧, 从哪一侧抽, 份量]：抽一下猛冲出去，再被阻力拖慢，顺便从这一侧荡到另一侧。
// list 和 glide 一样每项 [轨, 从哪, 到哪]，v0 是进来时的速度，全程的长短定下来以后，每一下抽多狠按份量分
export function driven(t0, list, t1, v0, kicks, { drag = 0.018, wide = 0.72, side0 = 0, side1 = 0 } = {}) {
  const all = list.reduce((m, [, a, b]) => m + b - a, 0);
  const span = (n) => (1 - Math.exp(-drag * n)) / drag;
  const at = [t0, ...kicks.map(([f]) => f), t1];
  const first = v0 * span(at[1] - t0);
  const share = kicks.map(([f, , w = 1], i) => w * span(at[i + 2] - f));
  const unit = (all - first) / share.reduce((m, x) => m + x, 0);
  const out = [v0, ...kicks.map(([, , w = 1]) => w * unit)]; // 每一段出手的速度
  const base = at.slice(0, -1).reduce((m, f, i) => [...m, m[i] + out[i] * span(at[i + 1] - f)], [0]);
  const seg = (t) => { let i = 0; while (i < out.length - 1 && at[i + 1] <= t) i++; return i; };
  const u = (t) => { const i = seg(t); return base[i] + out[i] * span(clamp(t, at[i], at[i + 1]) - at[i]); };
  const at1 = [side0, ...kicks.map(([, s]) => s * wide), side1];
  const side = (t) => { const i = seg(t); return mix(at1[i], at1[i + 1], clamp((t - at[i]) / (at[i + 1] - at[i]))); };
  const legs = [];
  let [sum, from] = [0, t0];
  list.forEach(([lane, a, b], i) => {
    let [lo, hi] = [from, t1];
    if (i < list.length - 1) for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (u(m) < sum + b - a) lo = m; else hi = m; }
    const off = a - sum;
    legs.push({ t0: from, t1: hi, lane, s: (t) => off + u(t), side });
    [sum, from] = [sum + b - a, hi];
  });
  legs.speeds = kicks.map(([f], i) => [f, out[i] * Math.exp(-drag * (at[i + 1] - at[i])), out[i + 1]]);
  legs.last = out.at(-1) * Math.exp(-drag * (t1 - at.at(-2)));
  return legs;
}
// 同上，给定每次挨抽时跑到了多远。stops 每项 [帧, 哪一侧, 从头量起的路程]，各段出手的速度由路程和帧数倒推
export function staged(t0, list, stops, t1, { drag = 0.018, ...more } = {}) {
  const all = list.reduce((m, [, a, b]) => m + b - a, 0);
  const at = [[t0, 0, 0], ...stops, [t1, 0, all]];
  const v = at.slice(1).map(([f, , run], i) => ((run - at[i][2]) * drag) / (1 - Math.exp(-drag * (f - at[i][0]))));
  return driven(t0, list, t1, v[0], stops.map(([f, side], i) => [f, side, v[i + 1]]), { drag, ...more });
}
// 开放区里的一串撞点。圆桩和直边按总平面取，受力点由 Rally 解。shot 的那几下由拨板打出去，出手由 shoot 解
export const spots = (zoom) => {
  const disc = (id, n = 0) => { const { x, y, r } = part(id, n); return { x, y, r }; };
  const flip = (i) => { const [a, b] = [0, FLIPPERS[i].long].map((d) => touch.flipper(FLIPPERS[i], FLIPPERS[i].rest, d, i ? -1 : 1, 0)); return i ? { a: b, b: a } : { a, b }; };
  const front = (id) => ({ a: touch.front(part(id), 1, 0), b: touch.front(part(id), -1, 0) });
  const line = (id, back) => { const { line: [a, b], w } = wall(id); return back ? { a: b, b: a, w } : { a, b, w }; };
  const bulbs = part('bulbs');
  return {
    A: disc('bumper', 0), C: disc('bumper', 1), Q: disc('bumper', 2), wheel: disc('wheel'), E: disc('rise', 0), P: disc('rise', 1), stop: disc('stop'), main: disc('mainpin'),
    skirt: line('skirt'), sling: line('sling', true), inlane: line('inlane'), kick: line('kick'), lip: line('lip', true), upper: line('upper'), speaker: front('speaker'), targets: front('targets'),
    bulbs: { a: [bulbs.x + bulbs.w / 2, bulbs.y - bulbs.h / 2], b: [bulbs.x - bulbs.w / 2, bulbs.y - bulbs.h / 2] }, left: flip(0), right: flip(1),
  };
};
export function field(zoom, nodes, { g = [0, 0], drag = 0.02 } = {}) {
  const shots = [[], []];
  const list = nodes.map((n) => {
    if (n.shot === undefined) return n;
    const i = n.shot;
    const o = { at: n.at, d: n.d, a: n.g ?? g, drag: n.drag ?? drag, zoom, hold: n.hold ?? 12, back: n.back ?? 14, fade: n.fade ?? 5 };
    const f = FLIPPERS[i];
    const m = { ...n, p: touch.flipper(f, f.rest, n.d, i ? -1 : 1, 0.5 / zoom) };
    m.toss = (vin, next) => {
      m.made = shoot(i, { ...o, to: next.p, till: next.at, slide: n.slide ?? along(f.rest, vin) });
      return (t) => m.made.legs[t < m.made.free ? 0 : 1].xy(t);
    };
    shots[i].push(m);
    return m;
  });
  const rally = new Rally({ nodes: list, spots: spots(zoom), g, drag, ball: 0.5 / zoom });
  return { rally, blades: shots.map((s) => s.map((m) => m.made)), legs: rally.legs.map((l) => ({ t0: l.t0, t1: l.t1, xy: l.at, v: l.v })) };
}

export class Route {
  constructor(legs, zoom = 1) {
    Object.assign(this, { legs, zoom });
    legs.forEach((l, i) => {
      if (i && Math.abs(l.t0 - legs[i - 1].t1) > 1e-6) throw new Error(`球路在 F${l.t0} 断开了`);
    });
  }
  leg(t) {
    let i = 0;
    while (i < this.legs.length - 1 && this.legs[i + 1].t0 <= t) i++;
    return this.legs[i];
  }
  // 总平面上的位置和离台面的高度
  spot(t) {
    const l = this.leg(t);
    if (l.lane) {
      const p = l.lane.map(l.s(t), l.side?.(t) ?? 0);
      return [p[0] / this.zoom, p[1] / this.zoom, p[2] + (l.hop?.(t) ?? 0)];
    }
    const k = clamp((t - l.t0) / (l.t1 - l.t0));
    return [...l.xy(t), l.h ? l.h(t) : (l.hop ?? 0) * 4 * k * (1 - k)];
  }
  // 场景里用的球：球心、行进方向、在哪条轨上
  at(t) {
    const l = this.leg(t);
    const z = this.zoom;
    if (l.lane) {
      const s = l.s(t);
      const f = l.lane.at(s);
      const go = l.s(t + 0.25) >= l.s(t - 0.25) ? 1 : -1;
      const lift = l.hop?.(t) ?? 0;
      const side = l.side?.(t) ?? 0;
      return { lane: l.lane, s, side, p: [0, 1, 2].map((i) => f.p[i] + f.U[i] * (0.5 + lift) + f.L[i] * side), f: { ...f, T: f.T.map((x) => x * go) }, lift };
    }
    const [x, y, h] = this.spot(t);
    const [a, b] = [this.spot(Math.max(l.t0, t - 0.5)), this.spot(Math.min(l.t1 - 1e-3, t + 0.5))];
    const n = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const T = n > 1e-5 ? [(b[0] - a[0]) / n, (b[1] - a[1]) / n, 0] : [1, 0, 0];
    return { lane: null, s: x * z, p: [x * z, y * z, 0.5 + h], f: { p: [x * z, y * z, h], T, L: [-T[1], T[0], 0], U: [0, 0, 1], yaw: Math.atan2(T[1], T[0]), pitch: 0 }, lift: h };
  }
}

// 挡得住球的东西。gap 是球心到表面的距离减去半径，球半径和坐标都按总平面算。z 是它占的高度，单位是真球径
// state 给出这一刻机关的位置：flip(i, t) 拨板朝向，up(id, t) 撞针露出台面多高，side(t) 侧针伸出几分，gate(t) 回收门开了几分
export function solids(zoom, state) {
  const beta = 0.5 / zoom;
  const list = [];
  const put = (name, dist, z = [0, 1.2], tag = {}) => list.push({ name, ...tag, gap: (x, y, t) => dist(x, y, t) - beta, z: typeof z === 'function' ? z : () => z });
  for (const [id, line, back] of [['slot', slot, null], ['orbit', orbit, null], ['ramp', ramp, rise]]) for (const side of [1, -1]) {
    // 红边取成一串短线，断开的地方略过。坡道的红边跟着坡走
    const e = (TRACK.half + TRACK.edge) / 2;
    const lane = new Lane(line, {});
    let s = 0;
    const pts = [];
    for (; s <= lane.length; s += 0.2) pts.push([...lane.map(s, side * e, 0).slice(0, 2), s]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [a, b] = [pts[i], pts[i + 1]];
      const c = lane.at(a[2]).p;
      if (opened(id, side, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
      const h = back ? back(a[2]) * zoom : 0;
      list.push({ name: `${{ slot: '发射槽', orbit: '外轨', ramp: '坡道' }[id]}红边`, edge: true, near: c, gap: (x, y) => (Math.abs(x - a[0]) + Math.abs(y - a[1]) > 3 ? 9 : segment(x, y, a, b) - (TRACK.edge - TRACK.half) / 2 - beta), z: () => [h - 0.12, h + 0.3] });
    }
  }
  for (const w of WALLS) put({ kick: '导轨', link: '导轨', inlane: '拨板导轨', skirt: '坡道裙板', lip: '坡道口护栏', sling: '右侧弹弓', upper: '回收槽上沿', lower: '回收槽下沿', back: '回收槽底' }[w.id], (x, y) => nearest(x, y, w.line) - w.w);
  { const w = wall('skirt'); const y = w.line[0][1]; put('裙板弹条', (x, q) => nearest(x, q, [[BAR.x - BAR.half, y], [BAR.x + BAR.half, y]]) - w.w); }
  FLIPPERS.forEach((f, i) => put(`${i ? '右' : '左'}拨板`, (x, y, t) => paddle(f, state.flip(i, t), x, y)));
  for (const p of PARTS) {
    if (p.id === 'flipper' || p.id === 'arch' || p.id === 'lamps') continue;
    if (p.flush) put(p.name, (x, y) => Math.hypot(x - p.x, y - p.y) - p.r, (t) => [-9, state.up(p.id, t, PARTS.filter((q) => q.id === p.id).indexOf(p))], { id: p.id, n: PARTS.filter((q) => q.id === p.id).indexOf(p) });
    else if (p.id === 'side') put(p.name, (x, y, t) => { const n = NOSE.at(state.side(t)); return Math.hypot(x - n[0], y - n[1]) - NOSE.r; });
    else if (p.id === 'gate') put(p.name, (x, y, t) => { const a = rad(state.gate(t)); return Math.abs(x - p.x) > p.w / 2 + beta ? 9 : Math.hypot(y - p.y + DOOR.long * Math.sin(a), 0.5 - DOOR.top + DOOR.long * Math.cos(a)) - DOOR.half; });
    else put(p.name, p.r ? (x, y) => Math.hypot(x - p.x, y - p.y) - p.r : (x, y) => box(p, x, y), undefined, { id: p.id, n: PARTS.filter((q) => q.id === p.id).indexOf(p) });
  }
  if (state.plunger) put('推杆', (x, y, t) => (Math.abs(y - 1.5) > 0.6 ? 9 : x - state.plunger(t)));
  // 倾斜摆锤。bob(t) 给它吊在多高，挨撞以后往后荡开多远
  if (state.bob) put('倾斜摆锤', (x, y, t) => Math.hypot(x - BOB.x + state.bob(t)[1], y - BOB.y) - BOB.r, (t) => [state.bob(t)[0], 40], { id: 'bob' });
  // 灯排是一盏盏凸起的灯
  const L = part('lamps');
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
    const [x0, y0] = lampSpot(L, i, j);
    list.push({ name: '灯排', gap: (x, y) => Math.hypot(x - x0, y - y0) - 0.3 - beta, z: () => [0, 0.6] });
  }
  return list;
}
export const lampSpot = (L, i, j) => [L.x + ((i - 3.5) / 7) * (L.w - 0.7), L.y + (j - 1) * 0.68];
// 球在 [from, to) 里离每样东西最近的一刻。步长八分之一帧，球一步最多走十分之一个球径，漏不掉两帧之间的穿插
export function closest(route, list, from, to, step = 0.125) {
  const best = new Map();
  for (let t = from; t < to; t += step) {
    const [x, y, h] = route.spot(t);
    for (const o of list) {
      const [lo, hi] = o.z(t);
      if (hi < h || lo > h + 1) continue;
      const g = o.gap(x, y, t) * route.zoom;
      if (!best.has(o.name) || g < best.get(o.name)[0]) best.set(o.name, [g, t]);
    }
  }
  return best;
}
// 一场戏里的每次接触：碰的是什么，球心和受力点在哪，面朝哪边
export function strikes(play) {
  const list = solids(play.zoom, play.state);
  const beta = 0.5 / play.zoom;
  return play.hits.map(([at, what]) => {
    const [x, y, h] = play.route.spot(at);
    const near = list.filter((o) => { const [lo, hi] = o.z(at); return o.name.includes(what) && hi > h && lo < h + 1; }).map((o) => [o.gap(x, y, at), o]).sort((a, b) => a[0] - b[0])[0];
    if (!near) throw new Error(`F${at} 找不到${what}`);
    const [g, o] = near;
    const e = 1e-3;
    const n = [o.gap(x + e, y, at) - o.gap(x - e, y, at), o.gap(x, y + e, at) - o.gap(x, y - e, at)].map((v) => v / 2 / e);
    const l = Math.hypot(...n) || 1;
    const N = n.map((v) => v / l);
    return { at, what, id: o.id, n: o.n, from: o, gap: g * play.zoom, normal: N, ball: [x, y, h], p: [(x - N[0] * beta) * play.zoom, (y - N[1] * beta) * play.zoom, h + 0.5] };
  });
}
