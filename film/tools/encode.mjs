// 把逐帧 PNG 压成 60 fps 无声视频，两段式。--mbps 是平均码率，母版 80，峰值放到三倍，留给网点最密的几段。
//   npm run encode -- --frames out/frames --from 0 --to 17580 --mbps 80 --out out/film.mp4
//   npm run encode -- --frames out/frames --from 1530 --to 2070 --mbps 40 --out out/trial-1.mp4
// 单独编码需要拼接的片段时，用 --id 区分 H.264 参数集。
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { END } from '../src/timeline.js';

const { values: a } = parseArgs({ options: {
  frames: { type: 'string', default: 'out/frames' }, from: { type: 'string', default: '0' }, to: { type: 'string', default: String(END) },
  mbps: { type: 'string', default: '80' }, id: { type: 'string', default: '0' }, out: { type: 'string', default: 'out/film.mp4' },
} });
const count = a.to - a.from;
const lost = Array.from({ length: count }, (_, k) => k + Number(a.from)).filter((f) => !existsSync(join(a.frames, `${String(f).padStart(5, '0')}.png`)));
if (lost.length) throw new Error(`缺 ${lost.length} 帧，第一张是 F${lost[0]}`);

const tmp = mkdtempSync(join(tmpdir(), 'encode-'));
const draft = a.out.replace(/\.mp4$/, '.part.mp4');
const pass = (k, ...to) => {
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-start_number', a.from, '-i', join(a.frames, '%05d.png'), '-frames:v', String(count), '-an',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', 'slow', '-level:v', '5.1', '-x264-params', `stitchable=1:sps-id=${a.id}`, '-b:v', `${a.mbps}M`, '-maxrate', `${a.mbps * 3}M`, '-bufsize', `${a.mbps * 3}M`, '-g', '60', '-pass', String(k), '-passlogfile', join(tmp, 'pass'), ...to], { stdio: 'inherit' });
  if (r.status) throw new Error(`ffmpeg 退出码 ${r.status}`);
};
pass(1, '-f', 'null', '-');
pass(2, '-movflags', '+faststart', draft);
renameSync(draft, a.out);
rmSync(tmp, { recursive: true });
console.log(`${a.out}　${count} 帧`);
