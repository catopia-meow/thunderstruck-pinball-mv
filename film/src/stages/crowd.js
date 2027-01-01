// 看台上的人：满场的灯、举着灯的人影、一排排座席和头顶的灯架。
import * as THREE from 'three';
import * as W from '../world-shaders.js';
import { CLS, FX, rng } from '../geom.js';
import { INK, PART, bulb, marquee } from '../kit.js';
import { LAYER } from '../art.js';
import { PAL } from './zones.js';
import { mesh, u } from '../film.js';

const { cream, tint, blue, deep, black, red, rust } = INK;
export const ROWS = 14;
export const [DEEP, TALL] = [1.95, 1.75]; // 每排进深和高

// 满场的灯，一盏一片。每项是 [x, y, z, 路程, 随机, 灰度, 边, 颜色]。groups 是几批，各批可以单独升降
export class Crowd {
  constructor(world, film, groups) {
    const { uBeat, uSquat, uEye } = world.uniforms;
    this.uniforms = { ...film.uL, uBeat, uSquat, uEye, uCrowd: u(new THREE.Vector4(0, 10, 0.3, 1)), uLap: u(0), uSides: u(new THREE.Vector2(1, 1)), uClear: u(new THREE.Vector4(0, 0, 0, 0)) };
    const m = film.raw({ vertexShader: W.crowdVert, fragmentShader: W.crowdFrag, uniforms: this.uniforms, side: THREE.DoubleSide });
    this.meshes = groups.map((list) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(0, 4))), 4));
      g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((l) => l.slice(4))), 4));
      g.instanceCount = list.length;
      const o = mesh(g, m);
      world.main.add(o);
      return o;
    });
  }
  // 第 i 批升到多高，露不露面
  lift(i, z, show = true) {
    const o = this.meshes[i];
    o.matrix.makeTranslation(0, 0, z);
    o.matrixWorldNeedsUpdate = true;
    o.visible = show;
  }
}

// 一个举着灯的人影，立在 b 的原点，高 k，随低鼓跳。返回手里那盏灯的位置
export function fan(b, set, r, k, style) {
  const i = Math.floor(r() * 10);
  const flip = r() < 0.5 ? -1 : 1;
  const n = [0, -1, 0];
  b.set({ id: set.id(), cls: CLS.CROWD, n: LAYER.crowd + i, fx: [FX.HOP, 0.55, Math.floor(r() * 4), 1], hub: [0, 0, 0, 0], ...style });
  const V = [[-k / 2, 0, 0], [k / 2, 0, 0], [k / 2, 0, k], [-k / 2, 0, k]];
  const T = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([p, o]) => [flip > 0 ? p : 1 - p, o]);
  b.tri(V[0], V[1], V[2], n, n, n, T[0], T[1], T[2]);
  b.tri(V[0], V[2], V[3], n, n, n, T[0], T[2], T[3]);
  const [px, py] = set.shapes.hands[i];
  return b.world([(flip > 0 ? px - 0.5 : 0.5 - px) * k, -0.05, py * k]);
}
// 一段看台。P(路程, 往外, 高) 给出世界坐标
export function stand(set, P, { from, to, side = 1, step = 4, skip = () => false, lamps, seed = 5, gap = 0.95, boards = 9, tone = null, base = 1.6, seats = [red, blue, rust, blue], mark = (s) => s }) {
  const r = rng(seed);
  const n = Math.round((to - from) / step);
  const q = (k) => k * DEEP;
  const h = (k) => base + k * TALL;
  const paint = (b, ink, o = {}) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 1], hub: [0, 0, 0, 0], ...o });
  const ids = [set.id(), set.id(), set.id()];
  for (let i = 0; i < n; i++) {
    const [a, c] = [from + ((to - from) * i) / n, from + ((to - from) * (i + 1)) / n];
    const b = set.at(a, side).free();
    const face = (x0, x1, q0, z0, q1, z1) => b.quad(P(x0, q0, z0), P(x1, q0, z0), P(x1, q1, z1), P(x0, q1, z1));
    // 前沿护墙
    paint(b, i % 2 ? blue : deep, { id: ids[0] });
    face(a, c, 0, -5, 0, h(0) + 0.5);
    paint(b, cream, { id: ids[1] });
    face(a, c, -0.06, h(0) + 0.5, 0.5, h(0) + 0.62);
    for (let k = 0; k < ROWS; k++) {
      // 每两条过道之间一块座席，一块一个颜色
      const seat = seats[Math.floor(i / 5) % seats.length];
      paint(b, seat, { id: ids[k % 2] });
      face(a, c, q(k), h(k), q(k + 1), h(k));
      paint(b, k % 2 ? deep : seat, { id: ids[2] });
      face(a, c, q(k + 1), h(k), q(k + 1), h(k + 1));
    }
    // 顶上一道灯箱檐
    paint(b, red, { id: ids[1] });
    face(a, c, q(ROWS) - 0.1, h(ROWS), q(ROWS) - 0.6, h(ROWS) + 0.9);
    paint(b, blue, { id: ids[0] });
    face(a, c, q(ROWS), h(ROWS), q(ROWS), h(ROWS) + 7);
    // 过道：一道米白台阶，从下通到上
    if (i % 5 === 0) {
      paint(b, cream, { id: 12 });
      for (let k = 0; k < ROWS; k++) {
        face(a, a + 0.75, q(k) + 0.02, h(k) + 0.03, q(k) + 0.7, h(k) + 0.03);
        face(a, a + 0.75, q(k + 1) - 0.05, h(k) + 0.03, q(k + 1) - 0.05, h(k + 1));
      }
    }
  }
  const stand = (s, out, z, k = 1) => {
    const b = set.at(s, side);
    const [o, e, f] = [P(s, out, z), P(s + 0.01, out, z), P(s, out + 0.01, z)];
    const l = (v) => v.map((x) => x / Math.hypot(...v));
    b.place(o, l(e.map((x, i) => x - o[i])), l(f.map((x, i) => x - o[i])), [0, 0, 1], k);
    b.at = { s, side };
    return b;
  };
  // 护墙上的招牌，檐口的大招牌和喇叭
  let j = 0;
  for (let s = from + 3; s < to - 2; s += boards, j++) {
    marquee(stand(s, -0.35, base - 3), set, set.pick(16), { h: 2.7, d: 0.25, s: j, lamps: 0.8 });
    if (skip(s)) continue;
    if (j % 2) PART.speaker(set, stand(s, q(ROWS) - 0.7, h(ROWS) + 1), PAL.night, false);
    else marquee(stand(s, q(ROWS) - 0.4, h(ROWS) + 1.1), set, set.pick(16), { h: 5, s: j + 1, lamps: 1.1 });
  }
  // 出入口：黑洞、米白框
  for (let s = from + boards * 1.5; s < to - 4; s += boards * 2) {
    if (skip(s)) continue;
    const b = stand(s, q(4) - 0.35, h(3));
    paint(b, cream).box(-2, -0.1, 0, 2, 2.6, 3.9, { side: { ink: cream } });
    paint(b, black).box(-1.6, -0.2, 0, 1.6, 0, 3.4, { side: { ink: black } });
  }
  // 前两排人影，手里都举着灯
  for (let row = 0; row < 2; row++) for (let s = from + 0.6 + row * 0.8; s < to; s += 1.65) {
    if (skip(s) && row) continue;
    const x = s + (r() - 0.5) * 0.5;
    const w = fan(stand(x, q(row) + 0.7, h(row) - 0.15), set, r, 2.5 + r() * 0.5, { ink: r() < 0.5 ? black : deep, s: 1 });
    lamps.push([...w, mark(x), 0.6 + r() * 0.4, -1, side, tone ?? (r() < 0.62 ? 0 : r() < 0.6 ? 1 : 2)]);
  }
  for (let k = 2; k < ROWS; k++) for (let s = from; s < to; s += gap) {
    if (skip(s)) continue;
    const x = s + (r() - 0.5) * gap;
    lamps.push([...P(x, q(k) + 0.4 + r() * 1.1, h(k) + 0.9 + r() * 0.7), mark(x), r(), -1, side, tone ?? (r() < 0.62 ? 0 : r() < 0.6 ? 1 : 2)]);
  }
}
// 灯架：三根弦杆加斜撑，下面挂筒灯
export function truss(set, a, b, { hang = 3, lamp = true } = {}) {
  const m = set.at(a[0] + 2000, 1).free();
  const d = [0, 1, 2].map((i) => b[i] - a[i]);
  const l = Math.hypot(...d);
  const T = d.map((x) => x / l);
  const S = [-T[1], T[0], 0];
  const at = (x, v, z) => [0, 1, 2].map((i) => a[i] + T[i] * x + S[i] * v + (i === 2 ? z : 0));
  m.set({ ink: tint, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] });
  for (const [v, z] of [[-0.7, 0], [0.7, 0], [0, 1.2]]) m.tube([at(0, v, z), at(l, v, z)], 0.16, 5);
  for (let x = 0; x < l - 1.5; x += 3) m.tube([at(x, -0.7, 0), at(x + 1, 0, 1.2), at(x + 2, 0.7, 0), at(x + 3, -0.7, 0)], 0.08, 4);
  if (lamp) for (let x = hang / 2; x < l; x += hang) {
    m.set({ ink: blue, id: set.id(), cls: CLS.SET }).lathe([[0.9, -1.9], [0.7, -0.6], [0.25, -0.2]], 10, (p, q, z) => [at(x, 0, 0)[0] + p, at(x, 0, 0)[1] + q, at(x, 0, 0)[2] + z]);
    m.at = { s: 0, side: 1 };
    const p = at(x, 0, -2.6);
    bulb(set, m, p, 0.5, { kind: 'roof', group: Math.round(x / hang) % 2, red: Math.round(x / hang) % 3 === 0, plain: true, bare: true, fx: [0, 0, 0, 0] });
  }
}

// 一整场看台的布景：build 里把灯放进 set.crowd
export const crowdOf = (spec) => ({
  ...spec,
  build(set, film) {
    spec.build(set, film);
    this.list = set.crowd;
  },
  extra(w, film) {
    w.crowd = new Crowd(w, film, [this.list]);
  },
});
