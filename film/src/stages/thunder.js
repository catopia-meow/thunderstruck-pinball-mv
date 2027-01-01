// 喊声九间屋子，F2067 到 3890。每声雷占两下：第一下球撞进新屋子，屋子当场变样，球泄了劲；第二下机关把它加倍打出去。
// 九间的玩法、朝向和镜头各不相同，机关的外形还是那十组零件，后面城市里认得出来。
import { CLS, FX } from '../geom.js';
import { LAYER } from '../art.js';
import { INK, card, plastic } from '../kit.js';
import { Rally, face } from '../rally.js';
import { PAL } from './zones.js';
import { trace } from '../gear.js';
import { seen } from '../world.js';
import { clamp, mix, smooth } from '../timeline.js';
import { fix, glide, kicks, land, lens, pitched, prop, room, shatter, strikes, suite, under, unfold, washes } from './room.js';

const { cream, tint, blue, deep, black, red, rust, yellow, orange, pink } = INK;
// 四块 [x, y, deg] 里挑着用的小工具：把球心退回到接触面上
const back = (p, deg) => [p[0] - Math.cos((deg * Math.PI) / 180) * 0.5, p[1] - Math.sin((deg * Math.PI) / 180) * 0.5];
const loud = (hits) => hits.filter((h) => h.level !== 'low');

// ── 一 黑屋 ──────────────────────────────────────
// 灯全灭，只看得见桩子的轮廓。撞到哪根，哪根就亮，亮了不再灭
const dark = (enter) => {
  const [from, to] = [2067, 2203];
  const cam = fix([1.5, -13.2, 13.6], [0, -0.3, 0], 40);
  const play = new Rally({ drag: 0.02, nodes: [
    { at: from, p: under(cam, enter).slice(0, 2), by: 'post', id: 'first', r: 1.3, n: [-0.8, -0.6] },
    { at: 2094, p: [-3.6, -2.6], by: 'peg' },
    { at: 2121, p: [-8, -0.6], by: 'post', id: 'left', r: 1.5 },
    { at: 2148, p: [3.24, 3.96], by: 'peg' },
    { at: 2176, p: [8.4, 1.6], by: 'post', id: 'right', r: 1.5 },
    { at: to, p: [-2.9, -3.2] },
  ] });
  const hits = strikes(play, { 2121: 'mid', 2176: 'mid' });
  return { name: 'dark', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.bone, seed: 10, base: 0.55, gear: { post: { dark: 0.3 } },
    // 每撞亮一根，屋子跟着亮一层
    look: { level: (t) => [2121, 2176].reduce((v, at) => (t <= at ? v : v + 0.2 * clamp((t - at) / 2) + 0.4 * Math.exp(-(t - at - 1) / 7)), 0.17), floor: [0, 1, 0, 0], sky: { top: black, low: deep } },
  }) };
};

// ── 二 线圈 ──────────────────────────────────────
// 灯全亮，一排铜线圈从台面里弹起来。四支撞杆轮着捅，球横着满场跑
const coil = (enter) => {
  const [from, to] = [2203, 2419];
  const cam = fix([-2.2, -13.6, 12.2], [0.2, 0.4, 0], 40, -3);
  const level = { 2203: 'mid', 2229: 'big', 2282: 'mid', 2337: 'mid', 2391: 'mid' };
  const play = new Rally({ drag: 0.02, spots: { a: { x: -10.2, y: 0.5, r: 1.5 }, b: { x: 9.7, y: 0.7, r: 1.5 } }, nodes: [
    { at: from, p: under(cam, enter).slice(0, 2), by: 'pad', n: [0.2, 0.98], gone: 2240 },
    { at: 2229, on: 'a', deg: 9, by: 'plunger' },
    { at: 2256, p: [2.6, 4.8], by: 'peg' },
    { at: 2282, on: 'b', deg: 180, by: 'plunger' },
    { at: 2309, p: [-2.4, -3.6], by: 'peg' },
    { at: 2337, on: 'a', deg: -20, by: 'plunger' },
    { at: 2364, p: [3.4, -4.6], by: 'peg' },
    { at: 2391, on: 'b', deg: 190, by: 'plunger', drag: 0.05 },
    { at: to, p: land({ from, cam, kicks: kicks(level) }, to, [0.28, 0.756]).slice(0, 2) },
  ] });
  const hits = strikes(play, level);
  return { name: 'coilRoom', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.brass, seed: 11, gear: { plunger: { k: 0.85 }, pad: { tall: 0.78 } },
    build(set, g, C) {
      [[-10, 8.6], [-4.4, 9.4], [1.2, 9.8], [6.8, 9.4], [12.4, 8.6]].forEach(([x, y], i) => prop(set, 'coil', x, y, { C, at: from + Math.abs(i - 2) * 2 }));
      [[-14, 15], [-7, 16], [0, 17], [7, 16], [14, 15]].forEach(([x, y], i) => prop(set, (b) => plastic(set, b, C, set.pick(16), { h: 4.6, z: 2.2 }), x, y, { at: from + 1 + i * 2 }));
    },
    look: { floor: [2, 3.2, 0.5, 0.5], slant: 0.5, sky: { top: cream, low: yellow }, ...washes(loud(hits).slice(1), [[yellow, orange, cream], [orange, red, cream]]) },
  }) };
};

// ── 三 纸盆 ──────────────────────────────────────
// 侧着看。两只朝天的大喇叭把球顶上半空，顶上一口钟再把它拍下来。右边那只立得陡些，两回来球都落得进纸盆。背后一整面转片墙，每下重音翻一次
// 最后一翻翻出来的是一幅画，画着下一间屋子。喇叭沉下去，镜头推到画面撑满，球飞进画里，画就成了真的
const WALL = { cols: 12, rows: 5, y: 7, z: 0.3, tall: 14, wide: (14 * 16) / 9 };
const cone = (enter) => {
  const [from, to] = [2419, 2635];
  const wide = [0, -21, 5.2];
  const end = [0, WALL.y - WALL.tall / 2 / Math.tan((18.5 * Math.PI) / 180), WALL.z + WALL.tall / 2];
  const path = glide([[2608, ...wide, Math.atan2(0.4, 21) * 57.29578], [to, ...end, 0]]);
  const cam = (t) => { const [x, y, z, p] = path(t); return pitched([x, y, z], p, 37); };
  const level = { 2419: 'mid', 2444: 'big', 2499: 'mid', 2553: 'mid', 2608: 'mid' };
  const start = under(cam(from), enter, { y: 0 }).filter((_, i) => i !== 1);
  const play = new Rally({ up: 0, drag: 0.03, g: [0, -0.006], spots: { a: face(...back(start, 62), 62), b: face(6.5, 2.8, 132), bell: { x: 0, y: 11.9, r: 1.3 } }, nodes: [
    { at: from, p: start, by: 'cone', id: 'a', n: [0.47, 0.88], g: [0, -0.026] },
    { at: 2444, on: 'a', u: 0.5, by: 'cone' },
    { at: 2472, on: 'bell', deg: -90, by: 'post' },
    { at: 2499, on: 'b', u: 0.5, by: 'cone' },
    { at: 2526, on: 'bell', deg: -90, by: 'post' },
    { at: 2553, on: 'a', u: 0.5, by: 'cone' },
    { at: 2580, on: 'bell', deg: -90, by: 'post' },
    { at: 2608, on: 'b', u: 0.5, by: 'cone', drag: 0.012, deep: (t) => (WALL.y - 0.5) * smooth((t - 2608) / (to - 2608)) },
    { at: to, p: [-5.2, 8.6] },
  ] });
  const hits = strikes(play, level);
  const strong = loud(hits);
  const turned = (t) => strong.filter((h) => t >= h.at).length;
  const words = [18, 19, 201]; // BANG、BOOM，最后是下一间屋子的画面
  const down = (t) => -9 * smooth((t - 2611) / 15);
  return { name: 'coneRoom', play, hits, window: (t) => (t >= 2600 ? to : undefined), ...lens(play, hits, [{ from, cam, calm: [2612, 2633] }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.carnival, seed: 12, gear: { a: { r: 2.5, wide: 6, down }, b: { r: 2.5, wide: 6, down }, bell: { hue: 'd', kick: 0.5, down: (t) => -down(t) } },
    // 一面墙三套字，翻回花纹那一面的时候换下一套
    on: (act, t) => { const n = strong.filter((h) => t > h.at + 12).length; return act === `w${Math.min(words.length - 1, n >> 1)}`; },
    build(set, g) {
      const v = g.slot((t) => { const n = turned(t); return [n, 1, 0, n ? t - strong[n - 1].at : 1e4]; });
      const { cols, rows, y, tall, wide: across } = WALL;
      const [w, h] = [across / 8, tall / rows];
      words.forEach((word, i) => {
        for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
          const [x, z] = [(c - (cols - 1) / 2) * w, WALL.z + r * h];
          const b = set.at(x, 1, `w${i}`).free();
          b.at = { s: x, side: 1 };
          const uv = [(c - 2) / 8, r / rows, (c - 1) / 8, (r + 1) / rows];
          const mid = c > 1 && c < cols - 2;
          card(b, set, { x, y, z: z + 0.02, w: w - 0.04, h: h - 0.04, d: 0.24, layer: LAYER.board + 5, back: mid ? word : i < 2 ? word : LAYER.board + 9, side: blue, s: -1, fx: [FX.TURN, v, Math.hypot(c - 5.5, r - 2) * 0.9, 0], hub: [x, y + 0.12, z + h / 2, 0], uv: word === 201 || !mid ? uv : [(c - 2) / 8, r / rows, (c - 1) / 8, (r + 1) / rows], over: true });
        }
      });
    },
    look: { floor: [3, 2.4, 0, 0.5], tints: [cream, red, yellow], sky: { top: pink, low: cream } },
  }) };
};

// ── 四 拨板 ──────────────────────────────────────
// 站在玩家的位置看：两根大拨板横在眼前，球打进深处，再朝脸滚回来
const bat = (enter) => {
  const [from, to] = [2635, 2852];
  const cam = fix([0, -13.4, 10.2], [0, 2.4, 0], 36);
  const level = { 2635: 'mid', 2661: 'big', 2716: 'mid', 2770: 'mid', 2824: 'mid' };
  const start = under(cam, enter).slice(0, 2);
  // 开头那一下打在胶垫下半截，F2744 落回来的一下在上半截，所以整条往上接长
  const [x, y] = back(start, -12).map((v, i) => v + [0.208, 0.978][i] * 1.5);
  const play = new Rally({ drag: 0.02, g: [0, -0.003], spots: { l: { x: -6, y: -0.5, hand: 1 }, r: { x: 6, y: -0.5, hand: -1 }, wall: face(x, y, -12, 2.4), peg: { x: 5.5, y: 2.9, r: 0.42 } }, nodes: [
    { at: from, p: start, by: 'pad', id: 'wall', n: [0.978, -0.208] },
    { at: 2661, on: 'l', d: 3.4, deg: 80, by: 'bat', show: { stay: false } },
    { at: 2681, p: [4.2, 9], by: 'peg', r: 0.7, natural: true },
    { at: 2699, on: 'peg', deg: 160, by: 'peg', natural: true },
    { at: 2716, on: 'r', d: 3.4, deg: 100, by: 'bat' },
    { at: 2736, p: [-2.2, 9], by: 'peg', r: 0.7, natural: true },
    { at: 2744, on: 'wall', u: 0.5, by: 'pad', natural: true },
    { at: 2770, on: 'l', d: 3.4, deg: 80, by: 'bat', drag: 0.05 },
    { at: 2790, p: [0.4, 10.4], by: 'post', id: 'mid' },
    { at: 2809, on: 'peg', deg: 150, by: 'peg' },
    { at: 2824, on: 'r', d: 3.4, deg: 100, by: 'bat' },
    { at: to, p: [-3.4, 9] },
  ] });
  const hits = strikes(play, level);
  return { name: 'batRoom', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    // 板面压低，球贴在板子后面挨打的时候也露出大半个
    play, hits, C: PAL.signal, seed: 13, gear: { bat: { tall: 0.52 } },
    build(set, g, C) {
      [[-11, 6], [11, 6], [-13, 12], [13, 12]].forEach(([x, y]) => prop(set, 'bumper', x, y, { C }));
      [[-9, 17], [0, 18], [9, 17]].forEach(([x, y]) => prop(set, 'target', x, y, { C }));
    },
    look: { floor: [4, 5, 0.9, 0.5], sky: { top: yellow, low: orange }, ...washes(loud(hits).slice(1), [[red, rust, cream], [rust, yellow, cream]]) },
  }) };
};

// ── 五 针板 ──────────────────────────────────────
// 开头是一张印着圆点的平面，镜头一拉，圆点全是高针的针头。球在针林里一路往下掉，被两边的大柱子来回抽
const pins = (enter) => {
  const [from, to] = [2852, 3068];
  const cam = unfold([0, 0, 0], [-89.9, 5], [-64.1, 40], 13.3, 2856, 2884);
  const level = { 2852: 'mid', 2878: 'big', 2933: 'mid', 2987: 'mid', 3041: 'mid' };
  const start = under(cam(from), enter).slice(0, 2);
  const play = new Rally({ drag: 0.016, g: [0, -0.013], nodes: [
    { at: from, p: start, by: 'peg', n: [-0.9, 0.3] },
    { at: 2878, p: [-7.8, 2], by: 'post', id: 'a', r: 1.3 },
    { at: 2906, p: [3.4, -4.4], by: 'peg' },
    { at: 2933, p: [8.6, -5.8], by: 'post', id: 'b', r: 1.3 },
    { at: 2960, p: [-2.8, -11.6], by: 'peg' },
    { at: 2987, p: [-8.4, -12.8], by: 'post', id: 'c', r: 1.3 },
    { at: 3014, p: [3, -18.2], by: 'peg' },
    { at: 3041, p: [8.4, -19.4], by: 'post', id: 'd', r: 1.3, drag: 0.055 },
    { at: to, p: [-3.6, -24.6] },
  ] });
  const hits = strikes(play, level);
  return { name: 'pinRoom', play, hits, ...lens(play, hits, [{ from, cam, follow: { k: [0, 0.88, 0], late: 8 } }], enter), stage: (film) => room(film, {
    // 正俯视的时候光也从头顶来，没有影子。镜头斜下来，影子跟着从圆点底下拉长
    play, hits, C: PAL.bone, seed: 14, key: (t) => { const k = smooth((t - 2858) / 26); return [-0.42 * k, -0.46 * k, 0.78]; },
    build(set) {
      // 针错开排满，只给球路让出身位
      const path = Array.from({ length: (to - from) * 2 }, (_, i) => play.spot(from + i / 2));
      const solid = play.hits.map((n) => play.body(n));
      for (let r = 0; r < 20; r++) for (let c = -8; c <= 8; c++) {
        const [x, y] = [c * 2.1 + (r % 2) * 1.05, 9 - r * 2];
        if (path.some((p) => Math.hypot(p[0] - x, p[1] - y) < 0.95) || solid.some((o) => Math.hypot(o.at[0] - x, o.at[1] - y) < o.r + 1)) continue;
        prop(set, (b) => {
          b.set({ ink: cream, id: set.id(), cls: CLS.SET, s: 0, n: 0 }).lathe([[0.15, 0], [0.15, 1.7]], 10);
          b.set({ ink: yellow, id: set.id() }).lathe([[0.15, 1.6], [0.36, 1.72], [0.36, 1.9], [0, 1.98]], 16);
        }, x, y);
      }
    },
    look: { floor: [2, 3.6, 0.6, 0], slant: 0.4, ...washes(loud(hits).slice(1), [[red, rust, cream], [blue, deep, cream]]) },
  }) };
};

// ── 六 对打 ──────────────────────────────────────
// 平涂蓝底。两枚大针隔着球对捅，一下比一下离得远，球一趟比一趟快
const duel = (enter) => {
  const [from, to] = [3068, 3284];
  const cam = fix([0, -17, 9.5], [0, 0.6, 0.4], 38);
  const level = { 3068: 'mid', 3095: 'big', 3148: 'mid', 3202: 'mid', 3257: 'mid' };
  const [x, y] = under(cam, enter);
  const play = new Rally({ drag: 0.026, nodes: [
    { at: from, p: [x, y], by: 'needle', id: 'l', n: [1, 0], drag: 0.05 },
    { at: 3095, p: [x + 5.6, y + 0.3], by: 'needle', id: 'r', drag: 0.05 },
    { at: 3123, p: [-6.2, y - 0.3], by: 'needle', id: 'l' },
    { at: 3148, p: [5, y + 0.2], by: 'needle', id: 'r' },
    { at: 3175, p: [-6, y - 0.2], by: 'needle', id: 'l' },
    { at: 3202, p: [6.4, y + 0.3], by: 'needle', id: 'r' },
    { at: 3230, p: [-4.4, y - 0.3], by: 'needle', id: 'l', gone: 3250 },
    { at: 3257, p: [6.6, y], by: 'needle', id: 'r' },
    { at: to, p: land({ from, cam, kicks: kicks(level) }, to, seen(TOP.cam(), [...FIRST, 0.5])).slice(0, 2) },
  ] });
  const hits = strikes(play, level);
  return { name: 'duelRoom', play, hits, ...lens(play, hits, [{ from, cam }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.paper, seed: 40, gear: { needle: { k: 3 }, l: { k: 3, turn: 0, leave: 3240 }, r: { k: 3, turn: 180, from } },
    look: { floor: [10, 22, 0, 0.5], hub: [0, y], sky: { top: blue, low: blue }, ...washes(loud(hits).slice(1), [[blue, deep, blue], [red, rust, red]]) },
  }) };
};

// ── 七 闪电 ──────────────────────────────────────
// 平涂放射条，正对着从头顶看，每下重音换一次底色，收在墨蓝上。球走过的线留在纸上，两百多帧画完一道闪电
const BOLT = [[-10.7, -3.2], [5.6, -5.2], [1.5, 0], [7.7, 0.95], [10.7, 3.2], [-5.6, 5.2], [-1.5, 0]];
const TOP = { eye: [0, 0, 19.2], cam: () => pitched(TOP.eye, -90, 40) };
const FIRST = [-6.6, -1.3]; // 让开线，画完这道闪电最后一笔从旁边过
const bolt = (enter) => {
  const [from, to] = [3284, 3500];
  const cam = TOP.cam();
  const level = { 3284: 'mid', 3310: 'big', 3365: 'mid', 3419: 'mid', 3473: 'mid' };
  const [A, R, , K, B, L] = BOLT;
  const play = new Rally({ drag: 0.024, spots: { mid: { x: 0, y: 0, r: 1 } }, nodes: [
    { at: from, p: FIRST, by: 'peg', n: [0.1, -0.995] },
    { at: 3310, p: A, by: 'needle', id: 'A' },
    { at: 3338, p: R, by: 'peg' },
    { at: 3365, on: 'mid', deg: 0, by: 'post' },
    { at: 3390, p: K, by: 'peg' },
    { at: 3419, p: B, by: 'needle', id: 'B' },
    { at: 3447, p: L, by: 'peg' },
    { at: 3473, on: 'mid', deg: 180, by: 'post' },
    { at: to, p: A },
  ] });
  const hits = strikes(play, level);
  return { name: 'boltRoom', play, hits, ...lens(play, hits, [{ from, cam, creep: 0, calm: [3476, 3498] }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.bone, seed: 41, tail: { wide: 0.46, inks: [yellow, cream], id: 13 },
    gear: { needle: { k: 2.6, tip: blue, far: 9 }, A: { from: 3290 }, B: { from: 3396 } },
    sparks: (b, t) => trace(b, play, t, { wide: 0.2, since: 3310 }),
    look: { floor: [10, 16, 0, 0], hub: [0, 0], ...washes(loud(hits).slice(1), [[red, rust, red], [blue, deep, blue], [red, rust, red], [orange, red, orange], [blue, deep, blue]]) },
  }) };
};

// ── 八 迎面 ──────────────────────────────────────
// 刚才那间屋子只是一张纸。闪电画完，纸沿着线掉下去，镜头跟着球从洞里钻下来，底下还有一间
// 平涂黄底，镜头对着台面深处。大针把球朝脸上捅过来，砸裂镜头前的玻璃再弹回去
const PAPER = { x: 4, y: 10, z: 9 };
const NEXT = [-1.4, 8]; // 掉下去以后头一根大针在哪等着
// 闪电的尖比球窄，球压着尖掉下去，顺着它走的方向把尖冲开一截圆头的口子。纸上的洞和掉下去的那片都按这个剪
const CUT = (() => {
  const [A, R] = BOLT;
  const way = ([x, y]) => Math.atan2(y - A[1], x - A[0]);
  const a = way(NEXT.map((v, i) => v - [PAPER.x, PAPER.y][i]));
  const [r, near, far] = [0.53, 0.4, 1.25];
  const arc = (s, from, to, n) => Array.from({ length: n + 1 }, (_, i) => { const k = a + mix(from, to, i / n); return [A[0] + Math.cos(a) * s + Math.cos(k) * r, A[1] + Math.sin(a) * s + Math.sin(k) * r]; });
  // 圆头前半圈和闪电的一条边交在多大角度
  const meet = (p) => { const b = way(p) - a; return b + Math.asin((far * Math.sin(b)) / r); };
  return [...arc(far, meet(BOLT.at(-1)), Math.PI / 2, 6), ...arc(near, Math.PI / 2, 1.5 * Math.PI, 14), ...arc(far, -Math.PI / 2, meet(R), 3), ...BOLT.slice(1)];
})();
const glass = (enter, prev) => {
  const [from, to] = [3500, 3715];
  const above = prev.view(from - 0.01);
  const top = [PAPER.x, PAPER.y, PAPER.z].map((v, i) => v + above.eye[i]);
  const path = glide([[from, ...top], [3507, top[0] - 0.8, top[1] - 0.4, top[2] - 3], [3521, 0.2, 7.2, PAPER.z - 0.4], [3543, 0, -10, 3.4]]);
  const nod = glide([[from, -90], [3513, -87], [3521, -74], [3528, -47], [3543, -7.6]]);
  const cam = (t) => { const [x, y, z] = path(t); return pitched([x, y, z], nod(t)[0], mix(above.fov, 40, clamp((t - from) / 12))); };
  const low = cam(3600);
  const level = { 3500: 'mid', 3527: 'big', 3580: 'mid', 3608: 'mid', 3634: 'mid', 3688: 'mid' };
  // 朝镜头来的时候越飞越高，弹回去再落到台面上
  const [up, down] = [(a, b, h) => (t) => h * clamp((t - a) / (b - a)) ** 1.6, (a, b, h) => (t) => h * (1 - clamp((t - a) / (b - a)) ** 1.6)];
  // 最后一下朝玻璃去，落在画面上的位置和离镜头多远都由下一间定
  const last = (() => {
    const [x, y, z] = under(low, bowlAt(200), { y: low.eye[1] + 9.2 });
    return { p: [x, y], h: z - 0.5 };
  })();
  const play = new Rally({ drag: 0.022, nodes: [
    { at: from, p: [PAPER.x + BOLT[0][0], PAPER.y + BOLT[0][1]], by: 'paper', high: PAPER.z, n: [1, 0], rise: (t) => PAPER.z * (1 - clamp((t - from) / 16) ** 2), drag: 0.03 },
    { at: 3527, p: NEXT, by: 'needle', id: 'm', rise: up(3527, 3554, 2) },
    { at: 3554, p: [-2.6, -4.5], by: 'glass', high: 2, rise: down(3554, 3572, 2), show: { stay: false } }, // 爆花垫在球后面，球弹回去也看得见
    { at: 3580, p: [-5, 2.6], by: 'needle', id: 'l', drag: 0.045 },
    { at: 3608, p: [7.5, 9.6], by: 'post', id: 'far', drag: 0.045 },
    { at: 3634, p: [5.6, 3.4], by: 'needle', id: 'r' },
    { at: 3662, p: [-6.6, 6.4], by: 'peg' },
    { at: 3688, p: [-1.2, 9.4], by: 'needle', id: 'm', rise: up(3688, to, last.h) },
    { at: to, p: last.p },
  ] });
  const hits = strikes(play, level);
  // 纸上每一点印的是刚才画面里的哪一处
  const uv = ([x, y]) => { const [u, v] = seen(above, [x, y, 0]); return [u, 1 - v]; };
  const print = { ink: cream, cls: CLS.SKIN, s: -1, n: 201, fx: [0, 0, 0, 0], hub: [0, 0, 0, 0] };
  const edge = 14.4;
  return { name: 'glassRoom', play, hits, window: (t) => (t < 3592 ? from - 0.01 : undefined), ...lens(play, hits, [{ from, cam, calm: [3694, 3713] }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.signal, seed: 42, gear: { needle: { k: 3, tip: red, shaft: blue }, m: { from: 3512 }, l: { from: 3560, leave: 3590 }, r: { from: 3614, leave: 3644 } },
    build(set, g) {
      // 挖掉闪电的那张纸，和掉下去的闪电
      g.add((b) => b.set({ ...print, id: 14 }).prism([[-edge, -8.1], [edge, -8.1], [edge, 8.1], [-edge, 8.1]], 0, 0, { holes: [CUT], uv, side: false }), (t) => ({ p: [PAPER.x, PAPER.y, PAPER.z], show: t < 3532, cast: false }));
      g.add((b) => b.set({ ...print, id: 15 }).prism(CUT, -0.1, 0, { uv, bottom: true, side: { ink: cream, id: 16, cls: CLS.SET, s: 0, n: 0 } }), (t) => {
        // 球压着的那一头先往下掉，整片斜过来，露出底下一道亮黄的闪电
        const k = clamp((t - from - 0.5) / 15);
        return { p: [PAPER.x, PAPER.y, mix(PAPER.z, 0.03, k * k) - 2.4 * clamp((t - 3580) / 11) ** 2], tilt: -1.15 * Math.sin(Math.min(1, k * 1.05) ** 0.7 * Math.PI), show: t < 3592, cast: k >= 1 };
      });
    },
    look: { floor: [6, 2.6, 0, 0.5], slant: Math.PI / 2, sky: { top: orange, low: yellow, rays: [0.889, 0.62, 30, 1], horizon: 0.55 }, ...washes(loud(hits).slice(1), [[yellow, orange, cream], [orange, red, cream]]) },
  }) };
};

// ── 九 碗 ────────────────────────────────────────
// 刚才整个画面印在玻璃上，球一头撞碎，碎片朝脸上飞过去，后面是平涂米白的这一间
// 球掉进一圈围墙里，被大针抽得贴着墙飞转，最后从缺口冲进球道
const BOWL = { cam: () => fix([0, -6, 13.4], [0, 0, 0], 40), R: 4.1, y: 0.2 };
const onRim = (deg) => [Math.cos((deg * Math.PI) / 180) * BOWL.R, BOWL.y + Math.sin((deg * Math.PI) / 180) * BOWL.R];
const bowlAt = (deg) => seen(BOWL.cam(), [...onRim(deg), 0.5]);
const bowl = (enter) => {
  const [from, to] = [3715, 3891];
  const cam = BOWL.cam();
  const level = { 3715: 'mid', 3742: 'big', 3795: 'mid', 3850: 'mid' };
  // 贴着墙滚：从 a 度滚到 b 度，出手后按阻力慢下来
  const lap = (t0, t1, a, b, c) => (t) => onRim(a + ((b - a) * (1 - Math.exp(-c * (t - t0)))) / (1 - Math.exp(-c * (t1 - t0))));
  // 刚撞碎玻璃的时候球还贴着镜头，跟着碎片一起落下来，落到墙根再贴着滚
  const HIGH = 3.6;
  const p0 = under(cam, enter, { z: 0.5 + HIGH }).slice(0, 2);
  const slide = lap(from, 3742, 196, 255, 0.004);
  const play = new Rally({ drag: 0.02, nodes: [
    { at: from, p: p0, by: 'pane', gone: from + 1, high: HIGH, n: [0, -1], rise: (t) => HIGH * (1 - clamp((t - from) / 12) ** 2), way: (t) => { const k = smooth((t - from) / 13); return slide(t).map((v, i) => mix(p0[i], v, k)); } },
    { at: 3742, p: onRim(255), by: 'needle', way: lap(3742, 3795, 255, 745, 0.014) },
    { at: 3795, p: onRim(745), by: 'needle', way: lap(3795, 3850, 745, 1190, 0.03) },
    { at: 3850, p: onRim(1190), by: 'post', born: 3838, drag: 0.04 },
    { at: 3877, p: [-2.9, -2.4], by: 'peg', born: 3856 },
    { at: to, p: land({ from, cam, kicks: kicks(level) }, to, [0.42, 0.6]).slice(0, 2) },
  ] });
  const hits = strikes(play, level);
  const { cams, exit, view } = lens(play, hits, [{ from, cam }], enter);
  const pieces = shatter(from, enter, 43);
  return { name: 'bowlRoom', play, hits, cams, exit, view, window: (t) => (t < pieces.until ? from - 0.01 : undefined), stage: (film) => room(film, {
    play, hits, C: PAL.bone, seed: 43, tail: { len: 14, inks: [yellow, red] },
    gear: { needle: { k: 2.6, shaft: blue }, F3742: { from: 3733, leave: 3750 }, F3795: { from: 3786, leave: 3803 }, post: { from: 3838 }, F3877: { from: 3856 } },
    build: (set, g) => g.rim({ at: [0, BOWL.y], r: BOWL.R + 0.5 }),
    sparks: (b, t) => pieces.draw(b, t, view(t)),
    look: { floor: [9, 1.6, 0, 0.5], hub: [0, BOWL.y], ...washes(loud(hits).slice(1), [[cream, tint, red], [yellow, cream, red]]) },
  }) };
};

export const thunder = suite([dark, coil, cone, bat, pins, duel, bolt, glass, bowl], [0.6918, 0.2718]);
