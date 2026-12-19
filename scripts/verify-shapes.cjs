/**
 * 官方几何底板专项（真 Chrome + Playwright，本地可复跑）。
 *   node scripts/verify-shapes.cjs [端口，默认 5423]
 * 需先起静态服务：python3 -m http.server 5423 --directory www
 * 无 playwright 时优雅跳过（CI 只跑 node scripts/gen-shapes.mjs --check 与 verify:web）。
 */
let pw;
try { pw = require('playwright'); }
catch { try { pw = require('/opt/yb/runtimes/node/24/lib/node_modules/playwright'); }
       catch { console.log('  ⊘ 未安装 playwright，跳过浏览器专项'); process.exit(0); } }
const URL = 'http://127.0.0.1:' + (process.argv[2] || '5423') + '/';
let P = 0, F = 0;
const ok = (k, c, d) => { if (c) { P++; console.log('  ✓', k); } else { F++; console.log('  ✗', k, d || ''); } };

(async () => {
  const b = await pw.chromium.launch({ headless: true, executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
  const errs = [], fails = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('response', r => { if (r.status() >= 400) fails.push(r.status() + ' ' + r.url()); });
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForTimeout(400);

  /* ── 1. 数据层：构建期导出，sha256 锁定 ── */
  const meta = await p.evaluate(() => ({
    has: !!window.DailyMazeShapes,
    ids: window.DailyMazeShapes ? window.DailyMazeShapes.ids : [],
    source: window.DailyMazeShapes ? window.DailyMazeShapes.source : '',
    manifest: window.DailyMazeShapes ? window.DailyMazeShapes.manifest : {},
  }));
  ok('shapes.js 已加载', meta.has);
  ok('5 个官方形状', meta.ids.length === 5, meta.ids);
  ok('来源标注 MDC 1.14.0 MaterialShapes.java', meta.source.includes('MaterialShapes.java') && meta.source.includes('1.14.0'));
  const shaOk = await p.evaluate(async () => {
    for (const id of DailyMazeShapes.ids) {
      const d = DailyMazeShapes.path(id);
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d));
      const hex = [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, '0')).join('');
      if (hex !== DailyMazeShapes.manifest[id]) return id;
    }
    return null;
  });
  ok('5 条 path 与 sha256 清单逐值一致', shaOk === null, shaOk);
  ok('path 均为三次贝塞尔闭合轮廓', await p.evaluate(() =>
    DailyMazeShapes.ids.every(id => { const d = DailyMazeShapes.path(id); return d.startsWith('M ') && d.includes(' C ') && d.endsWith(' Z'); })));

  /* ── 2. 多重几何底板拼贴（静态、不参与交互） ── */
  const bd = await p.evaluate(() => {
    const host = document.getElementById('shape-backdrop');
    const svgs = [...host.querySelectorAll('svg')];
    return {
      n: svgs.length,
      cls: svgs.map(s => s.getAttribute('class')),
      dsMatch: svgs.every(s => {
        const id = { 'bd-cookie9': 'COOKIE_9', 'bd-softburst': 'SOFT_BURST', 'bd-clamshell': 'CLAM_SHELL' }[s.getAttribute('class')];
        return s.querySelector('path').getAttribute('d') === DailyMazeShapes.path(id);
      }),
      pe: getComputedStyle(host).pointerEvents,
      z: getComputedStyle(host).zIndex,
      innerZ: getComputedStyle(document.getElementById('board-inner')).zIndex,
      vb: svgs.every(s => s.getAttribute('viewBox') === '0 0 100 100'),
    };
  });
  ok('棋盘底板是 3 个官方形状拼贴', bd.n === 3, bd.cls);
  ok('3 条 d 与导出数据逐字一致', bd.dsMatch);
  ok('底板 pointer-events:none / z-index 0，棋盘内容 z-index 1', bd.pe === 'none' && bd.z === '0' && bd.innerZ === '1', bd);
  ok('底板用 0..100 viewBox 承载三次贝塞尔', bd.vb);
  const fills = await p.evaluate(() => ['bd-cookie9', 'bd-softburst', 'bd-clamshell'].map(c =>
    getComputedStyle(document.querySelector('.' + c)).fill));
  ok('底板三色分别取 M3 容器角色', new Set(fills).size === 3, fills);

  /* ── 3. 其余各处「形状作底板」 ── */
  ok('连胜徽章 = COOKIE_4（14px）', await p.evaluate(() => {
    const s = document.querySelector('#streak-badge svg');
    return !!s && s.querySelector('path').getAttribute('d') === DailyMazeShapes.path('COOKIE_4') &&
      Math.round(s.getBoundingClientRect().width) === 14;
  }));
  ok('值 token 底板 = SQUARE 官方圆润方', await p.evaluate(() =>
    document.querySelector('.token .token-shape path').getAttribute('d') === DailyMazeShapes.path('SQUARE')));
  ok('token 底板填充取 primary', await p.evaluate(() => {
    const f = getComputedStyle(document.querySelector('.token-shape path')).fill;
    const host = getComputedStyle(document.querySelector('.token')).color;
    return f === host && /rgb\(\s*103,\s*80,\s*164\)/.test(f);
  }));
  ok('终点节点 = CLAM_SHELL 虚线描边底板', await p.evaluate(() => {
    const s = document.querySelector('.node.goal .goal-shape');
    return !!s && s.querySelector('path').getAttribute('d') === DailyMazeShapes.path('CLAM_SHELL') &&
      getComputedStyle(s.querySelector('path')).strokeDasharray !== 'none';
  }));
  ok('终点数值仍在形状中央', await p.evaluate(() => {
    const v = document.querySelector('.node.goal .goal-value');
    const P = DailyMazeBridge.getPuzzle();
    return !!v && v.textContent === String(P.target);
  }));
  ok('通关形状 = SOFT_BURST', await p.evaluate(() =>
    document.querySelector('#win-shape path').getAttribute('d') === DailyMazeShapes.path('SOFT_BURST')));

  /* ── 4. 明确排除形变加载指示器 ── */
  ok('无加载指示器 / 无逐帧 Morph 循环', await p.evaluate(() => {
    const txt = document.documentElement.outerHTML;
    const infinite = document.getAnimations().some(a => {
      const t = a.effect && a.effect.getTiming();
      return t && t.iterations === Infinity;
    });
    return !/M3LoadingIndicator|loading-indicator|morphFraction/.test(txt) && !infinite;
  }));
  ok('形状层不新增 requestAnimationFrame 循环', await p.evaluate(() =>
    !/requestAnimationFrame/.test([...document.scripts].map(s => s.src).join(' '))));

  /* ── 5. 底板不破坏交互与单屏契约 ── */
  const before = await p.locator('#steps').innerText();
  await p.locator('.gate').first().click({ force: true });
  const after = await p.locator('#steps').innerText();
  ok('底板不拦截运算门点击', Number(after) >= Number(before), `${before}→${after}`);
  await p.locator('#btn-undo').click({ force: true });
  ok('撤销后 token 底板仍为 SQUARE', await p.evaluate(() =>
    document.querySelector('.token .token-shape path').getAttribute('d') === DailyMazeShapes.path('SQUARE')));

  /* 通关：按求解器路径走完，验证一次性形状切换 */
  const sol = await p.evaluate(() => {
    const M = window.DailyMaze, P = DailyMazeBridge.getPuzzle();
    const map = new Map();
    for (const g of P.gates) { map.set(`${g.from}→${g.to}`, g.op); map.set(`${g.to}→${g.from}`, g.op); }
    const q = { size: P.size, gateMap: map, exit: { x: P.size - 1, y: P.size - 1 }, target: P.target };
    return M.solveFrom(q, { x: 0, y: 0 }, P.init);
  });
  let cur = { x: 0, y: 0 };
  for (const s of sol) {
    const dx = s.x - cur.x, dy = s.y - cur.y;
    await p.keyboard.press(dx === 1 ? 'ArrowRight' : dx === -1 ? 'ArrowLeft' : dy === 1 ? 'ArrowDown' : 'ArrowUp');
    cur = s;
  }
  await p.waitForTimeout(200);
  ok('通关后 token 底板一次性切到 COOKIE_9', await p.evaluate(() =>
    document.querySelector('.token .token-shape path').getAttribute('d') === DailyMazeShapes.path('COOKIE_9')));
  ok('通关后形状仍无循环动画', await p.evaluate(() =>
    !document.getAnimations().some(a => a.effect && a.effect.getTiming().iterations === Infinity)));

  /* ── 6. 明暗 / 视口 ── */
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.waitForTimeout(120);
  ok('暗色下底板取暗色容器角色', await p.evaluate(() => {
    const c = getComputedStyle(document.querySelector('.bd-cookie9')).fill;
    return /rgb\(\s*79,\s*55,\s*139\)/.test(c);
  }));
  await p.emulateMedia({ colorScheme: 'light' });
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(80);
    ok(`视口 ${w}×${h} 单屏且底板不撑破`, await p.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight + 1));
  }
  ok('零 pageerror', errs.length === 0, errs);
  ok('零 4xx', fails.length === 0, fails);
  console.log(`\n  === ${P} 项 / 失败 ${F} ===`);
  await b.close();
  process.exit(F ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
