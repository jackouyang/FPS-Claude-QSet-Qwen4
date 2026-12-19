// Chinese source text is the key. put() remembers what an element shows, so switching language updates it live.
const EN = {
  '黑色地平线': 'Industrial District Seven', '暴雨停歇，第七工业区失联七十二小时。重启三座中继，活着离开。': 'The storm has passed. District Seven has been silent for seventy-two hours. Restart the three relays and get out alive.',
  '进入行动': 'START MISSION', '护盾': 'SHIELD', '生命': 'HEALTH', '能量': 'ENERGY', '补充中': 'RECHARGING', 'P 暂停': 'P  PAUSE', '暂停': 'PAUSED', '继续（P）': 'RESUME (P)', '重新开始': 'RESTART', '重新部署': 'REDEPLOY',
  '画质': 'Graphics', '低': 'Low', '中': 'Medium', '高': 'High', '极致': 'Ultra', '总音量': 'Master volume', '音效': 'Effects', '环境': 'Ambience', '鼠标灵敏度': 'Mouse sensitivity', '难度': 'Difficulty', '新手': 'Beginner', '简单': 'Easy', '普通': 'Normal', '较难': 'Hard', '困难': 'Very hard', '镜头震动': 'Camera shake', '动态模糊': 'Motion blur', '性能监视': 'Show FPS',
  '移动': 'Move', '鼠标 / 方向键': 'Mouse / Arrows', '转动视角': 'Look', '鼠标左键 / Enter': 'Left click / Enter', '射击': 'Fire', '鼠标右键 / F': 'Right click / F', '瞄准': 'Aim', '奔跑': 'Sprint', '空格': 'Space', '跳跃': 'Jump', '下蹲': 'Crouch', '补充能量': 'Recharge', '暂停 / 继续': 'Pause / resume',
  '按住鼠标右键瞄准，松开恢复；轻点右键或按 F 可锁定瞄准': 'Hold right click to aim. Tap it, or press F, to stay aimed.', '鼠标右键': 'Right click', '按住瞄准': 'hold to aim', '锁定瞄准': 'toggle aim',
  '清除所有敌对信号': 'Clear all hostile signals', '第七工业区': 'District Seven', '波次 1': 'Wave 1', '正在初始化引擎…': 'Starting engine…',
  '清除巡逻无人机': 'Clear the patrol drones', '击退机械步行者': 'Repel the striders', '守住工业区': 'Hold the district', '摧毁重型单位': 'Destroy the heavy unit', '最后防线': 'Last line of defence',
  '黄蜂无人机': 'Hornet drone', '步行者': 'Strider', '重型步行者': 'Heavy strider',
  '搜索并摧毁敌对机械': 'Find and destroy hostile machines', '第 {0} 波  {1}': 'Wave {0}: {1}', '波次 {0} / {1}': 'Wave {0} / {1}', '剩余敌对单位 {0}': 'Hostiles left: {0}',
  '重启能源中继 {0}': 'Restart power relay {0}', '靠近中继并保持同步': 'Stay close to the relay to sync', '区域已清空': 'Area clear', '地平线已恢复': 'Horizon restored', '准备迎战': 'Get ready', '下一波正在接近': 'The next wave is approaching',
  '正在同步 {0}%': 'Syncing {0}%', '前往中继 {0}，在旁边站 5 秒': 'Go to relay {0} and stand next to it for 5 seconds', '前往中继 {0}：从装卸台北端的台阶上去，进门后在中继旁站 5 秒': 'Go to relay {0}: take the steps at the north end of the loading dock, go in, and stand next to it for 5 seconds', '距离 {0} 米 · 从装卸台北端的台阶上去': 'Distance {0} m · take the steps at the north end of the loading dock', '距离 {0} 米': 'Distance {0} m', '中继已上线': 'Relay online', '侦测到新的敌对信号': 'New hostile signals detected',
  '任务完成': 'MISSION COMPLETE', '信号中断': 'SIGNAL LOST', '得分 {0}   击毁 {1}   命中率 {2}%   到达第 {3} 波': 'Score {0}   Kills {1}   Accuracy {2}%   Reached wave {3}',
  '生成材质': 'Generating materials', '构建天空': 'Building the sky', '搭建工业区': 'Building the district', '编译特效': 'Compiling effects', '预热着色器': 'Warming up shaders', '启动失败：{0}': 'Could not start: {0}'
};
const HAN = /[\u4e00-\u9fff]/, live = new Map();
let lang = 'zh';
try { lang = localStorage.getItem('bh-lang') || ''; } catch { lang = ''; }
if (lang !== 'zh' && lang !== 'en') lang = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';

const one = k => lang === 'en' && typeof k === 'string' ? EN[k] ?? k : k;
export const T = (k, ...a) => one(k).replace(/\{(\d)\}/g, (_, i) => one(a[i]));
export const put = (el, k, ...a) => { live.set(el, [k, a]); const s = T(k, ...a); if (el.textContent !== s) el.textContent = s; };
// registers every Chinese text node already on the page
export function scan(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) if (HAN.test(n.data) && !n.parentElement.closest('script,style,.lang')) live.has(n) || live.set(n, [n.data.trim(), []]);
  setLang(lang);
}
export function setLang(l) {
  lang = l; try { localStorage.setItem('bh-lang', l); } catch { /* private mode */ }
  document.documentElement.lang = l === 'en' ? 'en' : 'zh-CN'; document.body.classList.toggle('en', l === 'en'); document.title = l === 'en' ? 'BLACK HORIZON' : 'BLACK HORIZON / 黑色地平线';
  for (const [el, [k, a]] of live) { if (!el.isConnected) { live.delete(el); continue; } el.textContent = T(k, ...a); }
  document.querySelectorAll('.lang button').forEach(b => b.classList.toggle('on', b.dataset.l === l));
}
export function langSwitch(host) {
  const d = document.createElement('div'); d.className = 'lang';
  for (const [l, t] of [['zh', '中文'], ['en', 'English']]) { const b = document.createElement('button'); b.type = 'button'; b.dataset.l = l; b.textContent = t; b.onclick = () => { setLang(l); b.blur(); }; d.append(b); }
  host.append(d);
}
