// 红轨边上的踢板：一根装在红边外头的短拨板，平时贴着轨收着，球一到就从身后抽它一下，球猛冲出去，顺势荡到对面。
// 局部坐标 s 沿轨往前，v 朝左。每根占机关表一格，用完的格子留给前面的下一根。
import { CLS, FX } from './geom.js';
import { INK } from './kit.js';

const O = [0, 0, 0, 0];
const WIND = 5; // 抽过来要几帧
// 板身：根部半宽、梢头半宽、多长、离地多高。只比球心高一点，隔着板也看得见球
export const PADDLE = { root: 0.36, tip: 0.24, long: 1.75, low: 0.2, high: 0.58 };

// 转轴该装在哪，首触那一帧板身正好贴着球的后腰。s、v 是球那一刻的位置，side 是踢板在轨的哪一侧，out 是转轴离轨心多远。
// 弯道上轨的走向一路在变，bent 按场景里量到的位置摆；不给就当直轨算
export function mountAt({ s, v, side, map }, out, bent, ball = 0.5) {
  const m = { s: s - 0.72, v: side * out, side };
  let [x, y] = [0.72, out - v * side]; // 球在转轴前面多远，朝轨心多远
  if (bent) {
    const [o, p, q, c] = [map(m.s, m.v, 0), map(m.s - 0.1, m.v, 0), map(m.s + 0.1, m.v, 0), map(s, v, 0)];
    const yaw = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const [a, b] = [c[0] - o[0], c[1] - o[1]];
    [x, y] = [a * Math.cos(yaw) + b * Math.sin(yaw), (a * Math.sin(yaw) - b * Math.cos(yaw)) * side];
  }
  const l = Math.hypot(x, y);
  const u = Math.sqrt(Math.max(0, l * l - 0.9));
  const wide = PADDLE.root + ((PADDLE.tip - PADDLE.root) * Math.min(u, PADDLE.long)) / PADDLE.long;
  // 从转轴望向球的方向往后转一点，就是板身的方向。角度从正后方量起，九十度是正对着轨心
  const lean = Math.asin(Math.min(1, (ball + wide) / l));
  return { ...m, hit: Math.PI / 2 + Math.atan2(x, y) - lean };
}
// 某一帧转到几度，从贴着轨收起的位置量起
export function sweep(m, at, t) {
  const k = t - at;
  const over = m.hit + 0.62;
  if (k <= -WIND || k > 26) return 0;
  if (k < 0) return m.hit * ((k + WIND) / WIND) ** 2;
  if (k < 3) return m.hit + (over - m.hit) * (1 - (1 - k / 3) ** 2);
  if (k < 9) return over;
  return over * (1 - Math.min(1, (k - 9) / 15) ** 1.6) ;
}
export class Kicks {
  // list 每项 { at 帧, s, v 球在轨上哪里, side 从哪一侧抽, map(s, v, z), out }，first 起 slots 格轮着用。like 是第几根，说的是同一根又抽了一次
  constructor(list, { first, slots = 10, out = 1.95, bent = false }) {
    this.first = first;
    this.slots = slots;
    this.list = list.map((k, i) => ({ ...k, slot: first + ((k.like ?? i) % slots), m: mountAt(k, k.out ?? out, bent) }));
  }
  // 画在布景里。at(s) 取那一段的网格
  build(set, at, { body = INK.yellow, edge = INK.red, seat = INK.blue } = {}) {
    const { root: R, tip: r, long: L, low, high } = PADDLE;
    for (const { m, slot, map, like } of this.list) {
      if (like !== undefined) continue;
      const o = map(m.s, m.v, 0);
      const [p, q] = [map(m.s - 0.1, m.v, 0), map(m.s + 0.1, m.v, 0)];
      const yaw = Math.atan2(q[1] - p[1], q[0] - p[0]);
      const [T, N] = [[Math.cos(yaw), Math.sin(yaw)], [-Math.sin(yaw), Math.cos(yaw)]];
      const b = at(m.s, o).free();
      // 收着的时候板身朝后。x 沿板身，y 朝轨心
      const P = (x, y, z) => [0, 1].map((i) => o[i] - T[i] * x - N[i] * m.side * y).concat(o[2] + z);
      const act = { fx: [FX.SWING, slot, m.side, 0], hub: [o[0], o[1], 0, 99] };
      const loop = (R0, r0) => {
        const a = Math.asin((R0 - r0) / L);
        const arc = (cx, q0, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const w = from + ((to - from) * i) / n; return [cx + Math.cos(w) * q0, Math.sin(w) * q0]; });
        return [...arc(0, R0, Math.PI / 2 + a, Math.PI * 1.5 - a, 9), ...arc(L, r0, -Math.PI / 2 - a, Math.PI / 2 + a, 7)];
      };
      const solid = (list, z0, z1, ink, more = {}) => b.set({ ink, id: set.id(), cls: CLS.MECH, s: 1, n: slot, ...act, ...more }).prism(list, z0, z1, { map: P });
      solid(loop(R, r), low, high - 0.1, edge);
      solid(loop(R - 0.09, r - 0.08), low - 0.05, high, body);
      b.set({ ink: seat, id: set.id(), cls: CLS.MECH, s: 0, n: slot, fx: O, hub: O }).lathe([[R * 1.5, -0.1], [R * 1.5, 0.1], [R * 0.5, 0.14], [R * 0.5, high + 0.12], [0, high + 0.2]], 18, (x, y, z) => P(x, y, z));
    }
  }
  vars(t, out = []) {
    for (let i = 0; i < this.slots; i++) out[this.first + i] = [0, 1, 0, 0];
    // 一格上轮着用的几根，看离这一帧最近的那根
    for (let i = 0; i < this.slots; i++) {
      const mine = this.list.filter((q) => q.slot === this.first + i);
      if (!mine.length) continue;
      const k = mine.find((q) => t < q.at + 26) ?? mine.at(-1);
      const go = t - k.at;
      out[k.slot] = [sweep(k.m, k.at, t), 1, go >= 1 ? Math.exp(-(go - 1) / 10) : 0, 0];
    }
    return out;
  }
  // 撞击名单：受力方向沿着轨往前
  hits(level = {}) {
    return this.list.map((k) => {
      const [p, q, c] = [k.map(k.s - 0.1, k.v, 0), k.map(k.s + 0.1, k.v, 0), k.map(k.s - 0.42, k.v + k.side * 0.12, 0.5)];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      return { at: k.at, level: level[k.at] ?? 'low', p: c, push: [(q[0] - p[0]) / l, (q[1] - p[1]) / l, 0], stay: true, size: 1.7 };
    });
  }
}
