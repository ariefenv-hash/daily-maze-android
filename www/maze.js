/**
 * 每日一盘 · 核心谜题引擎
 *
 * 从 V5.2 的 maze.js 只保留一个动词：走一条边，按门上的运算符改变携带的值。
 * 关键资产原样沿用：先在所有相邻边铺随机门 → 反查终点可达值 → 从中挑一个作 target
 * （V5.2 generateProcedural / bfsReachable / findReachableByPaths 的思路），
 * 但改为「日期 seed 确定性生成 + 精确 BFS 求最短步数 par」，不再用 200 条随机路径采样。
 *
 * 零依赖，纯函数，可被浏览器或 Node 直接 require。
 */
(function (root, factory) {
  const M = factory();
  if (typeof module === 'object' && module.exports) module.exports = M;
  else root.DailyMaze = M;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ── 确定性 PRNG：mulberry32，seed 由本地日期派生 ── */
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function dateSeed(d) {
    const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    return (y * 10000 + m * 100 + day) >>> 0;
  }

  const OPS = {
    '+1': v => v + 1, '+2': v => v + 2, '+3': v => v + 3, '+5': v => v + 5,
    '-1': v => v - 1, '-2': v => v - 2, '-3': v => v - 3,
    '×2': v => v * 2, '÷2': v => (v % 2 === 0 ? v / 2 : Math.floor(v / 2)),
  };
  const POOL = ['+1', '+1', '+2', '+2', '+3', '-1', '-2', '×2', '÷2'];

  const applyOp = (v, op) => OPS[op] ? OPS[op](v) : v;
  const clampOK = v => Number.isFinite(v) && Math.abs(v) <= 100000;

  /** 生成一张盘：size×size 节点，所有相邻边各挂一个运算门 */
  function generate(seed, size) {
    size = size || 4;
    const r = rng(seed);
    const pick = arr => arr[Math.floor(r() * arr.length)];
    const gates = [];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size - 1; x++)
        gates.push({ from: [x, y], to: [x + 1, y], op: pick(POOL) });
    for (let y = 0; y < size - 1; y++)
      for (let x = 0; x < size; x++)
        gates.push({ from: [x, y], to: [x, y + 1], op: pick(POOL) });

    const map = new Map();
    for (const g of gates) {
      map.set(`${g.from}→${g.to}`, g.op);
      map.set(`${g.to}→${g.from}`, g.op);
    }

    const init = 2 + Math.floor(r() * 7);           // 2..8
    const start = { x: 0, y: 0 };
    const exit = { x: size - 1, y: size - 1 };

    // 精确 BFS：状态 (x,y,value)，求终点所有可达值及到达每个值的最短步数
    const best = new Map();                          // "x,y,value" -> steps
    const q = [[start.x, start.y, init, 0]];
    best.set(`${start.x},${start.y},${init}`, 0);
    let head = 0;
    while (head < q.length) {
      const [x, y, v, d] = q[head++];
      if (d >= size * 3) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const op = map.get(`${x},${y}→${nx},${ny}`);
        if (!op) continue;
        const nv = applyOp(v, op);
        if (!clampOK(nv)) continue;
        const key = `${nx},${ny},${nv}`;
        if (best.has(key)) continue;
        best.set(key, d + 1);
        q.push([nx, ny, nv, d + 1]);
      }
    }

    // 候选目标：终点可达、正、不等于 init、最短步数落在「正好够想」的区间
    const cands = [];
    for (const [key, steps] of best) {
      const [x, y, v] = key.split(',').map(Number);
      if (x !== exit.x || y !== exit.y) continue;
      if (v <= 0 || v === init || v > 99) continue;
      if (steps < size || steps > size * 2 + 2) continue;
      cands.push({ target: v, par: steps });
    }
    if (!cands.length) return generate(seed + 1, size);   // 极少见，换 seed 重来

    // 确定性挑一个「有意思」的目标：值与起点拉开差距、步数落在 6..12，
    // 用 seed 决定索引，保证同一天人人同盘、不同天难度自然起伏。
    const interesting = cands.filter(c => Math.abs(c.target - init) >= 2 && c.par >= size * 1.5);
    const pool = interesting.length ? interesting : cands;
    pool.sort((a, b) => a.par - b.par || a.target - b.target);
    const chosen = pool[Math.floor(r() * pool.length)];

    return {
      seed, size, gates, gateMap: map,
      start, exit, init,
      target: chosen.target,
      par: chosen.par,
      solutions: cands.length,
    };
  }

  /** 走一步：返回新的值，非法移动返回 null */
  function step(puzzle, from, value, dx, dy) {
    const nx = from.x + dx, ny = from.y + dy;
    if (nx < 0 || ny < 0 || nx >= puzzle.size || ny >= puzzle.size) return null;
    const op = puzzle.gateMap.get(`${from.x},${from.y}→${nx},${ny}`);
    if (!op) return null;
    const nv = applyOp(value, op);
    if (!clampOK(nv)) return null;
    return { x: nx, y: ny, value: nv, op };
  }

  /** 给提示用：从当前状态 BFS 找一条到 (exit,target) 的最短剩余路径 */
  function solveFrom(puzzle, from, value) {
    const key = (x, y, v) => `${x},${y},${v}`;
    const prev = new Map();
    const q = [[from.x, from.y, value]];
    prev.set(key(from.x, from.y, value), null);
    let head = 0;
    while (head < q.length) {
      const [x, y, v] = q[head++];
      if (x === puzzle.exit.x && y === puzzle.exit.y && v === puzzle.target) {
        const path = [];
        let k = key(x, y, v), cur = [x, y, v];
        while (prev.get(k)) {
          const p = prev.get(k);
          path.push({ x: cur[0], y: cur[1] });
          cur = [p.x, p.y, p.v];
          k = key(p.x, p.y, p.v);
        }
        return path.reverse();
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const s = step(puzzle, { x, y }, v, dx, dy);
        if (!s) continue;
        const k2 = key(s.x, s.y, s.value);
        if (prev.has(k2)) continue;
        prev.set(k2, { x, y, v });
        q.push([s.x, s.y, s.value]);
      }
      if (head > 60000) break;
    }
    return null;
  }

  return { rng, dateSeed, generate, step, solveFrom, applyOp, OPS, POOL };
});
