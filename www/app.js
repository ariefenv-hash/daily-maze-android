/**
 * 每日一盘 · 应用壳
 * 一个动词、一块单屏、一条约束链。没有模式、没有关卡表、没有剧情、没有商店。
 * 存档只记 4 个键：最后完成日 / 连胜 / 完成日集合 / 最佳步数。
 */
(function () {
  'use strict';
  const M = window.DailyMaze;
  const S = window.DailyMazeShapes;
  const $ = id => document.getElementById(id);
  const KEY = 'daily-maze.v1';

  const today = new Date();
  const seed = M.dateSeed(today);
  const P = M.generate(seed, 4);
  const dayLabel = `${today.getFullYear()} · ${String(today.getMonth()+1).padStart(2,'0')} · ${String(today.getDate()).padStart(2,'0')}`;

  const save = (() => {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  })();
  save.solved = save.solved || {};
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
  const solvedToday = !!save.solved[dayLabel];

  /* ── 状态 ── */
  let pos = { x: P.start.x, y: P.start.y };
  let value = P.init;
  let steps = 0;
  let path = [{ x: pos.x, y: pos.y, value }];
  let usedEdges = new Set();
  let won = false;
  let hintCells = [];

  /* ── 几何：把网格映射到 board-inner 的百分比坐标 ── */
  const pad = 0.12;   // 边缘留白比例
  const cx = i => (pad + (1 - 2*pad) * i / (P.size - 1)) * 100;
  const pct = v => v.toFixed(3) + '%';

  function edgeKey(a, b) { return `${a.x},${a.y}→${b.x},${b.y}`; }

  /* ── 官方几何底板：静态拼贴，只挂一次（不是加载指示器、不跑逐帧 Morph） ──
     形状来自 MDC-Android 1.14.0 MaterialShapes.java 经实验田逐值导出，见 shapes.js */
  function mountShapes() {
    const bd = $('shape-backdrop');
    [['COOKIE_9', 'bd-cookie9'], ['SOFT_BURST', 'bd-softburst'], ['CLAM_SHELL', 'bd-clamshell']]
      .forEach(([id, cls]) => { const e = S.svg(id, cls); if (e) bd.appendChild(e); });
    const badge = S.svg('COOKIE_4'); if (badge) $('streak-badge').appendChild(badge);
    const win = S.svg('SOFT_BURST'); if (win) $('win-shape').appendChild(win);
  }

  function render() {
    const el = $('board-inner');
    el.innerHTML = '';

    // 连边（虚线感用低透明度实线，避免 CSS dash 在缩放时抖动）
    for (const g of P.gates) {
      const [x1, y1] = g.from, [x2, y2] = g.to;
      const e = document.createElement('div');
      e.className = 'edge ' + (y1 === y2 ? 'h' : 'v');
      if (y1 === y2) {
        e.style.left = pct(cx(x1)); e.style.top = pct(cx(y1));
        e.style.width = pct(cx(x2) - cx(x1));
      } else {
        e.style.left = pct(cx(x1)); e.style.top = pct(cx(y1));
        e.style.height = pct(cx(y2) - cx(y1));
      }
      el.appendChild(e);
    }

    // 运算门（点门 = 走这条边）
    for (const g of P.gates) {
      const [x1, y1] = g.from, [x2, y2] = g.to;
      const mid = { x: (cx(x1)+cx(x2))/2, y: (cx(y1)+cx(y2))/2 };
      const b = document.createElement('div');
      b.className = 'gate';
      b.dataset.kind = g.op[0];
      b.dataset.from = `${x1},${y1}`;
      b.dataset.to = `${x2},${y2}`;
      b.textContent = g.op;
      b.style.left = pct(mid.x); b.style.top = pct(mid.y);
      if (usedEdges.has(edgeKey({x:x1,y:y1},{x:x2,y:y2})) ||
          usedEdges.has(edgeKey({x:x2,y:y2},{x:x1,y:y1}))) b.classList.add('used');
      b.addEventListener('click', ev => { ev.stopPropagation(); tryMoveTo({x:x2,y:y2},{x:x1,y:y1}); });
      el.appendChild(b);
    }

    // 节点
    for (let y = 0; y < P.size; y++) for (let x = 0; x < P.size; x++) {
      const n = document.createElement('div');
      n.className = 'node';
      const isGoal = x === P.exit.x && y === P.exit.y;
      const visited = path.some(p => p.x === x && p.y === y);
      if (isGoal) {
        n.classList.add('goal');
        const gs = S.svg('CLAM_SHELL', 'goal-shape'); if (gs) n.appendChild(gs);
        const gv = document.createElement('span'); gv.className = 'goal-value';
        gv.textContent = P.target; n.appendChild(gv);
      }
      else if (visited) n.classList.add('visited');
      if (hintCells.some(c => c.x === x && c.y === y)) n.style.outline = '2px solid var(--md-sys-color-primary)';
      n.style.left = pct(cx(x)); n.style.top = pct(cx(y));
      el.appendChild(n);
    }

    // 携带的值
    const t = document.createElement('div');
    t.className = 'token' + (won ? ' win' : '');
    t.id = 'token';
    /* 底板用官方 SQUARE 圆润方（与图标 D 的实心圆角方块同源）；
       通关一次性切到 COOKIE_9，是状态切换而非加载动画 */
    const ts = S.svg(won ? 'COOKIE_9' : 'SQUARE', 'token-shape');
    if (ts) t.appendChild(ts);
    const tv = document.createElement('span');
    tv.className = 'token-value'; tv.textContent = value;
    t.appendChild(tv);
    t.style.left = pct(cx(pos.x)); t.style.top = pct(cx(pos.y));
    el.appendChild(t);

    $('steps').textContent = steps;
    $('par').textContent = P.par;
    $('btn-undo').disabled = steps === 0;
    /* 桌面组件桥接钩子：状态变化的唯一汇聚点，无监听者时无副作用 */
    window.dispatchEvent(new Event('dailymaze:state'));
  }

  /* ── 涟漪（实验田 AospRippleSurface 的轻量版） ── */
  function ripple(ev) {
    const host = $('board');
    const r = host.getBoundingClientRect();
    const w = document.createElement('span');
    w.className = 'ripple-wave';
    const d = Math.max(r.width, r.height) * 1.1;
    w.style.width = w.style.height = d + 'px';
    w.style.left = (ev.clientX - r.left) + 'px';
    w.style.top = (ev.clientY - r.top) + 'px';
    host.appendChild(w);
    setTimeout(() => w.remove(), 520);
  }

  /* ── 唯一动词：走一条边 ── */
  function tryMove(dx, dy) {
    if (won) return;
    const s = M.step(P, pos, value, dx, dy);
    if (!s) return;
    usedEdges.add(edgeKey(pos, { x: s.x, y: s.y }));
    pos = { x: s.x, y: s.y };
    value = s.value;
    steps++;
    path.push({ x: pos.x, y: pos.y, value });
    hintCells = [];
    const atGoal = pos.x === P.exit.x && pos.y === P.exit.y;
    if (atGoal && value === P.target) finish();
    else if (atGoal) toast(`到了，但值是 ${value}`);
    render();
  }

  function tryMoveTo(target, from) {
    if (won) return;
    if (pos.x === target.x && pos.y === target.y) return tryMoveTo(from, target);
    if (pos.x !== from.x || pos.y !== from.y) return;
    tryMove(target.x - from.x, target.y - from.y);
  }

  /* ── 通关：折角 snackbar + 连胜，仅此而已 ── */
  function finish() {
    won = true;
    const exact = steps <= P.par;
    const stars = exact ? '★★★' : (steps <= P.par + 3 ? '★★☆' : '★☆☆');
    if (!solvedToday) {
      const y = new Date(today); y.setDate(y.getDate() - 1);
      const prev = `${y.getFullYear()} · ${String(y.getMonth()+1).padStart(2,'0')} · ${String(y.getDate()).padStart(2,'0')}`;
      save.streak = (save.solved[prev] ? (save.streak || 0) : 0) + 1;
      save.solved[dayLabel] = steps;
      save.best = Math.min(save.best == null ? Infinity : save.best, steps);
      persist();
      drawStreak();
    }
    $('win-veil').classList.add('show');
    toast(`${exact ? '最短解' : '解开了'} · ${steps} 步 <span class="stars">${stars}</span>`);
    setTimeout(() => $('win-veil').classList.remove('show'), 1200);
  }

  let toastTimer;
  function toast(html) {
    const t = $('toast'); t.innerHTML = html; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function drawStreak() {
    $('streak-text').textContent = save.streak ? `连续 ${save.streak} 天` : '今天第一盘';
  }

  /* ── 输入：点相邻格 / 滑动 / 方向键，三种都指向同一个动词 ── */
  $('board').addEventListener('click', ev => {
    ripple(ev);
    if (won) return;
    const r = $('board-inner').getBoundingClientRect();
    const px = (ev.clientX - r.left) / r.width * 100;
    const py = (ev.clientY - r.top) / r.height * 100;
    let bx = -1, by = -1, bd = 1e9;
    for (let y = 0; y < P.size; y++) for (let x = 0; x < P.size; x++) {
      const d = Math.hypot(cx(x) - px, cx(y) - py);
      if (d < bd) { bd = d; bx = x; by = y; }
    }
    if (bd < 12 && Math.abs(bx - pos.x) + Math.abs(by - pos.y) === 1)
      tryMove(bx - pos.x, by - pos.y);
  });

  let touch = null;
  $('board').addEventListener('touchstart', e => {
    touch = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  $('board').addEventListener('touchend', e => {
    if (!touch) return;
    const dx = e.changedTouches[0].clientX - touch.x;
    const dy = e.changedTouches[0].clientY - touch.y;
    touch = null;
    if (Math.hypot(dx, dy) < 26) return;   // 短距离交给 click
    if (Math.abs(dx) > Math.abs(dy)) tryMove(Math.sign(dx), 0);
    else tryMove(0, Math.sign(dy));
  }, { passive: true });

  document.addEventListener('keydown', e => {
    const m = { ArrowUp:[0,-1], w:[0,-1], W:[0,-1], ArrowDown:[0,1], s:[0,1], S:[0,1],
                ArrowLeft:[-1,0], a:[-1,0], A:[-1,0], ArrowRight:[1,0], d:[1,0], D:[1,0] };
    if (m[e.key]) { e.preventDefault(); tryMove(m[e.key][0], m[e.key][1]); }
    else if (e.key === 'z' || e.key === 'Z') undo();
    else if (e.key === 'r' || e.key === 'R') reset();
  });

  function undo() {
    if (steps === 0) return;
    const last = path[path.length - 2];
    usedEdges.delete(edgeKey(path[path.length-2], pos));
    path.pop();
    pos = { x: last.x, y: last.y }; value = last.value; steps--;
    won = false; hintCells = [];
    $('win-veil').classList.remove('show');
    render();
  }
  function reset() {
    pos = { x: P.start.x, y: P.start.y }; value = P.init;
    steps = 0; path = [{ x: pos.x, y: pos.y, value }];
    usedEdges = new Set(); won = false; hintCells = [];
    $('win-veil').classList.remove('show');
    render();
  }
  function hint() {
    if (won) return;
    const sol = M.solveFrom(P, pos, value);
    if (!sol || !sol.length) { toast('从这里走不通了，撤销一步试试'); return; }
    hintCells = [sol[0]];
    toast(`下一步：值会变成 ${M.applyOp(value, P.gateMap.get(edgeKey(pos, sol[0])))}`);
    render();
  }

  $('btn-undo').addEventListener('click', undo);
  $('btn-reset').addEventListener('click', reset);
  $('btn-hint').addEventListener('click', hint);

  mountShapes();
  $('day').textContent = dayLabel;
  drawStreak();
  render();
  if (solvedToday) toast('今天已经解过了，随便再走两下');

  /* 桌面组件桥接钩子（第 3 步）：插件通过 evaluateJavascript 注入时可读到当日盘面 */
  window.DailyMazeBridge = {
    getPuzzle: () => ({ date: dayLabel, seed, size: P.size, init: P.init,
                        target: P.target, par: P.par, gates: P.gates }),
    getProgress: () => ({ steps, value, pos, won, streak: save.streak || 0 }),
  };
})();
