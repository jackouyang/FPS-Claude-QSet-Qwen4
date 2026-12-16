// src/hints.js

const STYLE_ID = 'kh-hints-style';

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = [
    '.kh-kt{margin-top:20px;width:max-content;max-width:92vw;text-align:left}',
    '.kh-kt-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px}',
    '.kh-kt-pair{display:flex;align-items:center;gap:8px}',
    '.kh-kt-cap{display:inline-block;border:1px solid rgba(255,255,255,.35);border-radius:2px;font-size:12px;color:rgba(255,255,255,.9);padding:3px 8px;min-width:44px;text-align:center;white-space:nowrap;box-sizing:border-box}',
    '.kh-kt-cap--amber{border-color:#ffb050;color:#ffb050}',
    '.kh-kt-label{font-size:13px;color:rgba(255,255,255,.75);white-space:nowrap}',
    '.kh-kt-note{font-size:12px;color:#ffb050;margin-top:8px}',
    '.kh-ah{position:absolute;left:50%;bottom:22%;transform:translateX(-50%);pointer-events:none;white-space:nowrap;font-size:15px;color:#fff;text-shadow:0 1px 4px #000;opacity:0;transition:opacity .4s;display:flex;align-items:center;gap:6px}',
    '.kh-ah--visible{opacity:1}',
    '.kh-ah-cap{display:inline-block;border:1px solid rgba(255,255,255,.35);border-radius:2px;font-size:12px;color:rgba(255,255,255,.9);padding:3px 8px;min-width:44px;text-align:center;white-space:nowrap;box-sizing:border-box}',
    '.kh-ah-text{white-space:nowrap}'
  ].join('\n');
  document.head.appendChild(s);
}

export function keyTable(host) {
  injectStyle();

  const wrap = document.createElement('div');
  wrap.className = 'kh-kt';

  const grid = document.createElement('div');
  grid.className = 'kh-kt-grid';

  const pairs = [
    { key: 'WASD', label: '移动', amber: false },
    { key: '鼠标 / 方向键', label: '转动视角', amber: false },
    { key: '鼠标左键 / Enter', label: '射击', amber: false },
    { key: '鼠标右键 / F', label: '瞄准', amber: true },
    { key: 'Shift', label: '奔跑', amber: false },
    { key: '空格', label: '跳跃', amber: false },
    { key: 'Ctrl / C', label: '下蹲', amber: false },
    { key: 'R', label: '补充能量', amber: false },
    { key: 'P / Esc', label: '暂停 / 继续', amber: true }
  ];

  for (const p of pairs) {
    const row = document.createElement('div');
    row.className = 'kh-kt-pair';

    const cap = document.createElement('span');
    cap.className = p.amber ? 'kh-kt-cap kh-kt-cap--amber' : 'kh-kt-cap';
    cap.textContent = p.key;

    const label = document.createElement('span');
    label.className = 'kh-kt-label';
    label.textContent = p.label;

    row.appendChild(cap);
    row.appendChild(label);
    grid.appendChild(row);
  }

  wrap.appendChild(grid);

  const note = document.createElement('div');
  note.className = 'kh-kt-note';
  note.textContent = '按住鼠标右键瞄准，松开恢复；轻点右键或按 F 可锁定瞄准';
  wrap.appendChild(note);

  host.appendChild(wrap);
}

export class AimHint {
  constructor(parent) {
    this._done = false;
    this._el = document.createElement('div');
    this._el.className = 'kh-ah';

    const cap1 = document.createElement('span');
    cap1.className = 'kh-ah-cap';
    cap1.textContent = '鼠标右键';

    const text1 = document.createElement('span');
    text1.className = 'kh-ah-text';
    text1.textContent = '按住瞄准';

    const cap2 = document.createElement('span');
    cap2.className = 'kh-ah-cap';
    cap2.textContent = 'F';

    const text2 = document.createElement('span');
    text2.className = 'kh-ah-text';
    text2.textContent = '锁定瞄准';

    this._el.appendChild(cap1);
    this._el.appendChild(text1);
    this._el.appendChild(cap2);
    this._el.appendChild(text2);

    parent.appendChild(this._el);
  }

  show() {
    if (this._done) return;
    this._el.classList.add('kh-ah--visible');
  }

  done() {
    this._done = true;
    this._el.classList.remove('kh-ah--visible');
  }

  reset() {
    this._done = false;
    this._el.classList.remove('kh-ah--visible');
  }
}
