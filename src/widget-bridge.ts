/**
 * 桌面组件接线（Web → 原生）
 *
 * 纯静态页不跑 Vite/TS，所以这里用 esbuild 打成一个 IIFE 放进 www/，
 * 由 index.html 在 app.js 之后加载；app.js 暴露的 DailyMazeBridge 是唯一数据源。
 * 非 Capacitor 环境（GitHub Pages / file://）里 registerPlugin 的 web 实现
 * 会静默返回 scheduled:false，页面行为与纯静态版完全一致。
 */
import { DailyWidget } from 'capacitor-daily-widget';
import type { DailyWidgetPuzzle, DailyWidgetProgress } from 'capacitor-daily-widget';

declare global {
  interface Window {
    DailyMazeBridge?: {
      getPuzzle(): DailyWidgetPuzzle;
      getProgress(): DailyWidgetProgress;
    };
  }
}

/* 原生桥不可用时静默降级：不弹 toast、不写 console.error、不影响解谜 */
async function safe(fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) { void e; }
}

function pushProgress() {
  const bridge = window.DailyMazeBridge;
  if (!bridge) return;
  safe(() => DailyWidget.updateProgress(bridge.getProgress()));
}

async function wire() {
  const bridge = window.DailyMazeBridge;
  if (!bridge) return;                       // 页面还没就绪，不该发生
  let native = false;
  try { native = (await DailyWidget.isAvailable()).available; } catch (e) { void e; }
  if (!native) return;                       // 没放桌面组件，什么都不做

  await safe(() => DailyWidget.updatePuzzle(bridge.getPuzzle()));
  pushProgress();

  // app.js 的 render() 是状态唯一汇聚点；回到前台再补一次，覆盖跨日与后台通关
  window.addEventListener('dailymaze:state', pushProgress);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      safe(() => DailyWidget.updatePuzzle(bridge.getPuzzle()));
      pushProgress();
    }
  });
}

if (document.readyState === 'complete') wire();
else window.addEventListener('load', wire);
