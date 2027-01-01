# 霹雳弹珠台 · Pinball Thunder

[English](README.en.md)　·　[制作与署名](CREDITS.md)　·　[镜头画廊](index.html)

**一颗钢珠，撞响整座城。** 吉他拨响，机台上的灯一排排亮起。第一声呐喊把钢珠送上红轨。等它冲出隧道，音箱已经长成了楼群。

[![钢珠飞过鼓面，左蓝右红两张脸隔空对唱](stills/cover.jpg)](stills/cover.jpg)

为 AC/DC《Thunderstruck》创作的非官方动画 MV。全片 **4 分 53 秒 · 1920 × 1080 · 60 fps · 17,580 帧**。这里收录无声的 Three.js 视觉工程、矢量原画、字形和成片静帧。录音、歌词、字幕和成片视频均未收录。

## 看镜头

把仓库下载为 ZIP，解压后双击根目录的 [index.html](index.html)。画廊可以离线使用，无需安装依赖。按 **← →** 切换十个镜头，点大图看原尺寸，点文件名读这个镜头的代码。右上角可以切换中英文。

| [F01798 · 出膛](film/src/stages/launch.js) | [F06731 · 撞进夜城](film/src/stages/entry.js) | [F12490 · 走不完的楼梯](film/src/stages/tower.js) |
| --- | --- | --- |
| [![撞针放球，红轨切开黑底](stills/f1798.jpg)](stills/f1798.jpg) | [![钢珠冲上城里的桥](stills/f6731.jpg)](stills/f6731.jpg) | [![首尾相接的错视楼梯](stills/f12490.jpg)](stills/f12490.jpg) |

### 0.9 秒，五次撞击

在画廊里选第 03 镜，打开「圈出钢珠」，按 **1–5** 看球怎么从左撞到右，再冲上去，沿原路打回来。

| [C · 04336](stills/f4336.jpg) | [E · 04350](stills/f4350.jpg) | [A · 04364](stills/f4364.jpg) | [E · 04377](stills/f4377.jpg) | [C · 04390](stills/f4390.jpg) |
| --- | --- | --- | --- | --- |
| ![左柱](stills/f4336.jpg) | ![右柱](stills/f4350.jpg) | ![上柱](stills/f4364.jpg) | ![右柱](stills/f4377.jpg) | ![左柱](stills/f4390.jpg) |

前两段各 14 帧，折返各 13 帧。一根撞环要 20 帧才缩回去，下一次撞击已经发生。镜头在这里停住，把加速留给钢珠。[五次接触的位置和帧号](film/src/plays.js#L202-L204)决定了动作的节奏，[球路求解](film/src/rally.js)再根据坡度和阻力算出两次接触之间的速度。

## 在本机画三帧

需要 Node.js 20 或更高版本、npm，以及能在终端运行的 FFmpeg。输出 MP4 时需要 FFmpeg 带有 libx264。默认由 Chromium 的 SwiftShader 渲染。

```sh
cd film
npm ci
npx playwright install chromium --only-shell
npm run render -- --frames 14452,4336,6731 --height 540 --samples 1 --out out/stills
```

三个 PNG 在 `film/out/stills/`。这些是 960 × 540 的单采样预览，画廊中的大图取自 1080p 成片。渲染器会跳过同名帧，改过画面后请换一个输出目录。

**逐帧查看**　在 `film/` 中运行 `npm run preview`，打开 [F14452](http://127.0.0.1:8173/?f=14452&h=540&n=1)。地址中 `f` 是帧号，`h` 是高度，`n` 是采样数。空格播放或暂停，方向键逐帧查看，按住 Shift 每次跳十帧。预览速度取决于机器性能。

**导出五连击**　在 `film/` 中运行下面两条命令。帧号从 0 开始，`--to` 指向第一帧不输出的画面，因此会得到 F04336 至 F04390 共 55 帧。

```sh
npm run render -- --from 4336 --to 4391 --height 360 --samples 1 --out out/rally
npm run encode -- --frames out/rally --from 4336 --to 4391 --mbps 12 --out out/rally.mp4
```

## 拆开机台

| 想改什么 | 从哪里开始 |
| --- | --- |
| 撞针、拨板和红轨 | [台面平面图](film/src/plan.js)以球径为单位。[球路](film/src/plays.js)和[台面图案](film/assets/2d/playfield/playfield.svg)共用这套坐标。 |
| 多球接力和隔空对唱 | [转盘](film/src/stages/relay.js)让三颗球换位。[对唱](film/src/stages/faces.js)让奖杯的轮廓变成两张脸。切镜点在[剪辑表](film/src/edl.js)。 |
| 网点、墨色和漫画字 | 从 [BANG 原画](film/assets/2d/words/bang.svg)看四种平涂色，经[分色](film/src/art.js)和[着色器](film/src/world-shaders.js)变成印刷网点。画廊使用的 [Pinball Press](type/PinballPress.ttf) 也附有[字形路径](type/press.json)。 |
