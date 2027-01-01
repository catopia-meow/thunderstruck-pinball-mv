// 离线逐帧渲染。一帧一张 PNG，文件名是全片帧号，写完才改成正式文件名。
//   npm run render -- --from 1530 --to 2070 --out out/frames
//   npm run render -- --range 2067-2203,2419-3068 --out out/frames    几段一起画，左闭右开
//   npm run render -- --frames 1797,1851 --out out/stills
// 已有的帧跳过，中断了再跑同一条命令就接着画。改过工程就换个目录，或先删掉受影响的帧。
// 几份同时画，各加 --shard 0/3、1/3、2/3。压成片用 tools/encode.mjs。
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { BROWSER, openFilm } from './browser.mjs';
import { END } from '../src/timeline.js';

const { values: a } = parseArgs({ options: {
  ...BROWSER, from: { type: 'string', default: '0' }, to: { type: 'string', default: String(END) }, frames: { type: 'string' }, range: { type: 'string' },
  out: { type: 'string', default: 'out/frames' }, height: { type: 'string', default: '1080' }, samples: { type: 'string', default: '8' },
  shard: { type: 'string', default: '0/1' },
} });
const height = Number(a.height);
const width = Math.round((height * 16) / 9);
const file = (f, end = '.png') => join(a.out, String(f).padStart(5, '0') + end);
const run = (from, to) => Array.from({ length: to - from }, (_, k) => k + Number(from));
const list = a.frames ? a.frames.split(',').map(Number) : a.range ? a.range.split(',').flatMap((r) => run(...r.split('-'))) : run(a.from, a.to);
const [part, parts] = a.shard.split('/').map(Number);
const todo = list.filter((f, k) => k % parts === part && !existsSync(file(f)));
await mkdir(a.out, { recursive: true });

// 浏览器交来一帧的像素就开始压缩，同时画下一帧，最多攒四帧
const saving = new Set();
function save(f, raw) {
  const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-',
    '-vf', 'vflip', '-pix_fmt', 'rgb24', '-frames:v', '1', '-update', '1', file(f, '.part.png')], { stdio: ['pipe', 'inherit', 'inherit'] });
  p.stdin.end(raw);
  const job = new Promise((ok, no) => p.on('close', (c) => (c ? no(new Error(`F${f} 没存成，ffmpeg 退出码 ${c}`)) : ok(rename(file(f, '.part.png'), file(f)))))).finally(() => saving.delete(job));
  saving.add(job);
}

if (todo.length) {
  const film = await openFilm({ height, samples: a.samples, browser: a.browser, extra: async (req, res) => {
    if (req.method !== 'POST') return false;
    const raw = [];
    for await (const c of req) raw.push(c);
    save(Number(req.url.slice(1)), Buffer.concat(raw));
    res.writeHead(204).end();
    return true;
  } });
  console.log(film.gpu);
  const t0 = Date.now();
  for (const [k, f] of todo.entries()) {
    await film.page.evaluate(async (n) => { await fetch(`/${n}`, { method: 'POST', body: film.draw(n).read() }); }, f);
    while (saving.size > 3) await Promise.race(saving);
    if (k % 60 === 59) {
      const each = (Date.now() - t0) / (k + 1) / 1000;
      console.log(`第 ${part + 1} 份，共 ${parts} 份　每帧 ${each.toFixed(2)} 秒　还剩 ${todo.length - k - 1} 帧，约 ${Math.ceil(((todo.length - k - 1) * each) / 60)} 分钟`);
    }
  }
  await Promise.all(saving);
  await film.close();
}
