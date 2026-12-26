/**
 * 桌面组件接线（Web → 原生）
 *
 * 纯静态页不跑 Vite/TS，所以这里用 esbuild 打成一个 IIFE 放进 www/，
 * 由 index.html 在 app.js 之后加载；app.js 暴露的 DailyMazeBridge 是唯一数据源。
 * 非 Capacitor 环境（GitHub Pages / file://）里 registerPlugin 的 web 实现
 * 会静默返回 scheduled:false，页面行为与纯静态版完全一致。
 *
 * 时序口径：App 一启动就把当日盘面写进原生 SharedPreferences，**不以
 * isAvailable()（系统返回的 widget id 数）为闸门**。部分启动器/系统下
 * getAppWidgetIds() 会返回空或延迟上报，旧闸门会让接线层直接退出，
 * 用户添加组件时只能拿到空盘面。现在无论组件是否已添加都落盘，
 * 写盘本身没有副作用；添加时 onUpdate 能立刻读到真实盘面，
 * 即便还没落盘，initialLayout 也以完整的空状态骨架兜底。
 *
 * 健壮性口径：**监听先注册、落盘 fire-and-forget、wire 幂等**。
 * 不 await 任何插件调用的结果 —— Capacitor 桥若在个别 ROM 上永久 pending，
 * 旧写法会把 wire() 卡在 await 处，导致状态监听根本没机会注册。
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
function safe(fn: () => Promise<unknown>) {
  try {
    const p = fn();
    if (p && typeof p.catch === 'function') p.catch(() => void 0);
  } catch (e) { void e; }
}

function pushPuzzle() {
  const bridge = window.DailyMazeBridge;
  if (!bridge) return;
  safe(() => DailyWidget.updatePuzzle(bridge.getPuzzle()));
}

function pushProgress() {
  const bridge = window.DailyMazeBridge;
  if (!bridge) return;
  safe(() => DailyWidget.updateProgress(bridge.getProgress()));
}

let wired = false;

function wire() {
  if (wired) return;
  const bridge = window.DailyMazeBridge;
  if (!bridge) return;                       // 页面还没就绪，不该发生
  wired = true;

  // 监听与落盘结果完全解耦，先注册，避免任何 Promise 阻塞后续同步链路
  window.addEventListener('dailymaze:state', pushProgress);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      pushPuzzle();                        // 回前台补推，覆盖跨日与后台通关
      pushProgress();
    }
  });

  // 无条件落盘，不 await、不查 isAvailable
  pushPuzzle();
  pushProgress();
}

if (document.readyState === 'complete') wire();
else window.addEventListener('load', wire);
