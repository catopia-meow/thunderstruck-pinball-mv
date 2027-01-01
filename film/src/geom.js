// 几何工具：带油墨属性的合并网格，和由中心线距离场生成槽道轮廓。
import * as THREE from 'three';

export const rng = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// 光照类别，着色器按它决定哪一盏灯照亮这个面
export const CLS = { SET: 0, TROUGH: 1, EDGE: 2, PIN: 3, LAMP: 4, RAIL: 5, GEAR: 6, SIGN: 7, CHIP: 8, BURST: 9, GROUND: 10, CROWD: 11, MECH: 3, SKIN: 7 };

// 布景动作，世界着色器按它摆动零件
export const FX = { NONE: 0, FLIP: 1, PUMP: 2, DROP: 3, RISE: 4, WOBBLE: 5, SWING: 6, SLIDE: 7, HOP: 8, SPIN: 9, POP: 10, GROW: 11, LIFT: 12, SHOW: 13, SINK: 14, TURN: 15, PUSH: 16 };

export class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.ink = []; // 蓝、红、黄、墨线色，0 到 1 的网点覆盖率
    this.par = []; // 勾线编号、光照类别、沿轨路程或相位、序号
    this.uv = [];
    this.fx = []; // 动作种类、两个参数、随低鼓下蹲的份量
    this.hub = []; // 动作的转轴位置和朝向
    this.frame = null; // 当前零件的坐标架，局部坐标由它放进世界
    this.style = { ink: [0, 0, 0, 0], id: 1, cls: 0, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] };
  }
  // 之后画的东西都以 o 为原点，x、y、z 三轴为 X、Y、Z，整体放大 k 倍
  place(o, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], k = 1) {
    this.frame = { o, X, Y, Z, k, yaw: Math.atan2(X[1], X[0]) };
    return this;
  }
  free() {
    this.frame = null;
    return this;
  }
  world(p) {
    const f = this.frame;
    if (!f) return p;
    const [x, y, z] = [p[0] * f.k, p[1] * f.k, p[2] * f.k];
    const q = [0, 1, 2].map((i) => f.o[i] + f.X[i] * x + f.Y[i] * y + f.Z[i] * z);
    if (p[3] !== undefined) q[3] = p[3];
    return q;
  }
  set(style) {
    Object.assign(this.style, style);
    return this;
  }
  tri(a, b, c, na, nb, nc, ua, ub, uc) {
    const { ink, id, cls, s, n, fx, hub } = this.style;
    const f = this.frame;
    if (f) {
      const spin = (v) => v && [0, 1, 2].map((i) => f.X[i] * v[0] + f.Y[i] * v[1] + f.Z[i] * v[2]);
      [a, b, c, na, nb, nc] = [this.world(a), this.world(b), this.world(c), spin(na), spin(nb), spin(nc)];
    }
    const pivot = f ? [...this.world(hub.slice(0, 3)), hub[3] + f.yaw] : hub;
    if (!na) {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...w) || 1;
      na = nb = nc = w.map((x) => x / l);
    }
    for (const [p, q, t] of [[a, na, ua], [b, nb, ub], [c, nc, uc]]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nor.push(...q);
      this.ink.push(...ink);
      this.par.push(id, cls, p[3] ?? s, n);
      this.fx.push(...fx);
      this.hub.push(...pivot);
      this.uv.push(...(t ?? [-1, -1]));
    }
  }
  quad(a, b, c, d, ...rest) {
    if (rest.length) {
      const [na, nb, nc, nd] = rest;
      this.tri(a, b, c, na, nb, nc);
      this.tri(a, c, d, na, nc, nd);
    } else {
      this.tri(a, b, c);
      this.tri(a, c, d);
    }
  }
  // 平面多边形拉伸。loop 为逆时针外轮廓，holes 为内孔
  prism(loop, z0, z1, { holes = [], top, side, bottom = false, map, uv } = {}) {
    const P = map ?? ((x, y, z) => [x, y, z]);
    const all = [loop, ...holes];
    const flat = all.flat();
    const faces = THREE.ShapeUtils.triangulateShape(
      loop.map((p) => new THREE.Vector2(p[0], p[1])),
      holes.map((h) => h.map((p) => new THREE.Vector2(p[0], p[1]))),
    );
    const keep = { ...this.style, ink: this.style.ink };
    if (top) this.set(top);
    for (const [i, j, k] of faces) {
      const [a, b, c] = [flat[i], flat[j], flat[k]];
      const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      const [p, q, r] = area > 0 ? [a, b, c] : [a, c, b];
      const t = uv ? [uv(p), uv(q), uv(r)] : [];
      const v = (o) => {
        const w = P(o[0], o[1], z1);
        if (o[2] !== undefined) w[3] = o[2];
        return w;
      };
      this.tri(v(p), v(q), v(r), undefined, undefined, undefined, ...t);
      if (bottom) this.tri(P(p[0], p[1], z0), P(r[0], r[1], z0), P(q[0], q[1], z0));
    }
    this.set(keep);
    if (side !== false) {
      if (side) this.set(side);
      for (const l of all) {
        for (let i = 0; i < l.length; i++) {
          const a = l[i];
          const b = l[(i + 1) % l.length];
          const tag = (w, o) => (o[2] !== undefined ? ((w[3] = o[2]), w) : w);
          this.quad(tag(P(a[0], a[1], z0), a), tag(P(b[0], b[1], z0), b), tag(P(b[0], b[1], z1), b), tag(P(a[0], a[1], z1), a));
        }
      }
      this.set(keep);
    }
    return this;
  }
  box(x0, y0, z0, x1, y1, z1, opt = {}) {
    return this.prism([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1, opt);
  }
  // 绕 z 轴旋转体，profile 为 [半径, 高度] 由下到上
  lathe(profile, seg = 20, map) {
    const P = map ?? ((x, y, z) => [x, y, z]);
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, z0] = profile[i];
      const [r1, z1] = profile[i + 1];
      const sl = Math.hypot(r1 - r0, z1 - z0) || 1;
      const nr = (z1 - z0) / sl;
      const nz = (r0 - r1) / sl;
      for (let j = 0; j < seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const b = ((j + 1) / seg) * Math.PI * 2;
        const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
        const o = P(0, 0, 0);
        const N = (c, s) => {
          const q = P(c * nr, s * nr, nz);
          return [q[0] - o[0], q[1] - o[1], q[2] - o[2]];
        };
        const [p0, p1, p2, p3] = [P(r0 * ca, r0 * sa, z0), P(r0 * cb, r0 * sb, z0), P(r1 * cb, r1 * sb, z1), P(r1 * ca, r1 * sa, z1)];
        const [n0, n1] = [N(ca, sa), N(cb, sb)];
        if (r0 > 1e-6) this.tri(p0, p1, p2, n0, n1, n1);
        if (r1 > 1e-6) this.tri(p0, p2, p3, n0, n1, n0);
      }
    }
    return this;
  }
  // 沿折线的圆管
  tube(line, radius, seg = 8) {
    const V = (p) => new THREE.Vector3(...p);
    const pts = line.map(V);
    let ref = new THREE.Vector3(0, 0, 1);
    const rings = pts.map((p, i) => {
      const t = pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)]).normalize();
      if (Math.abs(t.dot(ref)) > 0.95) ref = new THREE.Vector3(1, 0, 0);
      const u = ref.clone().cross(t).normalize();
      const w = t.clone().cross(u);
      return Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2;
        const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
        return [p.clone().addScaledVector(n, radius).toArray(), n.toArray()];
      });
    });
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) {
      const k = (j + 1) % seg;
      const [a, b, c, d] = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]];
      this.quad(a[0], b[0], c[0], d[0], a[1], b[1], c[1], d[1]);
    }
    return this;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    const f = (name, arr, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(arr, n));
    f('position', this.pos, 3);
    f('normal', this.nor, 3);
    f('aInk', this.ink, 4);
    f('aPar', this.par, 4);
    f('uv', this.uv, 2);
    if (this.moving) {
      f('aFx', this.fx, 4);
      f('aHub', this.hub, 4);
    }
    return g;
  }
}

// 到一组折线的距离场
export class PathField {
  constructor(lines, { x0, y0, x1, y1, h, reach }) {
    Object.assign(this, { x0, y0, h, reach });
    this.nx = Math.ceil((x1 - x0) / h) + 1;
    this.ny = Math.ceil((y1 - y0) / h) + 1;
    this.d = new Float32Array(this.nx * this.ny).fill(reach);
    this.segs = [];
    for (const l of lines) for (let i = 0; i < l.length - 1; i++) this.segs.push([...l[i], ...l[i + 1]]);
    for (const [ax, ay, bx, by] of this.segs) {
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - x0) / h));
      const i1 = Math.min(this.nx - 1, Math.ceil((Math.max(ax, bx) + reach - x0) / h));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - reach - y0) / h));
      const j1 = Math.min(this.ny - 1, Math.ceil((Math.max(ay, by) + reach - y0) / h));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const v = segDist(x0 + i * h, y0 + j * h, ax, ay, bx, by);
        const k = j * this.nx + i;
        if (v < this.d[k]) this.d[k] = v;
      }
    }
  }
  at(x, y) {
    let m = Infinity;
    for (const [ax, ay, bx, by] of this.segs) m = Math.min(m, segDist(x, y, ax, ay, bx, by));
    return m;
  }
  // fn(d, x, y) < 0 的区域，返回 [{outer, holes}]
  regions(fn, tol = 0.012) {
    const { nx, ny, x0, y0, h } = this;
    const v = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const edge = i === 0 || j === 0 || i === nx - 1 || j === ny - 1;
      v[j * nx + i] = edge ? 1 : fn(this.d[j * nx + i], x0 + i * h, y0 + j * h) || 1e-9;
    }
    const next = new Map();
    const pts = new Map();
    const key = (i, j, e) => (j * nx + i) * 2 + e; // e=0 横边，e=1 竖边
    const put = (i, j, e) => {
      const k = key(i, j, e);
      if (!pts.has(k)) {
        const a = v[j * nx + i];
        const b = e ? v[(j + 1) * nx + i] : v[j * nx + i + 1];
        const t = a / (a - b);
        pts.set(k, [x0 + (i + (e ? 0 : t)) * h, y0 + (j + (e ? t : 0)) * h]);
      }
      return k;
    };
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = v[j * nx + i] < 0;
      const b = v[j * nx + i + 1] < 0;
      const c = v[(j + 1) * nx + i + 1] < 0;
      const d = v[(j + 1) * nx + i] < 0;
      const code = a | (b << 1) | (c << 2) | (d << 3);
      if (code === 0 || code === 15) continue;
      const [bo, ri, to, le] = [() => put(i, j, 0), () => put(i + 1, j, 1), () => put(i, j + 1, 0), () => put(i, j, 1)];
      // 内部在前进方向左侧
      const link = (p, q) => next.set(p(), q());
      switch (code) {
        case 1: link(bo, le); break;
        case 2: link(ri, bo); break;
        case 3: link(ri, le); break;
        case 4: link(to, ri); break;
        case 5: link(bo, ri); link(to, le); break;
        case 6: link(to, bo); break;
        case 7: link(to, le); break;
        case 8: link(le, to); break;
        case 9: link(bo, to); break;
        case 10: link(le, bo); link(ri, to); break;
        case 11: link(ri, to); break;
        case 12: link(le, ri); break;
        case 13: link(bo, ri); break;
        case 14: link(le, bo); break;
      }
    }
    const loops = [];
    while (next.size) {
      const start = next.keys().next().value;
      const loop = [];
      let k = start;
      while (next.has(k)) {
        loop.push(pts.get(k));
        const n = next.get(k);
        next.delete(k);
        k = n;
      }
      const s = simplify(loop, tol);
      if (s.length > 2) loops.push(s);
    }
    const area = (l) => l.reduce((m, p, i) => m + p[0] * l[(i + 1) % l.length][1] - l[(i + 1) % l.length][0] * p[1], 0) / 2;
    const outs = loops.filter((l) => area(l) > 0.02).map((outer) => ({ outer, holes: [] }));
    for (const l of loops.filter((q) => area(q) < -0.02)) {
      const host = outs.filter((o) => inside(l[0], o.outer)).sort((a, b) => area(a.outer) - area(b.outer))[0];
      host?.holes.push(l);
    }
    return outs;
  }
}

export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l = dx * dx + dy * dy;
  const t = l ? Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

export function inside(p, loop) {
  let c = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const [xi, yi] = loop[i];
    const [xj, yj] = loop[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function simplify(loop, tol) {
  const n = loop.length;
  if (n < 8) return loop;
  const keep = new Uint8Array(n);
  const mid = n >> 1;
  keep[0] = keep[mid] = 1;
  const stack = [[0, mid], [mid, n]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [p, q] = [loop[a], loop[b % n]];
    let m = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = segDist(loop[i][0], loop[i][1], p[0], p[1], q[0], q[1]);
      if (d > m) [m, at] = [d, i];
    }
    if (m > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return loop.filter((_, i) => keep[i]);
}
