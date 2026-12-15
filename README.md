# FPS-Claude-QSet-Qwen4
My 1st FPS game by Claude-Qwen4 locally through Q-Set Studio


## BLACK HORIZON 黑色地平线

A cinematic first-person shooter that runs in the browser (Three.js + WebGL2).

![Gameplay](docs/gameplay.jpg)

**Play (Windows):** download [BLACK-HORIZON.zip](dist/BLACK-HORIZON.zip), extract it, then double-click `START-GAME.bat`. Nothing to install. The first load takes about 20 seconds or more.

**玩法：** 下载上面的压缩包，完整解压后双击 `START-GAME.bat`。按住右键或按 F 瞄准，P 暂停。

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
