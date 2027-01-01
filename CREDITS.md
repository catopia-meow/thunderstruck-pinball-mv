# 霹雳弹珠台 · Pinball Thunder

[简体中文](README.md)　·　[English](README.en.md)

为 AC/DC《Thunderstruck》创作的非官方动画 MV。

An unofficial animated music video for *Thunderstruck* by AC/DC.

## 创作分工 · Production

| 署名 | 分工 | Role |
| --- | --- | --- |
| catopia-meow | 创意、策划、艺术指导、审片意见 | Concept, production planning, art direction and editorial feedback |
| Claude | 导演、分镜、三维建模、材质、灯光、动画、Three.js 工程与渲染 | Direction, storyboards, modeling, materials, lighting, animation, Three.js implementation and rendering |
| Codex | 音乐时间轴、二维美术、漫画字、审片、英文字幕设计与展示页 | Cue timing, 2D art, lettering, review, English subtitle design and gallery |

## 图像与文字 · Artwork and type

[72 份矢量图](film/assets/2d/)为本片绘制。握球的姿势参考了使用 OpenAI 图像生成工具为本片制作的造型稿，背箱和灯阵分别用路径重绘。其余插画、图标、字牌和纹样直接用矢量路径设计。[Pinball Press](type/) 从机台上的漫画字牌扩展而来。静帧均取自本片无字幕版。

The [72 SVGs](film/assets/2d/) were drawn for the film. A pose study made with OpenAI’s image generation tool informed the hand holding the ball. The backglass and lamp matrix use separate vector drawings. The other illustrations, icons, signs and patterns were drawn directly as paths. [Pinball Press](type/) expands the cabinet lettering into a display face. The stills come from the film without lyric subtitles.

## 工具与授权 · Tools and rights

[Three.js](https://github.com/mrdoob/three) 0.188.0 (MIT) · [Playwright](https://github.com/microsoft/playwright) 1.63.0 (Apache-2.0) · [Node.js](https://nodejs.org/) · [Chromium](https://www.chromium.org/) · [FFmpeg](https://ffmpeg.org/)

依赖版本见[锁文件](film/package-lock.json)。渲染和编码工具需另行安装。仓库仅含无声视觉工程及展示内容，未收录歌曲录音、歌词、字幕或成片视频。未为本项目的代码、美术、字形和静帧指定再利用许可。

See the [lockfile](film/package-lock.json) for npm dependencies. Render and encoding tools are installed separately. The repository contains the silent visual project and gallery. It excludes the recording, lyrics, subtitles and finished video. No reuse license has been selected for the project code, artwork, type or stills.
