[中文说明](#中文说明)

# BLACK HORIZON

During development you can also run `node tools/serve.mjs` from this directory and open http://localhost:5180 in Chrome or Edge. The first load takes about 20 seconds (generating materials, compiling shaders). No dependencies need to be installed, and no network connection is required.

Double-click `START-GAME.bat` to launch (uses built-in Windows components, nothing to install). Do not close the black console window while playing.

Controls: P or Esc to pause, P to resume - WASD to move - Shift to sprint - Space to jump - Ctrl or C to crouch - Left click to shoot - Hold right click to aim (tap it, or press F, to stay aimed) - R to recharge.
Shooting energy cores, abandoned vehicles, and storage tanks will cause explosions. These can chain-react and also damage you.

Switch between 中文 and English on the start or pause screen; the game remembers your choice.

| File | Contents |
| --- | --- |
| src/main.js | Main loop, player feel, waves, and missions |
| src/pipeline.js | HDR pipeline: SSAO, SSR, volumetric light, Bloom, shockwaves, motion blur, ACES |
| src/fx.js | GPU particles, raymarched flipbooks, explosions, hit effects, decals |
| src/common.js | Wet ground, puddles, ripples |
| src/level.js, vehicles.js, textures.js, sky.js | Scene, vehicles, procedural PBR materials, sky |
| src/enemies.js, weapon.js, physics.js, audio.js | Robot AI, weapons, collision and pathfinding, audio |

Dev tools: `tools/qwen.mjs` (Qwen direct file writing), `tools/shot.cjs` (Edge automated testing and screenshots, requires the server to be running first), `tools/test-*.js` (test scenes), `tools/raytest.mjs` (checks the raycast code against brute force). Debug object is `window.__bh`.

Known limitations: SSR only applies to the ground; distant models have no simplified versions, only small details are hidden; glass cracks and sheds fragments when hit, but whole panes do not break.

## Authors

- **Jack Ouyang**: concept, direction and playtesting
- **Claude** (Anthropic): rendering, explosions, gameplay, integration and testing
- **Qwen4** (running locally through Q-Set Studio): level, enemies, vehicles, weapon, textures, audio and physics code

## How long it took

**About 81 minutes of AI working time in total**, from the first prompt to the GitHub push. Qwen4's 13.6 minutes are included in that.

| Stage | Time |
|---|---|
| Reading the prompt, then building and testing the first full version | about 60 min |
| Aiming | about 2 min |
| Pause key, big explosions, destructible vehicles and the Windows launcher | about 15 min |
| Launcher test, browser fix, git, GitHub and questions | about 4 min |
| **Total** | **about 81 min** |

| | Time spent | Tokens written |
|---|---|---|
| **Qwen4** | 13.6 min of generating, over 12 calls | about 333,000 |
| **Claude** | the other 67 min or so, including running and testing the game | about 167,000 |

Qwen4 wrote about two thirds of the tokens in about one sixth of the time, at roughly 400 tokens per second on a local PC with an RTX 4090.

Token figures are approximate and cover output only, not what the models read. Jack's own time (playing, reviewing and typing) is not counted.

---

# 中文说明

开发时也可以在本目录执行 `node tools/serve.mjs`，用 Chrome 或 Edge 打开 http://localhost:5180 。首次加载约 20 秒（生成材质、编译着色器）。不需要安装依赖，也不联网。

双击 `START-GAME.bat` 即可启动（Windows 自带组件，无需安装）；玩的时候不要关黑色窗口。

操作：P 或 Esc 暂停，P 继续 · WASD 移动 · Shift 奔跑 · Space 跳跃 · Ctrl 或 C 下蹲 · 左键射击 · 按住右键瞄准（轻点右键或按 F 锁定） · R 补充。
射击能源核心、废弃车辆和储罐会引爆，可连锁，也会伤到自己。

在开始或暂停界面可以切换中文和 English，游戏会记住你的选择。

| 文件 | 内容 |
| --- | --- |
| src/main.js | 主循环、玩家手感、波次和任务 |
| src/pipeline.js | HDR 管线：SSAO、SSR、体积光、Bloom、冲击波、动态模糊、ACES |
| src/fx.js | GPU 粒子、光线步进生成的 Flipbook、爆炸、命中特效、贴花 |
| src/common.js | 湿地面、积水、涟漪 |
| src/level.js, vehicles.js, textures.js, sky.js | 场景、车辆、程序化 PBR 材质、天空 |
| src/enemies.js, weapon.js, physics.js, audio.js | 机器人 AI、武器、碰撞与寻路、音效 |

开发工具：`tools/qwen.mjs`（Qwen 直写文件）、`tools/shot.cjs`（Edge 自动测试和截图，需先启动服务器）、`tools/test-*.js`（测试场景）、`tools/raytest.mjs`（射线检测对照）。调试对象是 `window.__bh`。

已知限制：SSR 只作用于地面；没有针对远处模型的多级网格，只有细节分块隐藏；玻璃被击中后出现裂纹和碎片，但整块不会碎掉。

## 作者

- **Jack Ouyang**：创意、方向与试玩
- **Claude**（Anthropic）：渲染、爆炸、玩法、整合与测试
- **Qwen4**（通过 Q-Set Studio 本地运行）：关卡、敌人、载具、武器、贴图、音频与物理代码

## 用时

**AI 工作总时长约 81 分钟**，从第一条 prompt 到推送到 GitHub。其中包含 Qwen4 的 13.6 分钟。

| 阶段 | 用时 |
|---|---|
| 阅读 prompt，然后搭建并测试第一个完整版本 | 约 60 分钟 |
| 瞄准功能 | 约 2 分钟 |
| 暂停键、大爆炸、可破坏载具和 Windows 启动器 | 约 15 分钟 |
| 启动器测试、浏览器修复、git、GitHub 以及答疑 | 约 4 分钟 |
| **合计** | **约 81 分钟** |

| | 耗时 | 输出 tokens |
|---|---|---|
| **Qwen4** | 生成 13.6 分钟，共 12 次调用 | 约 333,000 |
| **Claude** | 其余约 67 分钟，包括运行和测试游戏 | 约 167,000 |

Qwen4 用约六分之一的时间写出了约三分之二的 tokens，在一台配备 RTX 4090 的本地 PC 上速度约为每秒 400 tokens。

token 数据为估算值，且仅统计输出，不包含模型读取的内容。Jack 本人投入的时间（游玩、审阅和打字）未计入。
