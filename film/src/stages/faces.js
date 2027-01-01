// 对唱。灯灭以后只剩一座发亮的奖杯，黑地里忽然睁开两双眼睛；灯一翻，奖杯不见了，原来是两张面对面的侧脸，
// 刚才的杯子只是他们中间空出来的一块。左边喊、右边答，球在两张嘴之间来回打。
import { CLS } from '../geom.js';
import { INK, bulb } from '../kit.js';
import { LAYER } from '../art.js';
import { Rally, stroke } from '../rally.js';
import { PAL, RAYS } from './zones.js';
import { barrel } from './tower.js';
import { REST, TALL, half, outline } from './vase.js';
import { BASE, CUP, shape, straight } from './volley.js';
import { dock, fix, glide, lens, room, strikes } from './room.js';
import { soft } from '../cams.js';
import { clamp, mix, smooth } from '../timeline.js';

const { cream, tint, blue, deep, black, red, rust, yellow, orange } = INK;
const O = [0, 0, 0, 0];
const rad = (d) => (d * Math.PI) / 180;
export const V = { FROM: 14174, LOOK: 14227, FLIP: 14253, DIVE: 14465, DUO: 14703, WHEEL: 14915, HIT: 15126, TO: 15207 };

// ── 一张侧脸 ───────────────────────────────────
// 画的是右边那张，脸朝左，x 从中轴往外量。左边那张左右翻过来
const SKULL = [...outline(4.05, TALL), [3.75, 10.6], [4.8, 11.5], [6.5, 12.05], [8.7, 11.9], [10.6, 10.9], [11.8, 9.2], [12, 7.2], [11.5, 5.4], [10.7, 4.2], [10.1, 3.1], [7.4, 3.2], [6.5, 3.85], [4.2, 4.1]];
const NECK = [...outline(0, 1.6), [3.2, 2], [5.6, 2.6], [7, 3.6], [10.2, 3.6], [10.5, 1.8], [11.8, 0.4], [15, -0.6], [15, -6], [half(0) + 0.5, -6], [half(0) + 0.35, -0.5]];
const JAW = [...outline(1.3, 4.05), [4.2, 3.95], [6.6, 4.1], [7.1, 3.3], [6.4, 2.3], [4.6, 1.55]];
const HINGE = [6.7, 3.9];
const THROAT = [[2.3, 4.4], [6.4, 4.4], [6.8, 1.4], [2.9, 1.0]];
// 发型。底下都压着头顶那条线
const HAIR = {
  mohawk: [[[3.3, 9.7], [2.7, 12.4], [4.6, 11.6], [5.2, 13.9], [6.8, 12.2], [8.3, 14], [9.3, 11.9], [11.6, 13], [11.4, 10.4], [13.4, 10.3], [12.1, 8], [13.4, 6.6], [11.3, 6], [10.6, 9.2], [8.4, 10.7], [5.6, 10.6]]],
  quiff: [[[3.2, 9.5], [1.5, 10.4], [0.9, 11.9], [1.9, 13.2], [3.9, 13.7], [6.6, 13.5], [9.4, 12.7], [11.6, 11], [12.6, 8.6], [12.4, 5.6], [11.2, 4.4], [10.4, 6.2], [10.2, 8.2], [8.4, 9.9], [5.6, 10.3]], [[7.4, 9.6], [8.9, 9], [8.7, 6.9], [7.6, 5.2], [7.2, 7.2]]],
  cap: [[[3.1, 9.35], [0.7, 9.2], [0.5, 9.75], [3.2, 10.3], [4.3, 12], [6.6, 13], [9.3, 12.7], [11.4, 11.2], [12.2, 9.1], [8, 9.5]]],
  long: [[[3.4, 9.3], [3.2, 10.7], [4.7, 12.4], [7.4, 13], [10.2, 12.4], [12.4, 10.6], [13.2, 7.5], [13, 3], [14, 0.4], [11.2, 1.4], [11.6, -0.6], [9.4, 1.6], [9.2, 6], [7.4, 9.4], [5.4, 10.2]]],
};
const oval = (x, z, a, b, n = 18) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * Math.PI * 2) * a, z + Math.sin((i / n) * Math.PI * 2) * b]);
export const WHO = {
  punk: { skin: blue, hair: red, cut: 'mohawk', paint: yellow, brow: black },
  crooner: { skin: red, hair: deep, cut: 'quiff', paint: cream, brow: black },
  coach: { skin: rust, hair: yellow, cut: 'cap', paint: cream, brow: black },
  metal: { skin: deep, hair: orange, cut: 'long', paint: red, brow: black },
};
// 一块画板。s 是左右，y 是离镜头多远
const board = (b, set, s, ink, loop, y, thick = 0.3, edge = black) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O }).prism(loop.map(([x, z]) => [s * x, z]), -y - thick, -y, { map: (x, z, w) => [x, -w, z], side: { ink: edge } });
export function skull(b, set, s, who) {
  const { skin, hair, cut, paint, brow } = WHO[who];
  board(b, set, s, skin, NECK, 0.95);
  board(b, set, s, skin, SKULL, 0.62);
  for (const loop of HAIR[cut]) board(b, set, s, hair, loop, 0.5, 0.2);
  // 眼睛、眉毛、耳朵，脸上一道闪电
  board(b, set, s, paint, [[5.6, 9.2], [6.9, 9.2], [6, 7.4], [6.9, 7.4], [4.6, 4.7], [5.2, 6.7], [4.3, 6.7]], 0.58, 0.04, paint);
  board(b, set, s, cream, oval(3.75, 7.5, 0.85, 0.72), 0.52, 0.08, black);
  board(b, set, s, black, oval(3.4, 7.45, 0.34, 0.42), 0.47, 0.04);
  board(b, set, s, brow, [[2.35, 8.25], [2.5, 8.75], [4.9, 9.05], [5, 8.6]], 0.47, 0.06);
  board(b, set, s, skin, oval(8.6, 6.4, 0.95, 1.2), 0.5, 0.12);
  board(b, set, s, brow, oval(8.5, 6.4, 0.42, 0.62), 0.48, 0.02);
  board(b, set, s, brow, oval(1.55, 5.62, 0.24, 0.13), 0.55, 0.05);
  // 嘴里
  board(b, set, s, black, THROAT, 1.02, 0.02);
  board(b, set, s, cream, [[1.95, 4.2], [4.9, 4.3], [4.9, 3.75], [2.1, 3.62]], 0.98, 0.03, cream);
}
export function jaw(b, set, s, who) {
  const { skin } = WHO[who];
  const rel = (l) => l.map(([x, z]) => [x - HINGE[0], z - HINGE[1]]);
  board(b, set, s, skin, rel(JAW), 0.66);
  board(b, set, s, cream, rel([[1.95, 3.6], [2.1, 4.35], [4.6, 4.3], [4.8, 3.6]]), 0.99, 0.02, cream);
}
export { HINGE };

// ── 两个人 ─────────────────────────────────────
const AWAY = 5.4; // 两张脸各往外退多远
const LIP = 0.95; // 球打在嘴上时，球心离贴着脸时的中轴多远
const apart = (t) => AWAY * smooth((t - V.FLIP - 4) / 44);
// 嘴张多大：来球之前张开，打出去那一下张到最大，再合上
export const gape = (mine, t) => mine.reduce((m, n) => {
  const k = t - n.at;
  return Math.max(m, k < -18 ? 0 : k < -4 ? 0.7 * smooth((k + 18) / 12) : k < 3 ? mix(0.7, 1, clamp((k + 1) / 4)) : 1 - smooth((k - 6) / 20));
}, 0);
// 舌头把球顶出去。每帧重画
export function tongue(b, play, mine, t, root) {
  const n = mine.find((m) => t < m.at + 12) ?? mine.at(-1);
  if (!n || t < n.at - 9 || t > n.at + 16) return;
  const { x } = stroke(play, mine, t, { kick: 1.5, pull: 1.6 });
  const tip = [n.q[0] + n.n[0] * x, n.q[1] + n.n[1] * x];
  const [rx, rz] = root;
  const mid = [mix(rx, tip[0], 0.6) - n.n[1] * 0.1, mix(rz, tip[1], 0.6) - 0.35];
  b.free();
  const at = (k) => { const [p, q] = [[mix(rx, mid[0], k), mix(rz, mid[1], k)], [mix(mid[0], tip[0], k), mix(mid[1], tip[1], k)]]; return [mix(p[0], q[0], k), 0.12, mix(p[1], q[1], k)]; };
  b.set({ ink: red, id: 70, cls: CLS.SET, s: 0, n: 0, fx: O, hub: O }).tube(Array.from({ length: 11 }, (_, i) => at((i / 10) * 0.9)), 0.42, 10);
  // 舌尖一块圆垫，正对着球
  const [c, d] = [n.n, [-n.n[1], n.n[0]]];
  b.set({ ink: orange, id: 71 }).prism(oval(0, 0, 0.36, 0.85, 16), -0.55, 0.4, { map: (u, w, z) => [tip[0] - c[0] * 0.36 + c[0] * u + d[0] * w, -z, tip[1] - c[1] * 0.36 + c[1] * u + d[1] * w], bottom: true, side: { ink: red } });
}
// 喊出去的声波：嘴前面一道道弧往外推
export function shout(b, hits, t, { speed = 0.95, far = 24 } = {}) {
  for (const n of hits) {
    const k = t - n.at;
    if (k <= 0 || k > 34) continue;
    const a0 = Math.atan2(n.n[1], n.n[0]);
    b.free();
    for (let i = 0; i < 3; i++) {
      const r = 1.6 + k * speed - i * 2;
      const w = 0.5 * (1 - r / far);
      if (r < 1.6 || w < 0.05) continue;
      b.set({ ink: i % 2 ? red : cream, id: 80 + i, cls: CLS.BURST, s: 1, n: 0, fx: O, hub: O });
      const P = (a, q) => [n.q[0] + Math.cos(a) * q, 1.6, n.q[1] + Math.sin(a) * q];
      const m = 10;
      for (let j = 0; j < m; j++) { const [p, q] = [j, j + 1].map((e) => a0 + mix(-0.5, 0.5, e / m)); const th = (e) => w * Math.sin((e / m) * Math.PI) ** 0.5; b.quad(P(p, r - th(j)), P(q, r - th(j + 1)), P(q, r + th(j + 1)), P(p, r + th(j))); }
    }
  }
}

const FIRST = { at: 14280, q: [-(AWAY * 0.62 + 1.6), 3.9], n: [0.96, 0.28] }; // 左边先开口喊一声
// ── 头一间：奖杯变两张脸 ───────────────────────────
const duet = (enter) => {
  const mouth = (at, s, o) => ({ at, p: [s * (AWAY + LIP), 3.9], by: 'mouth', id: s, ...o });
  const gentle = { g: [0, -0.02], drag: 0 };
  const play = new Rally({ up: 0, g: [0, -0.03], drag: 0.045, nodes: [
    { at: V.FROM, p: [0, REST], by: 'nose', n: [0, 1], ...gentle, gone: V.FLIP },
    { at: 14201, p: [0, REST], by: 'nose', ...gentle, gone: V.FLIP },
    { at: V.LOOK, p: [0, REST], by: 'nose', ...gentle, gone: V.FLIP },
    { at: V.FLIP, p: [0, REST], by: 'nose', g: [0, -0.02], drag: 0, gone: V.FLIP }, // 灯一翻，奖杯就没了，两张脸往两边退开
    { at: 14306, p: [0, 0.75], by: 'drum', drag: 0.06 }, mouth(14333, 1, { drag: 0.08 }), mouth(14359, -1),
    { at: 14386, p: [0, 0.75], by: 'drum' },
    mouth(14413, 1, { drag: 0.075 }), mouth(14439, -1, { drag: 0.075 }), { at: V.DIVE, p: [AWAY + LIP, 3.9] },
  ] });
  const level = { [V.FLIP]: 'mid', 14333: 'big', 14439: 'mid' };
  const hits = strikes(play, level);
  const cam = straight(0, CUP.fov, CUP.tall, 0, CUP.z - BASE);
  return { name: 'duet', play, hits, ...lens(play, hits, [{ from: V.FROM, cam, creep: 0 }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.day, seed: 141, ground: null, tail: { len: 10, inks: [cream, red] }, key: [-0.25, -0.9, 0.36],
    build(set, gears) {
      gears.add((b) => shape(b, set), (t) => ({ p: [0, 0, 0], show: t <= V.FLIP, cast: false }));
      // 杯影是两张脸中间漏出来的光。脸就在球这一层，黑成一片，球搁在两个鼻尖上
      gears.add((b) => { for (const s of [1, -1]) board(b, set, s, black, [...outline(0, TALL), [17, TALL], [17, 0]], FACE, 0.5); }, (t) => ({ p: [0, 0, 0], show: t <= V.FLIP, cast: false }));
      // 黑地里先睁开的两双眼睛
      gears.add((b) => { for (const s of [1, -1]) { board(b, set, s, cream, oval(3.75, 7.5, 0.85, 0.72), 0.52, 0.08, cream); board(b, set, s, black, oval(3.4, 7.3, 0.34, 0.42), 0.47, 0.04); } }, (t) => ({ p: [0, 0, 0], show: t > V.LOOK && t <= V.FLIP && !(t > 14240 && t < 14244), cast: false }));
      singer(set, gears, play, { s: -1, cast: ['punk'], calls: [FIRST] });
      singer(set, gears, play, { s: 1, cast: ['crooner', 'coach'], swaps: [14333] });
      const mine = play.hits.filter((n) => n.by === 'drum');
      const v = gears.glow(mine, { kick: 0.7, pull: 0.4 });
      gears.add((b) => barrel(b, set, { v, r: 2, h: 3, shell: red, hoop: yellow, cord: cream }), (t) => ({ p: [0, 0, 0.25 + stroke(play, mine, t, { kick: 0.7, pull: 0.4 }).x - 5 * (1 - smooth((t - 14272) / 18))], show: t > 14272, cast: false }));
    },
    sparks(b, t) {
      if (t <= V.FLIP) return;
      const said = play.hits.filter((n) => n.by === 'mouth');
      shout(b, [FIRST, ...said], t);
      for (const s of [1, -1]) tongue(b, play, said.filter((n) => n.id === s), t, [s * (HINGE[0] + apart(t) - 1.4), 3.2]);
    },
    look: {
      level: 1, squat: 0, sunk: false,
      sky: (t) => {
        if (t <= V.FLIP) return { top: black, low: black, horizon: 0.3 };
        const i = [V.FLIP, 14306, 14333, 14359, 14386, 14413, 14439].findLastIndex((f) => t > f);
        const [top, low] = [[yellow, yellow], [cream, yellow], [orange, yellow], [yellow, cream], [tint, cream], [orange, yellow], [cream, yellow]][i];
        return { top, low, horizon: 0.5, rays: RAYS(26, 1), turn: t * 0.002 };
      },
    },
  }) };
};
// 一个唱歌的人：头跟着挨打往后一仰，换人的时候整块板转一圈。flip 是倒挂着的，填他头朝下时脖子在多高
function singer(set, gears, play, { s, cast, swaps = [], calls = [], flip, away = apart, from = V.FLIP }) {
  const mine = [...calls, ...play.hits.filter((n) => n.by === 'mouth' && n.id === s)];
  const nose = play.hits.filter((n) => n.by === 'nose');
  const PIVOT = 7; // 板子绕着哪里转
  const side = flip === undefined ? s : -s; // 倒挂的那位是右边那张脸转半圈
  const pose = (t) => {
    const jolt = [...mine, ...nose].reduce((m, n) => { const k = t - n.at; return k <= 0 ? m : m + (n.by === 'nose' ? 0.3 : 0.9) * Math.exp(-k / 7) * Math.sin(k * 0.55); }, 0);
    const n = swaps.filter((f) => t > f + 4).length;
    const k = n ? smooth((t - swaps[n - 1] - 4) / 18) : 1;
    return { x: s * (away(t) + Math.max(0, jolt)), spin: k * Math.PI * 2, who: cast[Math.max(0, k > 0.25 ? n : n - 1)] };
  };
  const show = (t, who) => t > from && pose(t).who === who;
  const [z0, z1, half0] = flip === undefined ? [0, HINGE[1], 0] : [flip, flip - HINGE[1], Math.PI];
  for (const who of cast) {
    gears.add((b) => skull(b.place([-side * PIVOT, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 1), set, side, who), (t) => { const { x, spin } = pose(t); return { p: [x + s * PIVOT, 0, z0], turn: spin, tilt: half0, show: show(t, who), cast: false }; });
    gears.add((b) => jaw(b, set, side, who), (t) => {
      const { x, spin } = pose(t);
      const r = s * (HINGE[0] - PIVOT);
      return { p: [x + s * PIVOT + Math.cos(spin) * r, Math.sin(spin) * r, z1], turn: spin, tilt: half0 - side * rad(26) * gape(mine, t), show: show(t, who), cast: false };
    });
  }
}

// ── 第二间：一长串脸 ──────────────────────────────
// 一对对侧脸叠成一根柱子，中间空出来的也是一摞奖杯。球从上面掉下来，在鼻子、下巴、额头之间左右磕碰。
// 重拍上脸往前一顶把球抽走，两下之间是自己弹回来的。每顶一下，杯和脸就对调一次
const [DEEP, WAY] = [10.4, 3]; // 一张脸占多高，两边各退开多远
const FACE = -0.06; // 脸朝镜头的那一面有多近。球心在 0，板厚一个球径，球撞得到边
const TIP = { nose: [0.68, 5.68, 0.3], chin: [1.9, 2.47, 0.5], brow: [2.7, 8.35, 0.6] };
const DOWN = [[V.DIVE, 1, 0, 'nose'], [0, -1, 0, 'chin'], [14492, 1, 1, 'brow'], [0, -1, 1, 'nose'], [14518, 1, 1, 'chin'], [0, -1, 2, 'brow'], [14545, 1, 2, 'nose'],
  [14571, -1, 2, 'chin'], [0, 1, 3, 'brow'], [14597, -1, 3, 'nose'], [0, 1, 3, 'chin'], [14624, -1, 4, 'brow'], [0, 1, 4, 'nose'], [14651, -1, 4, 'chin'], [14677, 1, 5, 'brow'], [0, -1, 5, 'nose']];
const gullet = (enter) => {
  const spots = {};
  const nodes = DOWN.map(([at, s, k, what], i) => {
    const [x, z, r] = TIP[what];
    const on = `${what}${k}${s}`;
    spots[on] = { x: s * (WAY + x), y: z - k * DEEP, r };
    return { at: at || (DOWN[i - 1][0] + (DOWN[i + 1]?.[0] ?? V.DUO)) / 2, on, deg: s > 0 ? 180 : 0, by: 'face', id: `${k}${s}`, face: [k, s], ...(at ? {} : { soft: 0.62, natural: true }), ...(at === 14545 || at === 14651 ? { drag: 0.07 } : {}) };
  });
  nodes[0].n = [-0.94, 0.34];
  const play = new Rally({ up: 0, g: [0, -0.028], drag: 0.02, spots, nodes: [...nodes, { at: V.DUO, p: [0.4, -5 * DEEP + 0.6] }] });
  const level = { [V.DIVE]: 'big', 14492: 'low', 14545: 'mid', 14624: 'mid', 14651: 'mid' };
  const hits = strikes(play, level);
  const strong = play.hits.filter((n) => !n.natural);
  const z = (t) => soft((k) => [play.at(clamp(k, V.DIVE, V.DUO)).p[2]], t, 26)[0];
  const far = 11.6 / 2 / Math.tan(rad(28) / 2);
  const cam = (t) => fix([0, -far, z(t) - 0.6], [0, 0, z(t) - 0.6], 28, -6 * smooth((t - V.DIVE) / 40));
  const turned = (t) => strong.filter((n) => t > n.at).length % 2; // 这会儿看见的是脸还是杯
  return { name: 'gullet', play, hits, ...lens(play, hits, [{ from: V.DIVE, cam: dock(cam, enter, (t) => play.at(t).p, V.DIVE, 24, true) }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.day, seed: 151, ground: null, tail: { len: 10, inks: [cream, red] }, key: [-0.25, -0.9, 0.36],
    build(set, gears) {
      for (let k = -1; k < 7; k++) for (const s of [-1, 1]) {
        const mine = play.hits.filter((n) => n.face[0] === k && n.face[1] === s && !n.natural);
        const shove = (t) => (mine.length ? Math.max(-0.35, stroke(play, mine, t, { kick: 0.9, pull: 0.35 }).x) : 0);
        const at = (t) => [-s * shove(t) + s * WAY, 0, -k * DEEP];
        gears.add((b) => mask(b, set, s, (k + 8 + (s > 0 ? 0 : 1)) % 2, false), (t) => ({ p: at(t), show: !turned(t), cast: false }));
        gears.add((b) => mask(b, set, s, 0, true), (t) => ({ p: at(t), show: !!turned(t), cast: false }));
      }
    },
    look: {
      level: 1, squat: 0, sunk: false,
      sky: (t) => { const n = strong.filter((q) => t > q.at).length; const [top, low] = [[yellow, yellow], [cream, yellow], [yellow, orange], [tint, cream]][turned(t) ? 0 : 1 + (n >> 1) % 3]; return { top, low, horizon: 0.5, rays: RAYS(26, turned(t) ? 0 : 1), turn: t * 0.002 }; },
    },
  }) };
};
// 柱子上的一张脸，和球在同一层，轮廓就是球撞的那条边。dark 是只剩黑影的那一面
function mask(b, set, s, tone, dark) {
  const loop = [...outline(0, TALL), [3.8, DEEP], [17, DEEP], [17, 0]];
  if (dark) return board(b, set, s, black, loop, FACE, 1);
  const on = (ink, shape, up, thick, edge) => board(b, set, s, ink, shape, FACE - up, thick, edge);
  on(s > 0 ? [red, rust][tone] : [blue, deep][tone], loop, 0, 1);
  on(tone ? yellow : cream, [[5.6, 9.2], [6.9, 9.2], [6, 7.4], [6.9, 7.4], [4.6, 4.7], [5.2, 6.7], [4.3, 6.7]], 0.04, 0.04);
  on(cream, oval(3.75, 7.5, 0.85, 0.72), 0.1, 0.08, black);
  on(black, oval(3.4, 7.55, 0.34, 0.42), 0.15, 0.04);
  on(black, [[2.35, 8.25], [2.5, 8.75], [4.9, 9.05], [5, 8.6]], 0.15, 0.06);
  on(black, oval(1.55, 5.62, 0.24, 0.13), 0.07, 0.05);
  on(black, [[1.85, 4.12], [4.4, 4.3], [4.5, 4.12], [1.85, 3.98]], 0.07, 0.05);
}

// ── 第三间：一个正着、一个倒挂着 ──────────────────────
const HANG = 13.4; // 倒挂的那位脖子在多高
const upside = (enter) => {
  const [X, LOW, HIGH] = [AWAY + LIP, 3.9, HANG - 3.9];
  const up = (at, o) => ({ at, p: [-X, HIGH], by: 'mouth', id: -1, ...o });
  const down = (at, o) => ({ at, p: [X, LOW], by: 'mouth', id: 1, ...o });
  const drum = (at, o) => ({ at, p: [0, 0.75], by: 'drum', ...o });
  const play = new Rally({ up: 0, g: [0, -0.03], drag: 0.05, nodes: [
    drum(V.DUO, { n: [0, 1] }), up(14730, { drag: 0.075 }), down(14756, { drag: 0.075 }), up(14783), drum(14809), down(14836, { drag: 0.08 }), up(14862, { drag: 0.07 }), down(14889), { at: V.WHEEL, p: [-X, HIGH] },
  ] });
  const level = { 14756: 'big', 14862: 'big', 14889: 'mid' };
  const hits = strikes(play, level);
  const cam = straight(0, CUP.fov, CUP.tall - 0.35, 0, CUP.z - BASE);
  const still = () => AWAY;
  return { name: 'upside', play, hits, ...lens(play, hits, [{ from: V.DUO, cam: dock(cam, enter, (t) => play.at(t).p, V.DUO, 20) }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.day, seed: 161, ground: null, tail: { len: 10, inks: [cream, red] }, key: [-0.25, -0.9, 0.36],
    build(set, gears) {
      singer(set, gears, play, { s: -1, cast: ['metal', 'crooner'], swaps: [14862], flip: HANG, away: still, from: 0 });
      singer(set, gears, play, { s: 1, cast: ['coach', 'punk'], swaps: [14756], away: still, from: 0 });
      const mine = play.hits.filter((n) => n.by === 'drum');
      const v = gears.glow(mine, { kick: 0.7, pull: 0.4 });
      gears.add((b) => barrel(b, set, { v, r: 2, h: 3, shell: blue, hoop: yellow, cord: cream }), (t) => ({ p: [0, 0, 0.25 + stroke(play, mine, t, { kick: 0.7, pull: 0.4 }).x], cast: false }));
    },
    sparks(b, t) {
      const said = play.hits.filter((n) => n.by === 'mouth');
      shout(b, said, t);
      tongue(b, play, said.filter((n) => n.id === 1), t, [HINGE[0] + AWAY - 1.4, 3.2]);
      tongue(b, play, said.filter((n) => n.id === -1), t, [-(HINGE[0] + AWAY - 1.4), HANG - 3.2]);
    },
    look: {
      level: 1, squat: 0, sunk: false,
      sky: (t) => {
        const i = [V.DUO, 14730, 14756, 14783, 14809, 14836, 14862, 14889].findLastIndex((f) => t > f);
        const [top, low] = [[tint, cream], [tint, cream], [yellow, cream], [yellow, orange], [yellow, cream], [tint, cream], [tint, yellow], [cream, yellow], [orange, yellow]][i + 1];
        return { top, low, horizon: 0.5, rays: RAYS(26, 1), turn: -t * 0.002 };
      },
    },
  }) };
};

// ── 最后一间：计分轮 ─────────────────────────────
// 一整面记分牌。球在下面几个弹射柱之间来回弹，撞上左边的星轮，三个数字轮一起转起来，球从它们前面横飞过去，
// 再从右往左踩停止钮，踩一个停一个
const STOPS = [15197, 15180, 15153];
const REEL = { x: 4.5, z: 9.6, r: 5.2, w: 3.9, y: 5.9 };
const STAR = { x: -9.7, z: 8.4, r: 2.1 };
const KEYS = 6.0; // 停止钮的面在多高
const turnsOf = (t, k) => {
  const total = (5 - k) * Math.PI * 2 + 0.7 * Math.PI * 2; // 停在 7
  const [t0, t1] = [V.HIT + 1, STOPS[k]];
  if (t <= t0) return 0;
  if (t >= t1) return total + 0.1 * Math.exp(-(t - t1) / 5) * Math.sin((t - t1) * 0.9);
  const q = (t - t0) / (t1 - t0);
  return total * (1.35 * q - 0.35 * q * q);
};
const wheel = (enter) => {
  const spots = { a: { x: -6.4, y: 2.6, r: 1.1 }, b: { x: -1.6, y: 1.5, r: 1.1 }, c: { x: 3.6, y: 2.9, r: 1.1 }, d: { x: 8.8, y: 2.2, r: 1.1 }, star: { x: STAR.x, y: STAR.z, r: STAR.r } };
  const pin = (at, on, deg, o) => ({ at, on, deg, by: on === 'star' ? 'star' : 'post', ...o });
  const key = (at, k) => ({ at, p: [(k - 1) * REEL.x, KEYS + 0.5], by: 'key', id: k, born: V.HIT + 12 });
  const play = new Rally({ up: 0, g: [0, -0.03], drag: 0.04, spots, nodes: [
    pin(V.WHEEL, 'a', 70, { n: [0.45, 0.89] }), pin(14941, 'c', 110), pin(14968, 'd', 110), pin(14995, 'b', 60), pin(15021, 'a', 70), pin(15048, 'b', 100), pin(15074, 'd', 120), pin(15101, 'b', 110),
    pin(V.HIT, 'star', 330, { drag: 0.05 }), key(15153, 2), key(15180, 1), { at: V.TO, p: [-REEL.x, KEYS + 0.5] },
  ] });
  const level = { [V.WHEEL]: 'mid', 14968: 'mid', 15074: 'mid', [V.HIT]: 'big' };
  const hits = strikes(play, level);
  const last = 7.2;
  const path = glide([[V.WHEEL, 14.6, 0, 6.7], [15130, 14.6, 0, 6.7], [15196, last, -REEL.x + 0.08 * last * (16 / 9), KEYS + 0.5 + 0.1 * last], [V.TO, last, -REEL.x + 0.08 * last * (16 / 9), KEYS + 0.5 + 0.1 * last]]);
  // 最后一跳镜头跟着球落四成，接下一镜的那一刀球才不跳
  const cam = (t) => {
    const [[tall, x, z], [bx, , bz], k] = [path(t), play.at(Math.min(t, V.TO)).p, 0.4 * smooth((t - 15182) / 16)];
    return straight(0, 30, tall, x + k * (bx + REEL.x), z + k * (bz - KEYS - 0.5));
  };
  const strong = hits.filter((h) => h.level !== 'low');
  return { name: 'wheel', play, hits, ...lens(play, hits, [{ from: V.WHEEL, cam: dock(cam, enter, (t) => play.at(t).p, V.WHEEL, 22), calm: [15190, V.TO - 1] }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.neon, seed: 171, ground: null, tail: { len: 10 }, key: [-0.4, -0.72, 0.56],
    build(set, gears) { scoreboard(set, gears, play); },
    light: (t, l) => {
      const spin = t > V.HIT;
      if (l.kind === 'rim') return [spin ? ((l.group + Math.floor(t / 3)) % 3 ? 0.25 : 1.2) : (l.group + Math.floor((t - V.WHEEL) / 13.3)) % 2 ? 0.95 : 0.3, l.group % 2 ? 0 : 2];
      return 0.6;
    },
    look: {
      level: 1, squat: 0, sunk: false, floor: [10, 28, 0, 0], hub: [0, REEL.z],
      tints: (t) => TONES[strong.filter((h) => t >= h.at + 40).length % TONES.length],
      wash: (t) => {
        const i = strong.findLastIndex((h) => t >= h.at + 1 && t < h.at + 40);
        if (i < 0) return null;
        const [a, b] = TONES[(i + 1) % TONES.length];
        const { p, at } = strong[i];
        return { p: [p[0], p[2]], r: (t - at) * 2.4 + 0.5, a, b };
      },
      sky: { top: deep, low: blue, horizon: 0.4 },
    },
  }) };
};
const TONES = [[blue, deep, yellow], [red, rust, yellow], [blue, deep, yellow], [orange, red, yellow], [red, rust, yellow]];
function scoreboard(set, gears, play) {
  const paint = (b, ink, o) => b.set({ ink, id: set.id(), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O, ...o });
  const wall = (x, z, w) => [x, -w, z];
  const W = REEL.x + REEL.w / 2; // 三个窗口连框的半宽
  const [Z0, Z1] = [REEL.z - 2.25, REEL.z + 2.25];
  {
    // 底板，中间给数字轮开三个窗
    const b = set.at(0, 1).free();
    b.set({ ink: O, id: 3, cls: CLS.GROUND, s: 0, n: 1, fx: O, hub: O });
    const quad = (x0, z0, x1, z1) => { const n = [0, -1, 0]; const P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; const Q = P.map(([x, z]) => [x, 0.56, z]); b.tri(Q[0], Q[1], Q[2], n, n, n, P[0], P[1], P[2]); b.tri(Q[0], Q[2], Q[3], n, n, n, P[0], P[2], P[3]); };
    quad(-22, -6, 22, Z0); quad(-22, Z1, 22, 20); quad(-22, Z0, -W, Z1); quad(W, Z0, 22, Z1);
    for (const k of [0, 1]) quad(-W + REEL.w + k * REEL.x, Z0, -W + REEL.x + k * REEL.x, Z1);
    // 窗框
    for (const k of [-1, 0, 1]) {
      const [x0, x1] = [k * REEL.x - REEL.w / 2, k * REEL.x + REEL.w / 2];
      for (const [e, ink, w] of [[0.42, red, -0.54], [0.2, cream, -0.5]]) {
        paint(b, ink);
        for (const [p, q, u, v] of [[x0 - e, Z0 - e, x1 + e, Z0], [x0 - e, Z1, x1 + e, Z1 + e], [x0 - e, Z0, x0, Z1], [x1, Z0, x1 + e, Z1]]) b.prism([[p, q], [u, q], [u, v], [p, v]], w - 0.1, w, { map: wall, side: { ink } });
      }
    }
    // 顶上一道灯牌，灯泡沿外框跑
    const run = [];
    const [a, c, e, f] = [-W - 1.25, W + 1.25, Z0 - 1.05, Z1 + 1.05];
    for (let x = a; x < c; x += 0.97) run.push([x, e], [x, f]);
    for (let z = e + 0.9; z < f - 0.2; z += 0.92) run.push([a, z], [c, z]);
    b.place([0, 0.56, 0], [1, 0, 0], [0, 0, 1], [0, -0.2, 0], 1); // 灯泡压扁，球从跟前过不会蹭到
    run.forEach(([x, z], i) => bulb(set, b, [x, z, 0], 0.24, { kind: 'rim', group: Math.round(Math.atan2(z - REEL.z, x) * 9), plain: true, fx: O }));
    b.free();
  }
  // 数字轮
  for (const k of [0, 1, 2]) gears.add((b) => {
    const { r, w } = REEL;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) {
      const [p, q] = [j, j + 1].map((e) => ((i - 0.5 + e / 5) / 10) * Math.PI * 2);
      const P = (a, u) => [u, -Math.cos(a) * r, Math.sin(a) * r];
      const N = (a) => [0, -Math.cos(a), Math.sin(a)];
      b.set({ ink: i % 2 ? tint : blue, id: 30 + ((i * 3 + k) % 40), cls: CLS.SET, s: 0, n: 0, fx: O, hub: O });
      const h = w / 2;
      b.tri(P(p, -h), P(p, h), P(q, h), N(p), N(p), N(q)); b.tri(P(p, -h), P(q, h), P(q, -h), N(p), N(q), N(q));
      b.set({ ink: blue, id: 30 + ((i * 3 + k) % 40), cls: CLS.SKIN, s: -1, n: LAYER.digit + i });
      const G = (a, u) => [u, -Math.cos(a) * (r + 0.02), Math.sin(a) * (r + 0.02)];
      const g = 1.25;
      b.tri(G(p, -g), G(p, g), G(q, g), N(p), N(p), N(q), [0, j / 5], [1, j / 5], [1, (j + 1) / 5]); b.tri(G(p, -g), G(q, g), G(q, -g), N(p), N(q), N(q), [0, j / 5], [1, (j + 1) / 5], [0, (j + 1) / 5]);
    }
  }, (t) => ({ p: [(k - 1) * REEL.x, REEL.y, REEL.z], lean: turnsOf(t, k), cast: false }));
  // 星轮。八个圆头齿，球撞上一个齿，它就带着数字轮转起来
  const hit = play.hits.find((n) => n.at === V.HIT);
  const face0 = Math.atan2(hit.n[1], hit.n[0]);
  gears.add((b) => {
    const loop = Array.from({ length: 96 }, (_, i) => { const a = (i / 96) * Math.PI * 2; const q = STAR.r - 0.62 * (0.5 - 0.5 * Math.cos(a * 8)) ** 0.8; return [Math.cos(a) * q, Math.sin(a) * q]; });
    paint(b, yellow).prism(loop, -0.36, 0.36, { map: wall, bottom: true, side: { ink: red } });
    paint(b, red).prism(oval(0, 0, 1.05, 1.05, 30), 0.36, 0.5, { map: wall, side: { ink: red } });
    paint(b, cream).prism(oval(0, 0, 0.42, 0.42, 20), 0.5, 0.75, { map: wall, side: { ink: cream } });
    for (let k = 0; k < 8; k++) { const a = ((k + 0.5) / 8) * Math.PI * 2; paint(b, deep).prism(oval(Math.cos(a) * 0.72, Math.sin(a) * 0.72, 0.13, 0.13, 10), 0.5, 0.54, { map: wall, side: false }); }
  }, (t) => { const k = Math.max(0, t - V.HIT); return { p: [STAR.x, 0, STAR.z], tilt: -face0 + 5.2 * (1 - Math.exp(-k / 26)), cast: false }; });
  // 从星轮到数字轮的传动杆
  paint(set.at(0, 1), red).prism([[STAR.x, STAR.z - 0.35], [-W - 1.7, STAR.z - 0.35], [-W - 1.7, STAR.z + 0.35], [STAR.x, STAR.z + 0.35]], -0.5, -0.3, { map: wall, side: { ink: rust } });
  // 停止钮。球在下面弹的时候缩在墙里，按钮也压着，撞上星轮才一起弹出来
  const hide = (t) => (1 - clamp((t - V.HIT - 1) / 11)) ** 3;
  for (const k of [0, 1, 2]) {
    const mine = play.hits.filter((n) => n.by === 'key' && n.id === k);
    const v = mine.length ? gears.glow(mine, { kick: 0.5, pull: 0.1 }) : 0;
    const at = [(k - 1) * REEL.x, 0, KEYS];
    gears.add((b) => paint(b, cream).lathe([[1.15, -1.1], [1.15, -0.62], [0.9, -0.5]], 24, (x, y, z) => [x, y * 0.5, z]), (t) => ({ p: [at[0], hide(t) * 1.5, at[2]], cast: false }));
    gears.add((b) => { b.set({ ink: red, id: set.id(), cls: CLS.MECH, s: 2, n: v, fx: O, hub: O }).lathe([[0.86, -0.8], [0.86, -0.12], [0.7, 0], [0, 0.02]], 24, (x, y, z) => [x, y * 0.55, z]); }, (t) => ({ p: [at[0], hide(t) * 1.5, at[2] - 0.6 * hide(t) + (mine.length ? stroke(play, mine, t, { kick: 0.5, pull: 0.1 }).x : 0) - (t > STOPS[k] + 10 ? 0.3 : 0)], cast: false }));
  }
}
export const CONTACTS = (play) => [{ at: V.HIT, name: '计分轮', gap: (t) => { const { p } = play.at(t); return Math.hypot(p[0] - STAR.x, p[2] - STAR.z) - STAR.r - 0.5; } }];

export const rooms = [duet, gullet, upside, wheel];
