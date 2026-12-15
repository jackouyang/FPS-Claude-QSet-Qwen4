Write ES module `src/hints.js` (plain DOM, no imports, no emoji, no innerHTML from variables).
Style: minimal cinematic HUD, white / grey / amber (#ffb050), font inherits, injected once through one <style> element. Every class is prefixed `kh-`.
Exports:
1. `export function keyTable(host)`: appends to `host` a compact two-column grid (4 rows x 2 columns of pairs). Each pair is a key cap (thin 1px rgba(255,255,255,.35) border, 2px radius, 12px text, rgba(255,255,255,.9), padding 3px 8px, min-width 44px, centred, nowrap) and its label (13px, rgba(255,255,255,.75)). Pairs in this order:
WASD 移动 | 鼠标移动 转动视角 | 左键 射击 | 右键 / F 瞄准 | Shift 奔跑 | 空格 跳跃 | Ctrl / C 下蹲 | R 补充能量
Then a full-width line below (12px, amber): 按住右键瞄准，松开恢复；轻点右键或按 F 可锁定瞄准
The pair 右键 / F has an amber border and amber text. Text is left aligned, margin-top 20px, width max-content, max-width 92vw.
2. `export class AimHint { constructor(parent) ; show() ; done() ; reset() }`: a centred line, position absolute, left 50%, bottom 22%, translateX(-50%), pointer-events none, nowrap, 15px, white with text-shadow 0 1px 4px #000, containing a key cap 右键 then text 按住瞄准 then a key cap F then text 锁定瞄准. Opacity 0 by default with a 0.4 s transition. show() makes it visible unless done() was called earlier. done() hides it and stops later show() calls. reset() hides it and allows show() again.
