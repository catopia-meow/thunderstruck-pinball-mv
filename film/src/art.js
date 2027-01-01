// 取用 assets/2d 的矢量原稿，换算成色版覆盖率。
// 原稿只有墨蓝、旧纸、灯黄、信号红四种平涂色，蓝、红、黄各对一块版，旧纸就是不着墨。
import * as THREE from 'three';
import { FIELD, STREETS, BLOCKS } from './plan.js';

const FLAT = [
  { hex: '#101C36', rgb: [16, 28, 54], ink: [1, 0, 0, 0] },
  { hex: '#F6E3BA', rgb: [246, 227, 186], ink: [0, 0, 0, 0] },
  { hex: '#FFB425', rgb: [255, 180, 37], ink: [0, 0, 1, 0] },
  { hex: '#E0372E', rgb: [224, 55, 46], ink: [0, 1, 0, 0] },
];
const inkOf = (hex) => FLAT.find((f) => f.hex === hex).ink;

// 台面贴图盖住的世界范围，单位 D
export const SHEET = { x: -16, y: -16, w: 82, h: 62, scale: 64 };
// 侧板《歪拱门》的宽和左下角。四周接镜像，画幅边缘对得上
const PANEL = { x: -7, y: -8.5, w: 64, h: 36 };

const BOARDS = ['01-spark', '02-coil', '03-bank', '04-split', '05-spires', '06-arc', '07-towers', '08-woofer', '09-drop', '10-portal', '11-stack', '12-slingshot', '13-loop', '14-triad', '15-bracket', '16-return'];
const WALLS = ['01-tower', '02-cones', '03-shutter', '04-tube', '05-console', '06-relay'];
const PINS = ['pin-1-anvil', 'pin-2-fang', 'pin-3-crown'];
// 牌子和卡片在数组贴图里的顺序。招牌 0 到 15，字牌接在后面；楼面 0 到 5，路牌、挡片、闸的正反面接在后面
export const WORDS = ['bang', 'boom', 'klang', 'krak', 'rattle', 'slam', 'thud', 'wham'];
export const GATES = ['sign-front', 'sign-back', 'flap-front', 'flap-back', 'gate-front', 'gate-back'];
export const LAYER = { board: 2, glass: 47, field: 48, panel: 49, word: 2 + BOARDS.length, wall: 50, gate: 50 + WALLS.length, card: 100, digit: 101, tilt: 111, crowd: 112 };

const load = async (path) => {
  const r = await fetch(`./assets/2d/${path}.svg`);
  if (!r.ok) throw new Error(`缺素材 ${path}.svg`);
  return r.text();
};
const parse = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml');

// 栅格化。keep 只留下某一个分组
async function raster(svg, keep) {
  const doc = parse(svg);
  if (keep) for (const g of [...doc.documentElement.children]) if (g.id !== keep) g.remove();
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}
const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
const pixels = (g) => g.getImageData(0, 0, g.canvas.width, g.canvas.height).data;
// 贴图第一行是下沿，图要倒着放。fx、fy 为 -1 时镜像
function place(g, img, x, y, w, h, fx = 1, fy = 1) {
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.scale(fx, -fy);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
}

// 边缘像素是两种平涂色的混合，按比例分到两块版上。透明通道清零，留给调用者
function toPlates(p) {
  const key = (r, g, b) => (r << 16) | (g << 8) | b;
  const plate = (f) => f.ink.slice(0, 3).map((v) => v * 255);
  const seen = new Map(FLAT.map((f) => [key(...f.rgb), plate(f)]));
  const nearest = (c) => {
    let best = Infinity;
    let out;
    for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
      const [u, v] = [FLAT[a].rgb, FLAT[b].rgb];
      const d = v.map((x, i) => x - u[i]);
      const q = c.map((x, i) => x - u[i]);
      const w = Math.min(1, Math.max(0, (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)));
      const e = q.reduce((m, x, i) => m + (x - w * d[i]) ** 2, 0);
      if (e < best) {
        best = e;
        const [m, n] = [plate(FLAT[a]), plate(FLAT[b])];
        out = m.map((x, i) => Math.round(x + (n[i] - x) * w));
      }
    }
    return out;
  };
  for (let i = 0; i < p.length; i += 4) {
    const k = key(p[i], p[i + 1], p[i + 2]);
    let o = seen.get(k);
    if (!o) seen.set(k, (o = nearest([p[i], p[i + 1], p[i + 2]])));
    [p[i], p[i + 1], p[i + 2]] = o;
    p[i + 3] = 0;
  }
  return p;
}

// 台面：侧板铺满，红轨两侧留一道黑边和一道米白，透明通道是墨版
async function ground(lines) {
  const [W, H] = [SHEET.w * SHEET.scale, SHEET.h * SHEET.scale];
  const begin = () => {
    const g = sheet(W, H);
    g.scale(SHEET.scale, SHEET.scale);
    g.translate(-SHEET.x, -SHEET.y);
    return g;
  };
  const g = begin();
  for (const name of ['field', 'subject', 'marks']) {
    const img = await raster(await load(`look/panel-${name}`));
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) place(g, img, PANEL.x + i * PANEL.w, PANEL.y + j * PANEL.h, PANEL.w, PANEL.h, i ? -1 : 1, j ? -1 : 1);
  }
  const p = toPlates(pixels(g));
  // 三遍描边，红通道当墨，绿通道当米白
  const m = begin();
  m.lineJoin = m.lineCap = 'round';
  for (const [width, colour] of [[4.3, '#f00'], [4.0, '#0f0'], [3.4, '#f00']]) {
    m.lineWidth = width;
    m.strokeStyle = colour;
    m.beginPath();
    for (const l of lines) l.forEach(([x, y], i) => (i ? m.lineTo(x, y) : m.moveTo(x, y)));
    m.stroke();
  }
  const q = pixels(m);
  for (let i = 0; i < p.length; i += 4) {
    const a = q[i + 3] / 255;
    if (!a) continue;
    p[i] = p[i] * (1 - a) + q[i] * a;
    p[i + 1] *= 1 - a;
    p[i + 2] *= 1 - a;
    p[i + 3] = q[i] * a;
  }
  return { data: new Uint8Array(p.buffer), width: W, height: H };
}

// 多张同尺寸的图叠成数组贴图。透明通道是 glow 那一组的形状，也就是会发光的部分
async function stack(paths, width, height) {
  const data = new Uint8Array(width * height * 4 * paths.length);
  for (const [i, [path, glow]] of paths.entries()) {
    const svg = await load(path);
    const [g, m] = [sheet(width, height), sheet(width, height)];
    g.fillStyle = FLAT[0].hex;
    g.fillRect(0, 0, width, height);
    place(g, await raster(svg), 0, 0, width, height);
    place(m, await raster(svg, glow), 0, 0, width, height);
    const [p, q] = [toPlates(pixels(g)), pixels(m)];
    for (let k = 3; k < p.length; k += 4) p[k] = q[k];
    data.set(p, i * width * height * 4);
  }
  return { data, width, height, depth: paths.length };
}

// 计分字和人影。计分字先垫底板，人影只取外形
async function cards(size) {
  const list = [['score/base'], ...Array.from({ length: 10 }, (_, i) => ['score/base', `score/digit-${i}`]), ['score/base', 'score/tilt']];
  const crowd = Array.from({ length: 10 }, (_, i) => `crowd/spectator-${String(i + 1).padStart(2, '0')}`);
  const data = new Uint8Array(size * size * 4 * (list.length + crowd.length));
  const g = sheet(size, size);
  let at = 0;
  const push = (p) => {
    data.set(p, at);
    at += p.length;
  };
  for (const paths of list) {
    g.fillStyle = FLAT[0].hex;
    g.fillRect(0, 0, size, size);
    for (const path of paths) place(g, await raster(await load(path)), 0, 0, size, size);
    const p = toPlates(pixels(g));
    for (let k = 3; k < p.length; k += 4) p[k] = 255;
    push(p);
  }
  for (const path of crowd) {
    g.clearRect(0, 0, size, size);
    place(g, await raster(await load(path)), 0, 0, size, size);
    push(pixels(g));
  }
  return { data, width: size, height: size, depth: list.length + crowd.length };
}

// 侧板整幅，铺追拍场景的台面
async function panel(w, h) {
  const g = sheet(w, h);
  for (const name of ['field', 'subject', 'marks']) place(g, await raster(await load(`look/panel-${name}`)), 0, 0, w, h);
  return { data: new Uint8Array(toPlates(pixels(g))), width: w, height: h, options: { wrap: THREE.MirroredRepeatWrapping } };
}

// 台面全图：街道和街区按总平面垫底，彩绘叠在上面
async function field(w, h) {
  const g = sheet(w, h);
  g.fillStyle = FLAT[1].hex;
  g.fillRect(0, 0, w, h);
  g.scale(w / FIELD.w, h / FIELD.h);
  const way = (l) => {
    g.beginPath();
    l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  for (const s of STREETS) {
    g.setLineDash([]);
    g.strokeStyle = '#101C36';
    g.lineWidth = s.w;
    way(s.line);
    g.strokeStyle = '#F6E3BA';
    g.lineWidth = 0.09;
    g.setLineDash([0.5, 0.4]);
    way(s.line);
  }
  g.fillStyle = '#FFB425';
  for (const b of BLOCKS) g.fillRect(b.x - b.w / 2 - 0.12, b.y - b.h / 2 - 0.12, b.w + 0.24, b.h + 0.24);
  g.setTransform(1, 0, 0, 1, 0, 0);
  place(g, await raster(await load('playfield/playfield')), 0, 0, w, h);
  return { data: new Uint8Array(toPlates(pixels(g))), width: w, height: h };
}
async function glass(w, h) {
  const g = sheet(w, h);
  for (const name of ['sky', 'fist', 'foreground']) place(g, await raster(await load(`backglass/${name}`)), 0, 0, w, h);
  return { data: new Uint8Array(toPlates(pixels(g))), width: w, height: h };
}
// 看台灯阵的灰阶稿，按画幅坐标取亮度，颜色照背箱主画。v 从上往下量。返回 [亮度, 颜色]，0 黄、1 米白、2 红
export async function lampMap(w = 192, h = 108) {
  const read = async (names) => {
    const g = sheet(w, h);
    for (const n of names) g.drawImage(await raster(await load(`backglass/${n}`)), 0, 0, w, h);
    return pixels(g);
  };
  const [p, q] = [await read(['lamp-map']), await read(['sky', 'fist', 'foreground'])];
  const hue = (c) => {
    const d = FLAT.map((f) => f.rgb.reduce((m, x, i) => m + (x - c[i]) ** 2, 0));
    return [0, 1, 0, 2][d.indexOf(Math.min(...d))];
  };
  return (u, v) => {
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return [0, 0];
    const i = (Math.floor(v * h) * w + Math.floor(u * w)) * 4;
    return [p[i] / 255, hue(q.slice(i, i + 3))];
  };
}
// 举灯手在画幅里的位置
export async function lampHands() {
  const r = await fetch('./assets/2d/crowd/lamps.csv');
  return (await r.text()).trim().split(/\r?\n/).slice(1).map((l) => l.split(',')).map(([, x, y]) => [Number(x) / 1024, 1 - Number(y) / 1024]);
}

// 灯箱外形，以画幅高为 1，中心在原点。描边宽 33，外形往外让半个线宽
async function boardShape(path) {
  const svg = await load(path);
  const loop = trace(svg.match(/<path d="([^"]+)"/)[1]);
  const grow = [0, 1].map((k) => {
    const m = Math.max(...loop.map((p) => Math.abs(p[k])));
    return (m + 16.5) / m / 384;
  });
  return { loop: loop.map(([x, y]) => [x * grow[0], -y * grow[1]]).reverse(), rim: inkOf(svg.match(/stroke="(#[0-9A-F]{6})" stroke-width="13"/)[1]) };
}

// 墨线只有一种颜色，留透明通道就够
async function strokes(path, size) {
  const g = sheet(size, size);
  place(g, await raster(await load(path)), 0, 0, size, size);
  return { data: new Uint8Array(pixels(g).filter((_, i) => i % 4 === 3)), width: size, height: size, options: { format: THREE.RedFormat } };
}

// 路径折成点列。只认原稿用到的直线写法
function trace(d) {
  const out = [];
  let [x, y] = [0, 0];
  for (const [, c, rest] of d.matchAll(/([MLHVZ])([^MLHVZ]*)/gi)) {
    const n = (rest.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const rel = c !== c.toUpperCase();
    const k = c.toUpperCase();
    if (k === 'Z') break;
    for (let i = 0; i < n.length; i += k === 'H' || k === 'V' ? 1 : 2) {
      if (k !== 'V') x = n[i] + (rel ? x : 0);
      if (k !== 'H') y = n[k === 'V' ? i : i + 1] + (rel ? y : 0);
      out.push([x, y]);
    }
  }
  return out;
}

// 撞针三组零件，每组第一块是外形，其余是面漆。坐标换成针尖在原点、朝 +x，单位是原稿像素
async function pin(path) {
  const doc = parse(await load(path));
  const part = (id) => [...doc.getElementById(id).children].flatMap((el) => {
    const v = (k) => Number(el.getAttribute(k));
    const loops = el.tagName === 'rect'
      ? [[[v('x'), v('y')], [v('x') + v('width'), v('y')], [v('x') + v('width'), v('y') + v('height')], [v('x'), v('y') + v('height')]]]
      : el.tagName === 'circle'
        ? [Array.from({ length: 14 }, (_, i) => [v('cx') + v('r') * Math.cos((i / 7) * Math.PI), v('cy') + v('r') * Math.sin((i / 7) * Math.PI)])]
        : el.getAttribute('d').split(/(?=M)/).filter(Boolean).map(trace);
    return loops.map((loop) => ({ ink: inkOf(el.getAttribute('fill')), loop: ccw(loop.map(([x, y]) => [-y, 128 - x])) }));
  });
  return { head: part('head'), shaft: part('shaft'), base: part('base') };
}
function ccw(loop) {
  const area = loop.reduce((m, p, i) => m + p[0] * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * p[1], 0);
  return area > 0 ? loop : loop.slice().reverse();
}

// 造布景要用的轮廓
export async function loadShapes() {
  return { map: await lampMap(), hands: await lampHands(), pins: await Promise.all(PINS.map((n) => pin(`look/${n}`))), boards: await Promise.all(BOARDS.map((n) => boardShape(`marquees/${n}`))) };
}
export async function loadSheets(lines) {
  return {
    ground: await ground(lines),
    boards: await stack([...BOARDS.map((n) => [`marquees/${n}`, 'light']), ...WORDS.map((n) => [`words/${n}`, 'face'])], 1024, 512),
    walls: { ...(await stack([...WALLS.map((n) => [`facades/${n}`, 'windows']), ...GATES.map((n) => [`gates/${n}`, 'light'])], 1024, 1024)), options: { wrap: THREE.RepeatWrapping } },
    cards: await cards(512),
    panel: await panel(4096, 2304),
    field: await field(4096, 1946),
    glass: await glass(2048, 1152),
    strokes: await strokes('look/impact-2', 2560),
  };
}
