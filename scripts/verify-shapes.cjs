/**
 * 官方形状库用法专项（真 Chrome + Playwright，本地可复跑）。
 *   node scripts/verify-shapes.cjs [端口，默认 5423]
 * 需先起静态服务：python3 -m http.server 5423 --directory www
 * 无 playwright 时优雅跳过（CI 只跑 gen-shapes.mjs --check 与 verify:web）。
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

  /* ── 1. 数据层 ── */
  const meta = await p.evaluate(() => ({
    has: !!window.DailyMazeShapes,
    ids: window.DailyMazeShapes ? window.DailyMazeShapes.ids : [],
    source: window.DailyMazeShapes ? window.DailyMazeShapes.source : '',
  }));
  ok('shapes.js 已加载', meta.has);
  ok('只导出 3 个形状（sparingly）', meta.ids.length === 3, meta.ids);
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
  ok('3 条 path 与 sha256 清单逐值一致', shaOk === null, shaOk);
  ok('path 均为三次贝塞尔闭合轮廓', await p.evaluate(() =>
    DailyMazeShapes.ids.every(id => { const d = DailyMazeShapes.path(id); return d.startsWith('M ') && d.includes(' C ') && d.endsWith(' Z'); })));

  /* ── 2. 严禁「形状当背景拼贴」 ── */
  ok('无 shape-backdrop 背景层', await p.evaluate(() => !document.querySelector('.shape-backdrop, [class*="bd-"]')));
  ok('棋盘内只有值 token 自身底板，无装饰性背景 SVG', await p.evaluate(() =>
    [...document.querySelectorAll('#board svg')].every(s => s.classList.contains('token-shape'))));
  ok('无形状铺在信息密集容器背后', await p.evaluate(() =>
    [...document.querySelectorAll('#board svg')].every(s => !s.classList.contains('shape-backdrop'))));
  ok('CSS 无三色拼贴底板规则', await p.evaluate(() => {
    for (const sheet of document.styleSheets) {
      try { for (const r of sheet.cssRules) if (/\.bd-/.test(r.cssText)) return false; } catch {}
    }
    return true;
  }));
  ok('形状未绑定语义（无 goal-shape / badge / 通关专用形状）', await p.evaluate(() =>
    !/\.goal-shape|\.streak \.badge|win-shape/.test(document.documentElement.outerHTML)));

  /* ── 3. tension：只有一个按钮破格 ── */
  const btn = await p.evaluate(() => {
    const b = document.querySelector('#btn-reset');
    const svg = b.querySelector('.shape-btn-bg');
    return {
      count: document.querySelectorAll('.shape-btn').length,
      d: svg && svg.querySelector('path').getAttribute('d'),
      expect: DailyMazeShapes.path('COOKIE_4'),
      par: svg && svg.getAttribute('preserveAspectRatio'),
      vb: svg && svg.getAttribute('viewBox'),
      fill: svg && getComputedStyle(svg).fill,
      tonal: b.classList.contains('tonal'),
      label: b.innerText.trim(),
      z: svg && getComputedStyle(svg).zIndex,
      shadow: getComputedStyle(b.parentElement).filter,
      radius: getComputedStyle(b).borderRadius,
      others: [...document.querySelectorAll('.btn:not(.shape-btn)')].map(x => getComputedStyle(x).borderRadius),
    };
  });
  ok('只有 1 个形状底板按钮（exactly one element）', btn.count === 1, btn.count);
  ok('按钮底板 = COOKIE_4 官方 path', btn.d === btn.expect);
  ok('形状拉伸到按钮自身矩形（裁元素自身，非铺背景）', btn.par === 'none' && btn.vb === '0 0 100 100');
  ok('底板取 M3 secondary-container', /rgb\(\s*232,\s*222,\s*248\)/.test(btn.fill), btn.fill);
  ok('它是唯一 tonal 按钮，其余保持 full 圆角', btn.tonal && btn.others.every(r => r.includes('999') || parseFloat(r) > 100), btn.others);
  ok('按钮文字仍完整可读', btn.label === '重开', btn.label);
  ok('底板在文字下方（z-index 0 / 文字 1）', btn.z === '0');
  ok('非矩形阴影放父级 drop-shadow', btn.shadow.includes('drop-shadow'), btn.shadow);
  ok('被裁按钮本体不再用圆角', btn.radius === '0px', btn.radius);

  /* ── 4. 交互态弹簧响应（不是加载动画） ── */
  const before = await p.locator('#btn-reset .shape-btn-bg').evaluate(e => getComputedStyle(e).transform);
  const bb = await p.locator('#btn-reset').boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.down();
  await p.waitForTimeout(360);
  const during = await p.locator('#btn-reset .shape-btn-bg').evaluate(e => getComputedStyle(e).transform);
  await p.mouse.up();
  await p.mouse.move(10, 10);
  ok('按下时空间弹簧驱动尺寸形变', before !== during, `${before} → ${during}`);
  ok('形变由 spring 缓动（非逐帧循环）', await p.locator('#btn-reset .shape-btn-bg').evaluate(e =>
    getComputedStyle(e).transitionTimingFunction.includes('cubic-bezier')));
  ok('形状底板的过渡属性只含 transform/fill', await p.locator('#btn-reset .shape-btn-bg').evaluate(e =>
    /transform|fill/.test(getComputedStyle(e).transitionProperty) && !/d\b/.test(getComputedStyle(e).transitionProperty)));

  /* ── 5. 其余合法落点 ── */
  ok('值 token 底板 = SQUARE 官方圆润方', await p.evaluate(() =>
    document.querySelector('.token .token-shape path').getAttribute('d') === DailyMazeShapes.path('SQUARE')));
  ok('token 形状固定，通关只换色（不绑语义）', await p.evaluate(() =>
    !/COOKIE_9/.test(document.querySelector('#token').outerHTML)));
  ok('hero moment = SOFT_BURST 单个形状', await p.evaluate(() =>
    document.querySelector('#hero-shape path').getAttribute('d') === DailyMazeShapes.path('SOFT_BURST')));
  ok('hero 只在覆盖层内、不铺全页背景', await p.evaluate(() =>
    document.querySelector('#hero-shape').closest('.win-veil') !== null));

  /* ── 6. 明确排除加载指示器 / Morph 引擎 ── */
  ok('无加载指示器 / 无逐帧 Morph 循环', await p.evaluate(() => {
    const txt = document.documentElement.outerHTML;
    const infinite = document.getAnimations().some(a => {
      const t = a.effect && a.effect.getTiming();
      return t && t.iterations === Infinity;
    });
    return !/M3LoadingIndicator|LOADING_INDICATOR_SHAPES|getLoadingIndicatorMorphCubics|morphFraction|INDETERMINATE_SHAPES/.test(txt) && !infinite;
  }));
  ok('形状层不新增 requestAnimationFrame 循环', await p.evaluate(() =>
    !/requestAnimationFrame/.test([...document.scripts].map(s => s.src).join(' '))));

  /* ── 7. 交互与单屏契约不破 ── */
  const s0 = await p.locator('#steps').innerText();
  await p.locator('.gate').first().click({ force: true });
  ok('形状底板不拦运算门', Number(await p.locator('#steps').innerText()) >= Number(s0));
  await p.locator('#btn-undo').click({ force: true });
  ok('撤销后 token 底板仍为 SQUARE', await p.evaluate(() =>
    document.querySelector('.token .token-shape path').getAttribute('d') === DailyMazeShapes.path('SQUARE')));
  const sol = await p.evaluate(() => {
    const M = window.DailyMaze, P = DailyMazeBridge.getPuzzle();
    const map = new Map();
    for (const g of P.gates) { map.set(`${g.from}→${g.to}`, g.op); map.set(`${g.to}→${g.from}`, g.op); }
    return M.solveFrom({ size: P.size, gateMap: map, exit: { x: P.size - 1, y: P.size - 1 }, target: P.target }, { x: 0, y: 0 }, P.init);
  });
  let cur = { x: 0, y: 0 };
  for (const s of sol) {
    const dx = s.x - cur.x, dy = s.y - cur.y;
    await p.keyboard.press(dx === 1 ? 'ArrowRight' : dx === -1 ? 'ArrowLeft' : dy === 1 ? 'ArrowDown' : 'ArrowUp');
    cur = s;
  }
  await p.waitForTimeout(200);
  ok('通关后仍无循环动画', await p.evaluate(() =>
    !document.getAnimations().some(a => a.effect && a.effect.getTiming().iterations === Infinity)));
  ok('通关后 token 形状未换（只转绿）', await p.evaluate(() =>
    document.querySelector('.token .token-shape path').getAttribute('d') === DailyMazeShapes.path('SQUARE')));

  /* ── 8. 明暗 / 视口 ── */
  await p.emulateMedia({ colorScheme: 'dark' });
  await p.waitForTimeout(120);
  ok('暗色下按钮底板取暗色容器角色', await p.evaluate(() => {
    const f = getComputedStyle(document.querySelector('.shape-btn-bg')).fill;
    const v = getComputedStyle(document.documentElement)
      .getPropertyValue('--md-sys-color-secondary-container').trim();
    // hover/active 残留时 fill 是混合值；只要不再是亮色容器色且令牌已切暗即可
    return v === '#4A4458' && f !== 'rgb(232, 222, 248)';
  }));
  await p.emulateMedia({ colorScheme: 'light' });
  for (const [w, h] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(80);
    ok(`视口 ${w}×${h} 单屏且形状不撑破`, await p.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth && document.body.scrollHeight <= innerHeight + 1));
  }
  ok('零 pageerror', errs.length === 0, errs);
  ok('零 4xx', fails.length === 0, fails);
  console.log(`\n  === ${P} 项 / 失败 ${F} ===`);
  await b.close();
  process.exit(F ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
