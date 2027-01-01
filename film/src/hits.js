// 一次撞击怎么演。所有反应都从首触后一帧开始。
import { EV, DESIGN, ROWS } from './timeline.js';

export const LEVEL = {
  low: { plate: 5, close: 4, kick: 5, sag: 0.05, whip: 0.04 }, // 弹射区里一下接一下的碰撞
  mid: { plate: 8, close: 5, kick: 12, sag: 0.2, whip: 0.14 },
  big: { plate: 24, close: 8, kick: 30, sag: 0.42, whip: 0.26 },
};
// dir 是画面里的受力方向，x 向右、y 向上
export const HITS = [
  { at: EV.HIT1, level: 'big', dir: [0.82, 0.57] },
  { at: EV.HIT2, level: 'big', dir: [0.3, -0.95] },
  { at: EV.HIT3, level: 'big', dir: [0.45, -0.89] },
  { at: EV.CUP, level: 'big', dir: [-0.82, -0.57] },
];

export const ring = (k, decay, rate) => (k < 1 ? 0 : Math.exp(-(k - 1) / decay) * Math.cos((k - 1) * rate));

const push = (v, d, s) => {
  v[0] += d[0] * s;
  v[1] += d[1] * s;
};
// 一组撞击在 t 这一帧的后坐、错版和红轨震动
export function react(t, hits) {
  const out = { kick: [0, 0], blue: [0, 0], red: [0, 0], yellow: [0, 0], shock: [] };
  for (const h of hits) {
    const k = t - h.at;
    const L = LEVEL[h.level];
    const j = ring(k, 5.5, 0.92) * L.kick;
    push(out.kick, h.dir, j);
    const open = k < 1 || k > L.close ? 0 : L.plate * (1 - (k - 1) / L.close) ** 1.3;
    const side = [-h.dir[1], h.dir[0]];
    push(out.red, h.dir, open);
    push(out.blue, h.dir, -open * 0.62);
    push(out.yellow, side, open * 0.72);
    // 红轨装在台面上，只会往上跳，不会沉下去
    out.shock.push([Math.abs(ring(k, 9, 0.75)) * L.sag, ring(k, 7, 0.95) * L.whip]);
  }
  return out;
}

export function reaction(t) {
  const out = react(t, HITS);
  // 棘轮每咬一格，和弹簧放开时机台的后坐
  ROWS.forEach((r, i) => push(out.kick, [-0.82, -0.57], ring(t - r[0], 3, 1.5) * (1.5 + 0.5 * i)));
  push(out.kick, [-0.82, -0.57], ring(t - EV.RELEASE, 5, 0.9) * 11);
  // 第三枚针启动，机台先抖一下
  push(out.kick, [0.45, -0.89], ring(t - EV.PIN3, 5, 0.9) * 11);
  return out;
}

export const plateFrame = (f) => DESIGN.PLATE.find((p) => p[0] === f);
