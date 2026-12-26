/**
 * 系统动态色接线（原生 Monet → CSS 令牌）
 *
 * 与 widget-bridge.ts 同构：esbuild 打成 IIFE 放进 www/，index.html 在
 * style.css 之后加载；纯静态 Pages / file:// 环境里 registerPlugin 的 web
 * 实现返回 available:false，页面行为与静态版完全一致。
 *
 * 接线约束抄自 graphite-workshop-v3/src/aosp/systemTheme/capacitorClient.ts：
 *  1. registerPlugin 返回的是 thenable Proxy，绝不能作为 async 返回值或
 *     Promise.resolve 的参数（会读 .then 并当原生方法调用）；
 *  2. 原生调用一律包 2500ms 超时，老 WebView 可能永不回调；
 *  3. 任何一级失败都静默落到静态基准色板，不弹 toast、不写 console.error。
 *
 * 只覆盖 style.css :root 实际声明的 10 个角色（VISUAL-SPEC.md 第 1 节的
 * 零消费令牌纪律），不注入完整 31 角色表；运算门语义色保持原有辨识配色。
 */
import { MaterialYou } from 'capacitor-material-you';

/** 与 www/style.css :root 声明逐值对齐，顺序也保持一致。 */
const CSS_ROLES = [
  'primary',
  'onPrimary',
  'primaryContainer',
  'secondaryContainer',
  'onSecondaryContainer',
  'surface',
  'onSurface',
  'outline',
  'outlineVariant',
  'onSurfaceVariant',
] as const;

const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const HEX = /^#[0-9A-Fa-f]{6}$/;
const PROBE_TIMEOUT_MS = 2500;

type Scheme = Record<string, string> | null;
interface Palette {
  light: Scheme;
  dark: Scheme;
  isDark: boolean;
  source: string;
}

let palette: Palette | null = null;

/** 原生 promise 超时兜底，永远 reject 而不是挂住整条链。 */
function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(label + ' 超时'));
    }, PROBE_TIMEOUT_MS);
    promise.then(
      (v) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(e);
      },
    );
  });
}

function getBridge(): Record<string, unknown> | null {
  try {
    const cap = (window as unknown as { Capacitor?: Record<string, unknown> }).Capacitor;
    if (!cap || typeof cap !== 'object') return null;
    const native = cap.isNativePlatform;
    if (typeof native === 'function' && (native as () => boolean).call(cap) !== true) return null;
    const platform = cap.getPlatform;
    if (typeof platform === 'function' && (platform as () => string).call(cap) !== 'android') return null;
    return cap;
  } catch {
    return null;
  }
}

/** 把选中的一套角色写成 inline 变量，优先级高于暗色媒体查询里的静态值。 */
function paint(dark: boolean) {
  if (!palette) return;
  const scheme = dark ? palette.dark : palette.light;
  const root = document.documentElement;
  const style = root.style;
  for (const key of CSS_ROLES) {
    const name = '--md-sys-color-' + kebab(key);
    const value = scheme ? scheme[key] : undefined;
    if (value && HEX.test(value)) style.setProperty(name, value);
    else style.removeProperty(name); // 交回 style.css 的静态基准
  }
  root.style.colorScheme = dark ? 'dark' : 'light';
  root.dataset.dynamicColor = palette.source;
  const meta = document.querySelector('meta[name="theme-color"]');
  const surface = scheme ? scheme.surface : undefined;
  if (meta && surface && HEX.test(surface)) meta.setAttribute('content', surface);
}

async function probe() {
  if (!getBridge()) return; // 浏览器 / Pages：保留静态基准色
  try {
    const availability = await withTimeout(MaterialYou.isAvailable(), 'isAvailable');
    if (!availability || !availability.available) return; // 未注册 / 低版本
    const res = await withTimeout(MaterialYou.getSystemColors(), 'getSystemColors');
    // res 是纯 JSON 数据，不是 Capacitor Proxy；只在这里存局部变量再转存。
    if (!res || res.source !== 'monet' || !res.light || !res.dark) return;
    const next: Palette = { light: res.light, dark: res.dark, isDark: !!res.isDark, source: res.source };
    palette = next;
    paint(matchMedia('(prefers-color-scheme: dark)').matches);
  } catch (e) {
    void e; // 静默降级：不弹 toast、不影响解谜
  }
}

function wire() {
  probe();
  // head 里的同步脚本可能早于 Capacitor 的 native-bridge.js 注入；load 后再取一次，
  // probe() 幂等，取到的是同一套色板，不会产生二次换色闪烁。
  window.addEventListener('load', probe, { once: true });
  // 系统切深浅：从缓存的两套色板直接重绘，不必再走原生桥
  const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');
  if (mq && mq.addEventListener) mq.addEventListener('change', (e) => paint(e.matches));
  // 改壁纸 / ColorBlendr 覆盖主题后，应用必然先退到后台：回前台重取
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') probe();
  });
}

wire();
