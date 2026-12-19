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

### 自由调整与概况

`daily_widget_info.xml` 把 `resizeMode` 放开为横纵双向，`minResize*` / `maxResize*`
允许从 **1×1 缩到 5×4**；`targetCell*` 只给 2×2 的默认建议（不再是 2×1 锁死）。
`onAppWidgetOptionsChanged()` 按 `OPTION_APPWIDGET_*` 的 dp 尺寸分**紧凑 / 标准 / 扩展**
三档：紧凑只留日期 + `init → target` + 最短步数并缩小字号；标准与扩展显示附加概况
（盘面尺寸、运算门数、种子、连胜、步数、当前值、通关状态）；扩展再把主数字放大到 30sp。
所有文本单行省略，避免拉伸过程中裁字。

进度同步：`app.js` 的 `render()` 是状态唯一汇聚点，末尾派发 `dailymaze:state`；
`widget-bridge.ts` 监听它并调 `updateProgress()`，回到前台再补一次（覆盖跨日与后台通关）。

### 系统字体穿透

`@style/WidgetText` 只引用系统默认 `sans` family，不设 `@font/` 自定义字体、
不设 `android:typeface` 字面值；字号一律 **sp**，动态字号也用 `COMPLEX_UNIT_SP`。
厂商主题商店换字体时覆盖的就是系统默认字体族，RemoteViews 的 TextView 随之换字，
同时跟随系统字体大小设置，与 Web 侧的系统字体回退栈保持同一套视觉语言。

### 应用图标

`scripts/gen-launcher-icons.py` 生成 5 个密度 × 3 类共 15 张 PNG，采用
**方案 D · 最短解轨迹**：不画 24 门盘面，只留一条 4 段阶梯折线（par 语义）、
写 `5` 的实心圆角值 token（沿用 `VISUAL-SPEC.md` §3「唯一实心方块」）、拐点节点圆、
末端虚线终点环、底部三道步数刻度。配色与 widget 的 `values/colors.xml` 同源。
`mipmap-anydpi-v26` 的自适应图标指向 `@mipmap/ic_launcher_foreground` 与
`@color/ic_launcher_background`（明 `#6750A4` / 暗 `#4F378B`）。
Capacitor 默认那两份无引用的青绿网格矢量与默认前景已清除。

几何集中在 `SCHEME` 常量（归一化 1000 系）。`--check` 里的 `check_scheme()` 是
**纯数学**校验（不渲染、不依赖字体）：轨迹恰好 5 点 4 段且无斜线、终点环在末端右前方、
所有元素（含刻度与外溢量）落在 adaptive 保底可见区（中心 72dp = 66.7%）、构图居中；
再对 15 张 PNG 做不贴边 / 安全区 / bbox 居中的像素级检查。图标箭头时代的
「实心等腰三角」断言已随方案更替换掉，防止回退到旧画法。

生成与 `--check` 只依赖 **Pillow**（不引入 numpy 等第二依赖，CI 装包最轻）；
生成时需要一个系统 bold 字体画 token 里的「5」，CI 只跑 `--check` 不重新渲染，
因此不对 runner 提字体要求。CI 里 `Verify launcher icons reproducible` 用 `--check`
验全套尺寸与几何，`Verify launcher icons packaged in APK` 用 `unzip -l` +
`aapt dump badging` 断言**图标确实进了 APK**，并从 APK 解出 adaptive 前景与源码
比对尺寸，防止「源码修好了、APK 里还是旧图」这类漂移。

方案对照与取舍见 `docs/icon-proposals/图标方案说明.md`（六套方案 × 三种外壳的预览与生成脚本）。

## 构建

```bash
npm ci
npm run build:bridge      # Web → 原生接线脚本
npm run verify:web        # 91 项静态接线自检
npx cap sync android      # 复制 www + 生成插件注册
cd android && ./gradlew assembleDebug
```

产物：`android/app/build/outputs/apk/debug/app-debug.apk`

## CI

`.github/workflows/build.yml`：Node 22 + JDK 21 → `npm ci` → build:bridge →
verify:web（91 项）→ `tsc --noEmit` → `cap sync` → `git diff --exit-code` 卡生成物漂移
→ 图标可复跑校验 → 校验资产入包 → `assembleDebug` → **图标入 APK 断言** →
上传 APK artifact（名 `daily-maze-debug-apk`）→ 官方 Pages 三件套部署 `www/`。

生成物由 `cap sync` 复跑后 `git diff --exit-code` 卡住，防止接线漂移。

## 诚实留口

- 桌面组件是极简重绘版，不是 WebView 投影；不产生第二套玩法
- 未做签名 release 构建（debug APK 可直装，CI artifact 可直接下载）
- 未在真机 / 模拟器上验证 AppWidget 的添加流程与拉伸手感；编译、尺寸档位逻辑与图标入包由 CI 保证
- 字体 CDN、Google Fonts 外链：本页零外链，中文用系统字体回退栈
