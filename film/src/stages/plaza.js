// 圆楼广场。红球刚落到街面就滚进三栋圆楼中间，楼跟弹射柱一样，挨一下就蹦起来把球抽给下一栋。
// 每撞一下，广场换一套灯色，身后的楼多长出一排。绕两圈，被抽进夜街。
import { LAYER } from '../art.js';
import { block, marquee } from '../kit.js';
import { Rally } from '../rally.js';
import { INK } from '../kit.js';
import { PAL } from './zones.js';
import { entryEnd } from './entry.js';
import { glide, kicks, land, lens, pitched, prop, room, strikes, suite, under, washes } from './room.js';

const { cream, tint, blue, deep, red, rust, yellow, orange } = INK;
const [FROM, TO] = [6928, 7113];
export const PLAZA_OUT = [0.42, 0.6]; // 临走时球在画面哪里，夜街从这里接

const plaza = (enter) => {
  // 先贴着球进来，拉开以后就停住
  const path = glide([[FROM, -5.6, -10.6, 8.2, -39], [6954, 0.4, -14.3, 15.4, -46.2]]);
  const cam = (t) => { const [x, y, z, p] = path(t); return pitched([x, y, z], p, 35.3); };
  const level = { 6954: 'mid', 6982: 'mid', 7009: 'mid', 7036: 'low', 7063: 'mid', 7091: 'mid' };
  const play = new Rally({ drag: 0.027, spots: { t: { x: 0.6, y: 8.2, r: 1.9 }, l: { x: -9.4, y: -2.2, r: 1.9 }, r: { x: 9.6, y: -2, r: 1.9 } }, nodes: [
    { at: FROM, p: under(cam(FROM), enter).slice(0, 2) },
    { at: 6954, on: 't', deg: 230, by: 'tower' },
    { at: 6982, on: 'l', deg: 30, by: 'tower' },
    { at: 7009, on: 'r', deg: 165, by: 'tower' },
    { at: 7036, on: 't', deg: 270, by: 'tower' },
    { at: 7063, on: 'l', deg: 20, by: 'tower' },
    { at: 7091, on: 'r', deg: 170, by: 'tower' },
    { at: TO, p: land({ from: FROM, cam, kicks: kicks(level) }, TO, PLAZA_OUT).slice(0, 2) },
  ] });
  const hits = strikes(play, level);
  const beats = [6954, 6982, 7009, 7036, 7063, 7091];
  return { name: 'plaza', play, hits, ...lens(play, hits, [{ from: FROM, cam }], enter), stage: (film) => room(film, {
    play, hits, C: PAL.night, seed: 88, gear: { l: { roof: 'd' } },
    build(set, g, C) {
      // 四周一圈矮楼，和每撞一下多立起来的一排高楼
      const house = (w, h, layer, sign) => (b, s) => {
        block(b, s, { w, d: 4, h, layer: LAYER.wall + layer, tile: 6, roof: C.a, trim: C.c, s: s.pick(4), fx: [0, 0, 0, 0] });
        if (sign !== undefined) marquee(b, s, sign, { y: -0.5, z: h * 0.4, h: 2.4, s: s.pick(4), fx: [0, 0, 0, 0] });
      };
      [[-19, 1, 6, 6], [-18, 8.5, 6, 8], [18.5, 1, 6, 7], [18, 8.5, 6, 6]].forEach(([x, y, w, h], i) => prop(set, house(w, h, i % 5, i % 2 ? i + 3 : undefined), x, y, { turn: x < 0 ? Math.PI / 2 : -Math.PI / 2 }));
      beats.forEach((at, i) => {
        for (let k = -2; k <= 2; k++) prop(set, house(6.2, 6 + i * 2.6 + ((k + i + 7) % 3) * 1.6, (i + k + 5) % 5, (i + k) % 2 ? (i * 5 + k + 9) % 16 : undefined), k * 7.4 + (i % 2) * 3.4, 15 + i * 6, { at: at + Math.abs(k), rigid: true });
      });
    },
    look: { floor: [9, 2.6, 0, 0], hub: [0.4, 1], sky: { top: deep, low: blue, horizon: 0.3 }, ...washes(hits, [[blue, deep, yellow], [red, rust, cream], [deep, blue, cream], [yellow, orange, blue], [blue, deep, yellow], [red, rust, cream], [cream, tint, red]], 2.8) },
  }) };
};
export const square = suite([plaza], () => entryEnd());
