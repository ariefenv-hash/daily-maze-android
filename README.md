# 每日一盘 · Android 桌面组件版

从 `数字迷城 V5.2` 大精简而来的「一天一盘」小游戏，接上 Capacitor 混合开发插件，
多一个 2×1 的 Android 桌面组件。**核心玩法不变，桌面不新增玩法。**

## 三步路线（全部落地）

1. **大精简** — 10,030 行 / 336 KB + 24 MB 字体 → 5 个静态文件，只留运算门迷宫
2. **统一视觉规范** — 对齐 `md3e-try` 实验田的 M3 令牌 / 状态层 / 弹簧 / 折角 snackbar
3. **桌面组件接线** — 本仓库：Capacitor 7 + 本地插件 `capacitor-daily-widget/` + CI 构建 APK

## 接线链路

```
www/app.js  ·  DailyMazeBridge.getPuzzle()      ← 唯一数据源（日期 seed 确定性盘面）
      ↓
src/widget-bridge.ts  →  esbuild  →  www/widget-bridge.js   （index.html 在 app.js 之后加载）
      ↓  DailyWidget.isAvailable() / updatePuzzle()
capacitor-daily-widget/src/{definitions,index,web}.ts
      ↓  cap sync 生成 capacitor.plugins.json → PluginManager 自动注册
DailyWidgetPlugin.java  →  SharedPreferences + 主动广播
      ↓
DailyWidgetProvider.java  →  RemoteViews 画 4 个数字  →  点击打开宿主 WebView
```

Capacitor 7 用 `PluginManager` 读 `capacitor.plugins.json` 反射注册，
`MainActivity` 保持默认 `extends BridgeActivity {}`，**不需要手写 `registerPlugin`**。
`cap sync` 同时生成 `capacitor.settings.gradle` 的 include 与 `capacitor.build.gradle` 的依赖。

Web 端 `DailyWidgetWeb` 在 `isAvailable()` 返回 `false`，所以 GitHub Pages 与
`file://` 直开的行为跟纯静态版完全一致，页面里没有任何平台分支。

## 桌面组件长什么样

2×1 卡片，M3E 大圆角 + surface 容器色（明/暗各一套），四个元素：日期、`init → target`、
「最短 N 步」。点整卡打开应用看完整 24 门盘面。
视觉规范从 Web 的 `VISUAL-SPEC.md` 延伸到 `values/colors.xml` / `values-night/colors.xml`。

**硬边界**：RemoteViews 不能跑 WebView / JS / CSS，也不支持任意自定义 View，
所以桌面只能是「原生重绘的极简版」；`updatePeriodMillis` 只是请求、系统可推迟，
因此插件额外发一次主动广播。完整说明见 `capacitor-daily-widget/README.md`。

## 构建

```bash
npm ci
npm run build:bridge      # Web → 原生接线脚本
npm run verify:web        # 40 项静态接线自检
npx cap sync android      # 复制 www + 生成插件注册
cd android && ./gradlew assembleDebug
```

产物：`android/app/build/outputs/apk/debug/app-debug.apk`

## CI

`.github/workflows/build.yml`：Node 22 + JDK 21 → `npm ci` → build:bridge →
verify:web → `tsc --noEmit` → `cap sync` → 校验资产入包 → `assembleDebug` →
上传 APK artifact（名 `daily-maze-debug-apk`）→ 官方 Pages 三件套部署 `www/`。

生成物由 `cap sync` 复跑后 `git diff --exit-code` 卡住，防止接线漂移。

## 诚实留口

- 桌面组件是极简重绘版，不是 WebView 投影；不产生第二套玩法
- 未做签名 release 构建（debug APK 可直装，CI artifact 可直接下载）
- 未在真机 / 模拟器上验证 AppWidget 的添加流程；编译与静态接线由 CI 保证
- 字体 CDN、Google Fonts 外链：本页零外链，中文用系统字体回退栈
