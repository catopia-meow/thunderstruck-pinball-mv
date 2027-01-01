// 打开渲染页。默认用 Chromium 自带的软件渲染，没有显卡也能跑。
// 有显卡的机器用 --browser 指定它的浏览器，或设环境变量 RENDER_BROWSER。没真正用上显卡就报错退出。
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

export const BROWSER = { browser: { type: 'string', default: process.env.RENDER_BROWSER ?? '' } };
const SOFT = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const GPU = ['--enable-features=Vulkan,CDPScreenshotNewSurface'];             // Playwright 自己带的同名开关会盖掉前面的，要写在一起

export async function openFilm({ height = 1080, samples = 8, browser: path = '', extra } = {}) {
  const server = await serve(0, extra);
  const { chromium } = createRequire(import.meta.url)('playwright');
  const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', ...(path ? GPU : SOFT)], ...(path && { executablePath: path }) });
  const page = await browser.newPage();
  const quit = (why) => {
    console.error(why);
    process.exit(1);
  };
  page.on('console', (m) => {
    if (/Context Lost/.test(m.text())) quit(m.text());
    if (['error', 'warning'].includes(m.type()) && !/GPU stall/.test(m.text())) console.error(m.text().slice(0, 1500));
  });
  page.on('pageerror', (e) => quit(e.stack ?? String(e)));
  const open = async (h = height, n = samples) => {
    await page.goto(`http://127.0.0.1:${server.address().port}/?render&h=${h}&n=${n}`);
    await page.waitForFunction('window.ready', null, { timeout: 180000 });
  };
  await open();
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  if (path && /SwiftShader|llvmpipe/i.test(gpu)) quit(`没有用上显卡：${gpu}`);
  return { page, open, gpu, close: () => Promise.all([browser.close(), new Promise((ok) => server.close(ok))]) };
}
