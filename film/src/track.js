// 三维红轨的中心线。knots 是 [路程, 走向角, 坡度角]，之间平滑过渡，单位 D 和度。
import { clamp, mix, smooth } from './timeline.js';

const rad = (d) => (d * Math.PI) / 180;
const STEP = 0.25;

export class Track {
  constructor(knots, { at = [0, 0, 0], s0 = knots[0][0], even = false } = {}) {
    const lean = even ? line : ease;
    this.s0 = s0;
    this.s1 = knots.at(-1)[0];
    this.pts = [];
    let p = at.slice();
    const n = Math.ceil((this.s1 - s0) / STEP);
    for (let i = 0; i <= n; i++) {
      const s = s0 + i * STEP;
      const [yaw, pitch] = lean(knots, s);
      this.pts.push([...p, yaw, pitch]);
      const [y, q] = lean(knots, s + STEP / 2);
      p = [p[0] + Math.cos(y) * Math.cos(q) * STEP, p[1] + Math.sin(y) * Math.cos(q) * STEP, p[2] + Math.sin(q) * STEP];
    }
  }
  at(s) {
    const u = clamp((s - this.s0) / STEP, 0, this.pts.length - 1.0001);
    const i = Math.floor(u);
    const [a, b] = [this.pts[i], this.pts[i + 1]];
    const v = a.map((x, k) => mix(x, b[k], u - i));
    const over = s - (this.s0 + u * STEP); // 两头沿切线延长
    const f = frame(v[3], v[4]);
    return { p: [0, 1, 2].map((k) => v[k] + f.T[k] * (Math.abs(over) > 0.01 ? over : 0)), yaw: v[3], pitch: v[4], ...f };
  }
  // 路程 s、横向 v（左正）、离轨面高 z
  map(s, v, z = 0) {
    const f = this.at(s);
    return [0, 1, 2].map((k) => f.p[k] + f.L[k] * v + f.U[k] * z);
  }
  // 给镜头用的走向，取球前后一段的平均，免得镜头跟着小弯抖
  heading(s, back = 3, ahead = 6) {
    let [y, q] = [0, 0];
    const n = 7;
    for (let i = 0; i < n; i++) {
      const f = this.at(mix(s - back, s + ahead, i / (n - 1)));
      y += f.yaw / n;
      q += f.pitch / n;
    }
    return [y, q];
  }
}
function ease(knots, s) {
  let i = 0;
  while (i < knots.length - 2 && knots[i + 1][0] < s) i++;
  const [a, b] = [knots[i], knots[i + 1]];
  const w = smooth((s - a[0]) / (b[0] - a[0]));
  return [rad(mix(a[1], b[1], w)), rad(mix(a[2] ?? 0, b[2] ?? 0, w))];
}
// 走向匀速变化，用来绕圈
function line(knots, s) {
  let i = 0;
  while (i < knots.length - 2 && knots[i + 1][0] < s) i++;
  const [a, b] = [knots[i], knots[i + 1]];
  const w = clamp((s - a[0]) / (b[0] - a[0]));
  return [rad(mix(a[1], b[1], w)), rad(mix(a[2] ?? 0, b[2] ?? 0, w))];
}
// 平面折线当中心线，closed 时首尾相接，路程可以一直往上加
export class Loop extends Track {
  constructor(line2d, closed = true) {
    super([[0, 0], [1, 0]]);
    const pts = closed ? line2d.slice(0, -1) : line2d;
    const n = pts.length;
    const at = (i) => (closed ? pts[((i % n) + n) % n] : pts[clamp(i, 0, n - 1)]);
    let [run, turn, last] = [0, 0, null];
    this.table = [];
    for (let i = 0; i < (closed ? n + 1 : n); i++) {
      const [p, q, r] = [at(i), at(i - 3), at(i + 3)];
      const a = Math.atan2(r[1] - q[1], r[0] - q[0]);
      turn = last === null ? a : turn + Math.atan2(Math.sin(a - last), Math.cos(a - last));
      last = a;
      this.table.push([run, p[0], p[1], turn]);
      const e = at(i + 1);
      run += Math.hypot(e[0] - p[0], e[1] - p[1]);
    }
    this.length = this.table.at(-1)[0];
    this.closed = closed;
  }
  at(s) {
    const T = this.table;
    const lap = this.closed ? Math.floor(s / this.length) : 0;
    const x = this.closed ? s - lap * this.length : s;
    let [a, b] = [0, T.length - 1];
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (T[m][0] <= x) a = m;
      else b = m;
    }
    const w = (x - T[a][0]) / (T[b][0] - T[a][0] || 1);
    const k = clamp(w);
    const yaw = mix(T[a][3], T[b][3], k) + lap * (T.at(-1)[3] - T[0][3]);
    const f = frame(yaw, 0);
    const over = (w - k) * (T[b][0] - T[a][0]);
    return { p: [mix(T[a][1], T[b][1], k) + f.T[0] * over, mix(T[a][2], T[b][2], k) + f.T[1] * over, 0], yaw, pitch: 0, ...f };
  }
}
// 台面上的一条轨。rise(s) 是路程 s 处离台面多高，不给就贴着台面。zoom 是整张台面放大的倍数
export class Lane extends Loop {
  constructor(line2d, { rise, zoom = 1 } = {}) {
    super(line2d.map((p) => [p[0] * zoom, p[1] * zoom]), false);
    this.rise = rise && ((s) => zoom * rise(s / zoom));
  }
  at(s) {
    const f = super.at(s);
    if (!this.rise) return f;
    const pitch = Math.atan((this.rise(s + 0.1) - this.rise(s - 0.1)) / 0.2);
    return { ...f, p: [f.p[0], f.p[1], this.rise(s)], pitch, ...frame(f.yaw, pitch) };
  }
  // 离某点最近的路程
  near(x, y) {
    let best = [1e9, 0];
    for (let i = 0; i < this.table.length - 1; i++) {
      const [[s, ax, ay], [e, bx, by]] = [this.table[i], this.table[i + 1]];
      const [dx, dy] = [bx - ax, by - ay];
      const w = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1));
      const d = Math.hypot(x - ax - w * dx, y - ay - w * dy);
      if (d < best[0]) best = [d, mix(s, e, w)];
    }
    return best[1];
  }
}
// 几条路接成一套路程，第 i 条从 i × 1000 起，红边和轨灯才知道球在哪条路上
export class Net extends Track {
  constructor(lanes) {
    super([[0, 0], [1, 0]]);
    this.lanes = lanes;
    this.list = Object.values(lanes);
  }
  which(s) { return clamp(Math.floor((s + 100) / 1000), 0, this.list.length - 1); }
  at(s) { const i = this.which(s); return this.list[i].at(s - i * 1000); }
  // 球路给出的位置换到这套路程上。不在轨上就放到很远，免得点亮不相干的红边
  ride(route, t) {
    const b = route.at(t);
    const i = b.lane ? this.list.findIndex((l) => Math.abs(l.length - b.lane.length) < 1e-6) : -1;
    return { ...b, s: i < 0 ? -900 : b.s + i * 1000, free: i < 0 };
  }
}
export function frame(yaw, pitch = 0) {
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return { T: [cy * cp, sy * cp, sp], L: [-sy, cy, 0], U: [-cy * sp, -sy * sp, cp] };
}
