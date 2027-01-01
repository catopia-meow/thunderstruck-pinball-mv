// 连撞的球路。每一下写明帧号、球心在哪、撞的是什么，两下之间按坡度 g 和阻力 drag 自由滚动，出手的球速由两头反解。
// 受力方向就是撞前撞后的速度差，机关按这个方向摆，所以球从哪来、被谁打、往哪去，三样总对得上。
// 立着不动的圆桩和直边，撞在哪一点和前后两段路互相牵着，先猜一个位置再逐步解准。
import { clamp, mix, smooth } from './timeline.js';

const rad = (d) => (d * Math.PI) / 180;
const sub = (a, b) => a.map((v, i) => v - b[i]);
const len = (v) => Math.hypot(...v);
const EPS = 1e-6;
// 拨板的外形：根部半宽 0.95，梢头 0.52，两轴相距 5。离转轴 d 处从中线到胶面有多宽
export const BAT = { long: 5, root: 0.95, tip: 0.52 };
// 各样机关挨着球的那一头：圆头的半径，平头的半宽
const ROUND = { peg: 0.42, post: 1.1, needle: 0.42 };
const FLAT = { pad: 1.5, plunger: 1, sling: 2.6, cone: 1 };
const OWNER = new WeakMap(); // 每一下是哪条球路上的
const batWide = (d) => mix(BAT.root, BAT.tip, d / BAT.long) / Math.cos(Math.asin((BAT.root - BAT.tip) / BAT.long));

// 一段自由滚动，从 t0 的 p0 到 t1 的 p1。c 是阻力，g 是坡度，两样都是常数，有准确解
export function coast(t0, p0, t1, p1, g, c) {
  const n = t1 - t0;
  if (c < EPS) {
    const v = p0.map((x, i) => (p1[i] - x) / n - (g[i] * n) / 2);
    return { t0, t1, at: (t) => p0.map((x, i) => x + v[i] * (t - t0) + (g[i] * (t - t0) ** 2) / 2), v: (t) => v.map((x, i) => x + g[i] * (t - t0)) };
  }
  const end = g.map((x) => x / c); // 一直滚下去最后的速度
  const k = (1 - Math.exp(-c * n)) / c;
  const v = p0.map((x, i) => end[i] + (p1[i] - x - end[i] * n) / k);
  return {
    t0, t1,
    at: (t) => { const q = (1 - Math.exp(-c * (t - t0))) / c; return p0.map((x, i) => x + end[i] * (t - t0) + (v[i] - end[i]) * q); },
    v: (t) => { const q = Math.exp(-c * (t - t0)); return v.map((x, i) => end[i] + (x - end[i]) * q); },
  };
}
// 自己给位置的一段。way(t) 返回球心，绕圈、贴着轨道走都用它
const own = (t0, t1, way) => ({ t0, t1, at: (t) => way(t).slice(0, 2), v: (t) => { const [a, b] = [Math.max(t0, t - 0.01), Math.min(t1, t + 0.01)]; const [p, q] = [way(a), way(b)]; return [0, 1].map((i) => (q[i] - p[i]) / (b - a)); }, way });

// nodes 每项 { at, p } 或 { at, on, deg | u }：
//   p 是球心，自己摆；on 是 spots 里一件固定的机关，圆桩给个大概角度 deg，直边给个大概比例 u，准的由这里解。拨板给离转轴多远 d。
//   by 是撞什么，没有 by 就只是路过；press 是压住机关几帧才弹出去；way、g、drag 管这一下之后的那一段路；hop 是这一段离地跳多高，rise(t) 是自己给高度，deep(t) 是立面里往里飞多远。
//   born 是机关几时才弹出来，gone 是几时收走，只在量间隙时用。
//   half 是平的机关有多宽，shift 是球打在偏离它正中多远的地方，画机关和量间隙都照这两个数。
// spots 每项 { x, y, r } 是圆桩，{ a, b, w } 是直边，球在 a 到 b 的左侧，w 是半厚，{ x, y, hand } 是拨板，hand 1 是左边那根。
// up 不给就在台面上跑，给一个深度就在立面里跑：y 变成高度。
export class Rally {
  constructor({ nodes, spots = {}, g = [0, 0], drag = 0, ball = 0.5, up }) {
    Object.assign(this, { up, nodes: nodes.map((n) => ({ press: 0, ...n })), spots, from: nodes[0].at, to: nodes.at(-1).at });
    const list = this.nodes;
    const place = (n) => {
      const s = spots[n.on];
      if (!s) return;
      if (s.hand) {
        // 拨板打到球的那一刻是什么角度都行，只要板面正对着受力方向
        const a = rad(n.deg);
        const [c, d] = [[Math.cos(a), Math.sin(a)], [Math.sin(a) * s.hand, -Math.cos(a) * s.hand]];
        n.p = [s.x, s.y].map((o, i) => o + d[i] * n.d + c[i] * (batWide(n.d) + ball));
      } else if (s.r !== undefined) n.p = [s.x + Math.cos(rad(n.deg)) * (s.r + ball), s.y + Math.sin(rad(n.deg)) * (s.r + ball)];
      else {
        const d = sub(s.b, s.a);
        const l = len(d);
        const m = [-d[1] / l, d[0] / l];
        n.p = [0, 1].map((i) => s.a[i] + d[i] * n.u + m[i] * ((s.w ?? 0) + ball));
      }
    };
    list.forEach(place);
    // toss 是被别的办法打出去的，比如拨板：给它来球的速度和下一站，它给出这一段怎么走
    const lay = () => list.slice(1).reduce((legs, n, i) => {
      const m = list[i];
      const [t0, t1] = [m.at + m.press, n.at];
      if (m.toss) legs.push(own(m.at, t1, m.toss(legs[i - 1]?.v(m.at) ?? [0, 0], n)));
      else legs.push(m.way ? own(t0, t1, m.way) : coast(t0, m.p, t1, n.p, m.g ?? g, m.drag ?? drag));
      return legs;
    }, []);
    const loose = list.filter((n) => n.on && spots[n.on] && !n.toss);
    const soft = list.filter((n) => n.soft);
    for (let k = 0; k < 800 && loose.length + soft.length; k++) {
      const legs = lay();
      const step = k < 300 ? 1 : 0.35; // 来回晃着停不下来的，后半程放慢
      let off = 0;
      // 自然回弹：几时碰上由物理定，弹回来的法向速度是来时的 soft 倍
      for (const n of soft) {
        const i = list.indexOf(n);
        const [a, b] = [legs[i - 1].v(n.at), legs[i].v(n.at)];
        const s = spots[n.on];
        const dv = n.rub ? [s.a[1] - s.b[1], s.b[0] - s.a[0]] : sub(b, a);
        const l = len(dv) || 1;
        const [u, v] = [a, b].map((x) => (x[0] * dv[0] + x[1] * dv[1]) / l);
        const d = clamp(v / Math.max(-u, 1e-6) - n.soft, -1, 1);
        n.at = clamp(n.at - d * 1.6 * step, mix(list[i - 1].at, list[i + 1].at, 0.08), mix(list[i - 1].at, list[i + 1].at, 0.92));
        off = Math.max(off, Math.abs(d) * 0.1);
      }
      for (const n of loose) {
        const i = list.indexOf(n);
        if (!i || i === list.length - 1) continue;
        const dv = sub(legs[i].v(legs[i].t0), legs[i - 1].v(legs[i - 1].t1));
        const s = spots[n.on];
        if (s.r !== undefined || s.hand) {
          const want = Math.atan2(dv[1], dv[0]) / rad(1);
          const d = ((want - n.deg + 540) % 360) - 180;
          n.deg += d * 0.35 * step;
          off = Math.max(off, Math.abs(d));
        } else {
          // 顺着直边的那一份速度撞前撞后不变，胶边粗的给个 rub，蹭掉这么几成。它随 u 直线变化，试两点就能定
          const T = sub(s.b, s.a);
          const l = len(T);
          const slip = (dv[0] * T[0] + dv[1] * T[1] + (n.rub ?? 0) * (legs[i - 1].v(n.at)[0] * T[0] + legs[i - 1].v(n.at)[1] * T[1])) / l;
          const [a, b] = [legs[i - 1].t1 - legs[i - 1].t0, legs[i].t1 - legs[i].t0];
          const d = slip / l / (1 / a + 1 / b);
          n.u += d * 0.5 * step;
          off = Math.max(off, Math.abs(d) * 50);
        }
        place(n);
      }
      if (off < 1e-7) break;
    }
    this.legs = lay();
    // 每一下的受力：前后速度、法线、受力点
    this.hits = [];
    list.forEach((n, i) => {
      const [a, b] = [this.legs[i - 1], this.legs[i]];
      n.vin = a ? a.v(a.t1) : [0, 0];
      n.vout = b ? b.v(b.t0) : [0, 0];
      const dv = a && b ? sub(n.vout, n.vin) : n.n ?? [0, 1];
      const l = len(dv) || 1;
      n.n = n.n ?? dv.map((x) => x / l);
      n.q = [0, 1].map((k) => n.p[k] - n.n[k] * ball);
      if (n.by) this.hits.push(n);
      OWNER.set(n, this);
    });
  }
  leg(t) {
    let i = 0;
    while (i < this.legs.length - 1 && this.nodes[i + 1].at <= t) i++;
    return i;
  }
  // 球心在平面上的位置和离地的高度
  spot(t) {
    const i = this.leg(t);
    const n = this.nodes[i];
    if (t < n.at + n.press) {
      // 压住机关，再被它送出来
      const k = Math.max(0, (t - n.at) / n.press);
      return [...[0, 1].map((j) => n.p[j] + n.press * (k * (1 - k) ** 2 * n.vin[j] - k * k * (1 - k) * n.vout[j])), 0];
    }
    const l = this.legs[i];
    const p = l.at(clamp(t, l.t0, l.t1));
    if (n.rise) return [...p, n.rise(t)];
    const k = clamp((t - l.t0) / (l.t1 - l.t0));
    return [...p, (n.hop ?? 0) * 4 * k * (1 - k)];
  }
  // 立面里的球往里飞了多深
  deep(t) {
    return this.nodes[this.leg(t)].deep?.(t) ?? 0;
  }
  // 球压进机关多深，负数，松开以后是零
  pressed(n, t) {
    if (t <= n.at || t >= n.at + n.press) return 0;
    const p = this.spot(t);
    return (p[0] - n.p[0]) * n.n[0] + (p[1] - n.p[1]) * n.n[1];
  }
  // 场景里用的球
  at(t) {
    const [x, y, h] = this.spot(t);
    const i = this.leg(t);
    const l = this.legs[i];
    const [a, b] = [this.spot(Math.max(t - 0.3, this.nodes[i].at)), this.spot(Math.min(t + 0.3, l.t1 - 1e-3))];
    const d = len(sub(b, a).slice(0, 2));
    const T = d > 1e-6 ? [(b[0] - a[0]) / d, (b[1] - a[1]) / d, 0] : [1, 0, 0];
    if (this.up !== undefined) {
      const deep = this.up + this.deep(t); // 立面里也能往里飞
      return { s: -900, free: true, p: [x, deep, y], f: { p: [x, deep, 0], T: [Math.sign(T[0]) || 1, 0, 0], L: [0, 1, 0], U: [0, 0, 1], yaw: 0, pitch: 0 }, lift: y - 0.5, shade: [x, deep, 0] };
    }
    return { s: -900, free: true, p: [x, y, 0.5 + h], f: { p: [x, y, h], T, L: [-T[1], T[0], 0], U: [0, 0, 1], yaw: Math.atan2(T[1], T[0]), pitch: 0 }, lift: h, shade: [x, y, 0] };
  }
  // 平面上的点放回场景里
  put([x, y], z = 0.5) {
    return this.up === undefined ? [x, y, z] : [x, this.up, y];
  }
  // 这一下撞的那件东西有多大：圆头的给圆心和半径，平面的给中点和半宽
  body(n) {
    const s = this.spots[n.on];
    if (s?.hand) return null;
    const r = s ? s.r : n.r ?? ROUND[n.by];
    if (r !== undefined) return { at: s ? [s.x, s.y] : [0, 1].map((i) => n.p[i] - n.n[i] * (r + 0.5)), r };
    const half = s ? len(sub(s.b, s.a)) / 2 : n.half ?? FLAT[n.by] ?? 1;
    const at = s ? [0, 1].map((i) => (s.a[i] + s.b[i]) / 2 + n.n[i] * (s.w ?? 0)) : [n.q[0] - n.n[1] * (n.shift ?? 0), n.q[1] + n.n[0] * (n.shift ?? 0)];
    return { at, half, n: s ? undefined : n.n };
  }
  // t 这一刻球面离这一下的受力件多远。平的只有 half 那么长，出了两头就量到端点，不沿着延长线算
  reach(n, t) {
    const o = this.body(n);
    if (!o) return null;
    const [x, y] = this.spot(t);
    const [a, b] = [x - o.at[0], y - o.at[1]];
    if (o.r !== undefined) return Math.hypot(a, b) - o.r - 0.5;
    const [u, v] = [b * n.n[0] - a * n.n[1], a * n.n[0] + b * n.n[1]];
    return Math.hypot(Math.max(Math.abs(u) - o.half, 0), v) - 0.5;
  }
  // t 这一帧球离最近的机关还有多远，正碰着的那件不算。拨板会动，不在这里量。skip 里的几样由那间屋子自己的 clear 去量。
  // 立着不动的桩、垫、弹弓从头到尾都算在内，球从背后过来也一样量。只有大针真会缩回去：看它前后几帧，从身后追上来捅的，捅出来以前不在场。
  // 这里只量弹弓的受力面，不包括两端的柱子和底座。
  gap(t, skip = []) {
    let best = [1e9, null];
    for (const n of this.hits) {
      if (skip.includes(n.by)) continue;
      if (Math.abs(t - n.at) < 1e-6 || (t > n.at && t < n.at + n.press) || t > n.gone || t < n.born) continue;
      if (n.by === 'needle' && (Math.abs(t - n.at) > 10 || (t < n.at && n.vin[0] * n.n[0] + n.vin[1] * n.n[1] > 0))) continue;
      const d = this.reach(n, t);
      if (d !== null && d < best[0]) best = [d, n];
    }
    return best;
  }
  // 从 a 帧到 b 帧球走了多远
  run(a, b) {
    let [sum, p] = [0, this.spot(a)];
    const n = Math.ceil((b - a) * 8);
    for (let k = 1; k <= n; k++) { const q = this.spot(a + ((b - a) * k) / n); sum += len(sub(q, p)); p = q; }
    return sum;
  }
  // 一次撞击前后各六帧的平均球速。窗口里有别的撞击就缩短
  pace(n) {
    const i = this.nodes.indexOf(n);
    const back = Math.min(6, n.at - (this.nodes[i - 1]?.at ?? this.from));
    const on = Math.min(6, (this.nodes[i + 1]?.at ?? this.to) - n.at);
    return { back, on, in: back ? this.run(n.at - back, n.at) / back : 0, out: on ? this.run(n.at, n.at + on) / on : 0 };
  }
}
// 斜立着的一面，正中在 (x, y)，朝 deg 方向，两头各伸出 half
export const face = (x, y, deg, half = 2) => {
  const [c, d] = [Math.cos(rad(deg)), Math.sin(rad(deg))];
  return { a: [x - d * half, y + c * half], b: [x + d * half, y - c * half], mid: [x, y], n: [c, d] };
};
// 几条球路首尾相接，按帧号取用
export const relay = (...list) => {
  const pick = (t) => list.find((r) => t < r.to) ?? list.at(-1);
  return { at: (t) => pick(t).at(t), spot: (t) => pick(t).spot(t), pick, list, from: list[0].from, to: list.at(-1).to, hits: list.flatMap((r) => r.hits) };
};
// 球打出去以后让开了多远：机关沿 way 顶到这么多就又挨着球了。圆头的按圆弧算，球从旁边飞走时让得更多
function room(n, t, way) {
  const rally = OWNER.get(n);
  const next = rally?.hits[rally.hits.indexOf(n) + 1]?.at ?? rally?.to;
  if (!rally || t > Math.min(next, n.at + n.press + 12)) return Infinity;
  const [x, y] = rally.spot(t);
  const [a, b] = [x - n.p[0], y - n.p[1]];
  const off = a * way[0] + b * way[1];
  const r = rally.body(n)?.r;
  return Math.max(0, r === undefined ? off : off + r + 0.5 - Math.sqrt(Math.max(0, (r + 0.5) ** 2 - a * a - b * b + off * off)));
}
// 机关的行程，朝着球为正。挨撞之前先往后收，首触那一帧正好回到原位，松开以后猛地顶出去，再退回。顶得再猛也只贴着球，不会咬进去。
// 那一下写了 rest，就顶在外头慢慢退，用这么多帧才归位，下一根柱接上时还看得见它没收回去。way 是机关往哪个方向动，不写就是受力方向
export function stroke(rally, hits, t, { pull = 0.35, wind = 14, kick = 0.5, back = 5, way } = {}) {
  let [x, glow, far] = [0, 0, 1e4];
  for (const n of hits) {
    const k = t - n.at;
    const [p, m] = [n.pull ?? pull, n.kick ?? kick];
    if (k < 0) { if (k > -wind) x -= p * (k > -3 ? -k / 3 : Math.min(1, (k + wind) / (wind - 5))); continue; }
    if (k < n.press) x += rally.pressed(n, t);
    else {
      const j = k - n.press;
      x += Math.min(j < 2 ? (m * j) / 2 : n.rest ? m * (1 - smooth((j - 2) / n.rest)) : m * Math.exp(-(j - 2) / back) * Math.cos((j - 2) * 0.32), room(n, t, way ?? n.n));
    }
    far = Math.min(far, k);
    if (k >= 1) glow = Math.max(glow, Math.exp(-(k - 1) / 12));
  }
  return { x, glow, far };
}
// 拨板同一个道理：从首触的角度起，再转多少弧度才又碰到已经飞走的球
export function swing(n, t) {
  const rally = OWNER.get(n);
  const { x, y, hand } = rally.spots[n.on];
  const lean = Math.asin((BAT.root - BAT.tip) / BAT.long);
  // 球心离转轴多远、在板身的哪一侧。挨着板身按斜边算，过了梢头按梢头的圆算
  const least = (d) => {
    const long = Math.acos(clamp((BAT.long ** 2 + d * d - (BAT.tip + 0.5) ** 2) / (2 * BAT.long * d), -1, 1));
    const flat = Math.asin(clamp((BAT.root + 0.5) / d)) - lean;
    return d * Math.cos(flat + lean) > BAT.long * Math.cos(lean) ? long : flat;
  };
  const from = ([a, b]) => { const d = Math.hypot(a - x, b - y); return d > BAT.long + BAT.tip + 0.5 ? Infinity : Math.atan2(b - y, a - x) * hand - least(d); };
  const turn = from(rally.spot(t)) - from(n.p);
  return turn === Infinity ? turn : Math.max(0, Math.atan2(Math.sin(turn), Math.cos(turn)));
}
// 一根柱接连从不同方向挨打：每一下的行程沿它自己的受力方向，加在一起
export function thrust(rally, hits, t, opt) {
  const out = { p: [0, 0], glow: 0 };
  for (const n of hits) {
    const { x, glow } = stroke(rally(n), [n], t, opt);
    out.p = out.p.map((v, i) => v + n.n[i] * x);
    out.glow = Math.max(out.glow, glow);
  }
  return out;
}
