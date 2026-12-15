# FPS-Claude-QSet-Qwen4
My 1st FPS game by Claude-Qwen4 locally through Q-Set Studio


## BLACK HORIZON 黑色地平线

A cinematic first-person shooter that runs in the browser (Three.js + WebGL2).

![Gameplay](docs/gameplay.jpg)

[中文说明](#中文说明)

**Play (Windows):** download [BLACK-HORIZON.zip](dist/BLACK-HORIZON.zip), extract it, then double-click `START-GAME.bat`. Nothing to install. The first load takes about 20 seconds or more.

**Controls:** WASD to move, mouse to look, left click to fire, hold right click or press F to aim, P to pause. Switch between 中文 and English on the start or pause screen.

Source code and developer notes are in [black-horizon](black-horizon).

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

**怎么玩（Windows）：** 下载 [BLACK-HORIZON.zip](dist/BLACK-HORIZON.zip)，完整解压后双击 `START-GAME.bat`，不用安装任何东西。首次加载约 20 秒或更久。

**操作：** WASD 移动，鼠标转视角，左键射击，按住右键或按 F 瞄准，P 暂停。在开始或暂停界面可以切换中文和 English。

源码和开发说明在 [black-horizon](black-horizon) 文件夹里。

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
