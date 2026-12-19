[中文说明](#中文说明)

# BLACK HORIZON

**[Play it in your browser](https://jackouyang.github.io/FPS-Claude-QSet-Qwen4/black-horizon/)**: nothing to download. Best in Chrome or Edge on a computer with a mouse and a good graphics card. The first load takes about 20 seconds or more. Also runs at about 120 FPS on High on a MacBook Pro with an M1 Max; other Macs have not been tested. For smooth aiming, close local AI models and other programs that use the graphics card.

During development you can also run `node tools/serve.mjs` from this directory and open http://localhost:5180 in Chrome or Edge. The first load takes about 20 seconds (generating materials, compiling shaders). No dependencies need to be installed, and no network connection is required.

Double-click `START-GAME.bat` to launch (uses built-in Windows components, nothing to install). Do not close the black console window while playing.

Controls: P or Esc to pause, P to resume - WASD to move - Shift to sprint - Space to jump - Ctrl or C to crouch - Mouse or arrow keys to look - Left click or Enter to shoot - Hold right click to aim (tap it, or press F, to stay aimed) - R to recharge.
New to shooters? Press P and set Difficulty to Beginner: enemies move at half speed, shoot half as often and hit much softer.
No mouse? Arrow keys, Enter and F are enough to play; a gentle aim assist helps while you use the keyboard.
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

## What this project shows

This project is a working example of two models sharing one job:

- **Claude is the architect, the brain.** It plans the modules, writes short exact specs, writes the hardest parts, runs the game, finds the bugs and decides what is good enough.
- **Qwen4 is the programmer.** It runs locally through Q-Set Studio and turns each spec into a complete file quickly, with no cloud tokens used for that code.

Qwen4 wrote about three quarters of the game's code by size. It was fast, and most files ran after small fixes, but not everything was right the first time. Testing found serious mistakes, such as silent audio and shots that hit nothing. The second one came partly from a vague spec. The quality comes from the pair: exact specs, fast code, then real testing.

### How to instruct Claude

1. **Set the roles.** "You are the architect. Delegate bulk code to my local model. Spend as few of your own tokens as possible."
2. **Say what is unlimited.** "The local model is free. Call it as often as you like." Without this, Claude may ration it.
3. **Describe the result, not the steps.** Say what it should look, sound and feel like, what matters most, and what is not acceptable.
4. **Ask for proof.** "Run it, test it with real input, look at the screenshots, and tell me what you did not test."
5. **Keep generated code out of the chat.** The local model should write straight to disk. Claude reads only the parts it needs.
6. **Start a new session for each phase.** Here Claude wrote about 190,000 tokens but re-read more than 22 million cached ones, because one long conversation was sent again with every request. A short handoff note and a fresh session would have saved the most.

Ready to use: copy [docs/CLAUDE-architect.md](../docs/CLAUDE-architect.md) into your project as `CLAUDE.md`. The script that sends specs to the local model is [black-horizon/tools/qwen.mjs](tools/qwen.mjs), and the real specs are in [black-horizon/specs](specs).

## Authors

- **Jack Ouyang**: direction, feature ideas and playtesting
- **Claude** (Anthropic): rendering, explosions, gameplay, integration and testing
- **Qwen4** (running locally through Q-Set Studio): level, enemies, vehicles, weapon, textures, audio and physics code

## Credits

The original game prompt, including the BLACK HORIZON name and concept, comes from [零度博客 (Freedidi)](https://www.freedidi.com/26331.html), posted on 13 December 2026. It is linked here rather than reproduced; all rights to it belong to its author.

## How long it took

**About 91 minutes of AI working time in total**, from the first prompt to this version of the README. Qwen4's 13.6 minutes are included in that.

| Stage | Time |
|---|---|
| Reading the prompt, then building and testing the first full version | about 60 min |
| Aiming | about 2 min |
| Pause key, big explosions, destructible vehicles and the Windows launcher | about 15 min |
| Launcher test, browser fix, git, GitHub and questions | about 4 min |
| English version and bilingual documents | about 7 min |
| This guide | about 3 min |
| **Total** | **about 91 min** |

| | Time spent | Tokens written |
|---|---|---|
| **Qwen4** | 13.6 min of generating, over 17 calls | about 335,000 |
| **Claude** | the other 77 min or so, including running and testing the game | about 190,000 |

Qwen4 wrote nearly two thirds of the tokens in about one seventh of the time, at roughly 400 tokens per second on a local PC with an RTX 4090.

Token figures are approximate and cover output only, not what the models read. Jack's own time (playing, reviewing and typing) is not counted.

---

# 中文说明

**[在浏览器里直接玩](https://jackouyang.github.io/FPS-Claude-QSet-Qwen4/black-horizon/)**：不用下载。建议用电脑上的 Chrome 或 Edge，配鼠标和较好的显卡。首次加载约 20 秒或更久。在 M1 Max 的 MacBook Pro 上用"高"画质实测约 120 FPS，其他 Mac 还没有测试过。想要瞄准顺畅，请先关闭本地 AI 模型等占用显卡的程序。

开发时也可以在本目录执行 `node tools/serve.mjs`，用 Chrome 或 Edge 打开 http://localhost:5180 。首次加载约 20 秒（生成材质、编译着色器）。不需要安装依赖，也不联网。

双击 `START-GAME.bat` 即可启动（Windows 自带组件，无需安装）；玩的时候不要关黑色窗口。

操作：P 或 Esc 暂停，P 继续 · WASD 移动 · Shift 奔跑 · Space 跳跃 · Ctrl 或 C 下蹲 · 鼠标或方向键转视角 · 鼠标左键或 Enter 射击 · 按住鼠标右键瞄准（轻点右键或按 F 锁定） · R 补充。
刚上手？按 P，把难度调到“新手”：敌人速度减半，开火次数减半，伤害也小得多。
没有鼠标也能玩：方向键转视角，Enter 射击，F 瞄准；用键盘时有轻微的辅助瞄准。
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

## 这个项目想展示什么

这个项目是一个实际运行的示例，展示了两个模型如何协作完成同一项任务：

- **Claude 是架构师，是大脑。** 它负责规划模块、编写简短精确的规格、完成最难的部分、运行游戏、发现 bug 并判断什么程度算够用。
- **Qwen4 是程序员。** 它通过 Q-Set Studio 在本地运行，能快速地将每个规格转化为完整的文件，且这些代码不消耗云端 tokens。

按代码量计算，Qwen4 编写了大约四分之三的游戏代码。速度很快，大多数文件只需小幅修改即可运行，但并非所有代码一次就写对。测试阶段发现了严重问题，比如完全没有声音和射击无法命中目标。后者部分源于规格描述不够清晰。最终的质量来自这套配合：精确的规格、快速的代码生成、然后进行实际测试。

### 怎样给 Claude 下指令

1. **明确角色分工。** "你是架构师。把大量代码工作交给我的本地模型。尽量用最少的自身 tokens 完成任务。"
2. **说明哪些资源不受限。** "本地模型是免费的，你想调用多少次就调用多少次。"如果不这样说，Claude 可能会节省着用。
3. **描述结果，而非步骤。** 告诉它最终应该看起来怎样、听起来怎样、手感怎样，什么最重要，什么不能接受。
4. **要求验证。** "运行它，用真实输入测试，看截图，然后告诉我哪些你没有测试到。"
5. **不要让生成的代码出现在对话中。** 本地模型应该直接写入磁盘。Claude 只读取它需要的部分。
6. **每个阶段开一个新会话。** 在这个项目中，Claude 大约写了 190,000 tokens，但重新读取了超过 2200 万个缓存 tokens，因为一个长对话在每次请求时都会被完整发送一遍。用一份简短的交接说明加上新会话，能节省最多。

开箱即用：将 [docs/CLAUDE-architect.zh.md](../docs/CLAUDE-architect.zh.md) 复制到你的项目中作为 `CLAUDE.md`。向本地模型发送规格的脚本在 [black-horizon/tools/qwen.mjs](tools/qwen.mjs)，实际的规格文件在 [black-horizon/specs](specs)。

## 作者

- **Jack Ouyang**：方向、功能建议与试玩
- **Claude**（Anthropic）：渲染、爆炸、玩法、整合与测试
- **Qwen4**（通过 Q-Set Studio 本地运行）：关卡、敌人、载具、武器、贴图、音频与物理代码

## 致谢

最初的游戏提示词，包括 BLACK HORIZON（黑色地平线）这个名字和创意，来自[零度博客（Freedidi）](https://www.freedidi.com/26331.html)2026 年 12 月 13 日的文章。这里只附链接，不转载原文，其权利归原作者所有。

## 用时

**AI 工作总时长约 91 分钟**，从第一条 prompt 到这一版 README。其中包含 Qwen4 的 13.6 分钟。

| 阶段 | 用时 |
|---|---|
| 阅读 prompt，然后搭建并测试第一个完整版本 | 约 60 分钟 |
| 瞄准功能 | 约 2 分钟 |
| 暂停键、大爆炸、可破坏载具和 Windows 启动器 | 约 15 分钟 |
| 启动器测试、浏览器修复、git、GitHub 以及答疑 | 约 4 分钟 |
| 英文版和双语文档 | 约 7 分钟 |
| 这份指南 | 约 3 分钟 |
| **合计** | **约 91 分钟** |

| | 耗时 | 输出 tokens |
|---|---|---|
| **Qwen4** | 生成 13.6 分钟，共 17 次调用 | 约 335,000 |
| **Claude** | 其余约 77 分钟，包括运行和测试游戏 | 约 190,000 |

Qwen4 用约七分之一的时间写出了将近三分之二的 tokens，在一台配备 RTX 4090 的本地 PC 上速度约为每秒 400 tokens。

token 数据为估算值，且仅统计输出，不包含模型读取的内容。Jack 本人投入的时间（游玩、审阅和打字）未计入。
