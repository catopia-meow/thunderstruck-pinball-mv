// 补测表：重音和三频能量。只驱动布景、球速和灯，不产生碰撞。
import { clamp, mix } from './timeline.js';

const get = async (name) => {
  const r = await fetch(`./timing/${name}.csv`);
  if (!r.ok) throw new Error(`缺时间表 ${name}.csv`);
  return r.text();
};
export const csv = (text) => {
  const [head, ...rows] = text.trim().split(/\r?\n/).map((l) => l.split(','));
  return rows.map((c) => Object.fromEntries(head.map((h, i) => [h, c[i]])));
};
// 能量的第 5 到 95 百分位
const RANGE = { low: [-27.5, -12.7], mid: [-23.4, -12.0], high: [-31.3, -15.5] };
const WEIGHT = [0, 0.62, 0.82, 1];

export class Score {
  static async load() {
    return new Score(csv(await get('accents')), csv(await get('band-energy')));
  }
  constructor(accents, energy) {
    const all = accents.map((r) => ({ f: Number(r.frame_60), kind: r.character, w: WEIGHT[Number(r.strength)] }));
    this.low = all.filter((a) => a.kind !== 'snap');
    this.snap = all.filter((a) => a.kind !== 'low');
    this.e0 = Number(energy[0].frame_60);
    this.energy = Object.fromEntries(Object.entries(RANGE).map(([k, [a, b]]) => [k, Float32Array.from(energy, (r) => clamp((Number(r[`${k}_db`]) - a) / (b - a)))]));
  }
  // 最近一个不晚于 t 的重音
  last(list, t) {
    let [a, b] = [0, list.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (list[m].f <= t) a = m + 1;
      else b = m;
    }
    return a - 1;
  }
  // 数到第几下、过了几帧、多重
  beat(list, t) {
    const i = this.last(list, t);
    return i < 0 ? [0, 999, 0] : [i + 1, t - list[i].f, list[i].w];
  }
  // 低鼓：三帧蹲到底，九帧弹回，末尾带一点反弹
  squat(t) {
    const [, k, w] = this.beat(this.low, t);
    if (k < 3) return w * Math.sin((k / 3) * (Math.PI / 2));
    if (k < 12) return w * Math.cos(((k - 3) / 9) * (Math.PI / 2));
    return -0.14 * w * Math.exp(-(k - 12) / 4) * Math.sin((k - 12) * 0.7);
  }
  // 三频能量，短起长落
  level(band, t) {
    const a = this.energy[band];
    let v = 0;
    for (let k = 0; k < 10; k++) v = Math.max(v, (a[clamp(Math.floor(t) - k - this.e0, 0, a.length - 1)] ?? 0) * Math.exp(-k / 6));
    return v;
  }
  // 球速在每记低鼓上跳高三成再回落
  surge(t) {
    const [, k, w] = this.beat(this.low, t);
    return 1 + 0.32 * w * Math.min(1, k / 2) * Math.exp(-Math.max(0, k - 2) / 8);
  }
}

// 沿轨路程。keys 是 [帧, 路程, 起伏份量]，两点之间按球速起伏分配，到点时间不变
export class Travel {
  constructor(score, keys, { surge = 1 } = {}) {
    this.keys = keys;
    this.f0 = keys[0][0];
    this.sum = [];
    keys.slice(0, -1).forEach(([a, sa], i) => {
      const [b, sb] = keys[i + 1];
      const w = [0];
      for (let f = a; f < b; f++) w.push(w.at(-1) + mix(1, score.surge(f + 0.5), keys[i][2] ?? surge));
      const all = w.at(-1);
      for (let k = 0; k < w.length - 1; k++) this.sum.push(sa + ((sb - sa) * w[k]) / all);
    });
    this.sum.push(keys.at(-1)[1]);
  }
  at(t) {
    const u = t - this.f0;
    const n = this.sum.length - 1;
    const i = clamp(Math.floor(u), 0, n - 1);
    return this.sum[i] + (this.sum[i + 1] - this.sum[i]) * (u - i);
  }
  // 从 a 帧到 b 帧，平均每帧 v
  static steady(score, a, b, s0, v) {
    return new Travel(score, [[a - 2, s0 - 2 * v], [b + 2, s0 + (b - a + 2) * v]]);
  }
}

// 没有鼓点推着的滚动：给几个时刻的球速，中间匀变速，路程是它的积分。home 是 [帧, 路程]，到那一帧正好在那里
export class Coast {
  constructor(keys, home) {
    this.keys = keys;
    this.sum = [0];
    for (let i = 1; i < keys.length; i++) this.sum.push(this.sum[i - 1] + ((keys[i][0] - keys[i - 1][0]) * (keys[i][1] + keys[i - 1][1])) / 2);
    const off = home[1] - this.at(home[0]);
    this.sum = this.sum.map((x) => x + off);
  }
  at(t) {
    const { keys, sum } = this;
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1][0] <= t) i++;
    const [[a, u], [b, v]] = [keys[i], keys[i + 1]];
    const k = t - a;
    return sum[i] + u * k + (((v - u) / (b - a)) * k * k) / 2;
  }
  // 路过 s 是哪一帧
  when(s) {
    let [a, b] = [this.keys[0][0], this.keys.at(-1)[0]];
    if (s <= this.at(a)) return a;
    if (s >= this.at(b)) return b;
    while (b - a > 0.5) {
      const m = (a + b) / 2;
      if (this.at(m) < s) a = m;
      else b = m;
    }
    return b;
  }
}
