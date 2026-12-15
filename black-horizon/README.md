# BLACK HORIZON：黑色地平线

开发时也可以在本目录执行 `node tools/serve.mjs`，用 Chrome 或 Edge 打开 http://localhost:5180 。首次加载约 20 秒（生成材质、编译着色器）。不需要安装依赖，也不联网。

双击 `START-GAME.bat` 即可启动（Windows 自带组件，无需安装）；玩的时候不要关黑色窗口。

操作：P 或 Esc 暂停，P 继续 · WASD 移动 · Shift 奔跑 · Space 跳跃 · Ctrl 或 C 下蹲 · 左键射击 · 按住右键瞄准（轻点右键或按 F 锁定） · R 补充 · Esc 暂停。
射击能源核心、废弃车辆和储罐会引爆，可连锁，也会伤到自己。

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
