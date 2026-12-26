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
      ↓  updatePuzzle() / updateProgress()（无条件落盘，不查 isAvailable）
capacitor-daily-widget/src/{definitions,index,web}.ts
      ↓  cap sync 生成 capacitor.plugins.json → PluginManager 自动注册
DailyWidgetPlugin.java  →  SharedPreferences + 主动广播
      ↓
DailyWidgetProvider.java  →  RemoteViews 画 4 个数字  →  点击打开宿主 WebView
```

Capacitor 7 用 `PluginManager` 读 `capacitor.plugins.json` 反射注册，
`MainActivity` 保持默认 `extends BridgeActivity {}`，**不需要手写 `registerPlugin`**。
`cap sync` 同时生成 `capacitor.settings.gradle` 的 include 与 `capacitor.build.gradle` 的依赖。

Web 端 `DailyWidgetWeb` 静默返回 `scheduled:false`，所以 GitHub Pages 与
`file://` 直开的行为跟纯静态版完全一致，页面里没有任何平台分支。

### 添加即呈现（时序修复）

旧接线把 `DailyWidget.isAvailable()`（系统返回的 widget id 数）当闸门，
`if (!native) return` 会在组件尚未添加、或某些启动器延迟上报 id 时直接退出，
连状态监听都不注册，于是用户添加组件只能拿到空盘面。现在改为：

1. **App 一启动就无条件落盘**当日盘面与进度，写盘没有副作用；
2. `dailymaze:state` 与回前台监听**无条件注册**，不再在闸门之后；
3. `initialLayout` 指向绝对最小的 `widget_minimal.xml`，系统只要渲染布局就有一张
   空状态卡，不需要先开 App；随后 `onUpdate` 提交白名单化的 `daily_widget.xml`
   替换成完整卡片（`? → ?` 与「打开应用生成今日一盘」）；
4. `DailyWidgetProvider` 把 `onEnabled` / `onUpdate` / 拉伸回调 / 主动广播
   全部收敛到逐 id 的 `paintSafely()`；`APPWIDGET_ENABLED` 由 `super` 分发到
   `onEnabled`，`UPDATE` 由 `super` 分发到 `onUpdate`，自定义 `ACTION_REFRESH`
   走 `paintAll()`，各入口不重复提交 RemoteViews。
5. 桥接层**监听先注册、落盘 fire-and-forget、`wire()` 幂等**：不 `await` 任何插件
   调用结果，避免 Capacitor 桥在个别 ROM 上永久 pending 时把监听注册卡住；
   插件侧每个方法以单一 `call.resolve()` 收口，异常转成 `scheduled:false` 返回。

### 真根因：跨进程 inflate 的白名单（零上下文复核后返工）

此前几轮一直把「载入窗口小部件时出现问题」归因于 `previewLayout`，并宣称
`paintFallback()` 能在加载失败时降级到保命布局 —— **这两条都不成立**。真正的必崩点
是 `daily_widget.xml` 里那条 1dp 分隔线用了 `<View>`：

- AOSP `RemoteViews.onLoadClass()` 通过 `LayoutInflater.Filter` 校验每个节点，
  只放行带 `@RemoteViews.RemoteView` 注解的具体类（`LinearLayout` / `FrameLayout` /
  `TextView` / `ImageView` …），**`android.view.View` 基类没有该注解**；
  父容器设 `gone` 也没用，`LayoutInflater` 仍会实例化全部子节点，直接抛
  `Class not allowed to be inflated android.view.View`。
- 更关键：`new RemoteViews()` 在 App 进程只记录布局 ID 与操作队列，
  `updateAppWidget()` 经 Binder 提交，真正的 `inflate()` 发生在**启动器进程**。
  所以 `paintSafely()` 的 `try/catch` 抓不到这个 `InflateException`，
  `paintFallback()` 根本没机会执行 —— 任何运行期降级都救不了布局本身非法。

按真源收口后的结构：

1. **静态白名单门禁（唯一能拦这类失败的层）**：分隔线改用 `LinearLayout`；
   两份布局剥注释后只允许 AOSP 白名单标签，禁止 `<View`、自定义 style、
   `@string`、保命布局里的任何资源引用。`verify:web` 187 项与 CI 里嵌入的
   标签级 python 校验双向锁死，`<View>` 或非白名单控件再也加不回来。
2. **`initialLayout` 指向绝对最小的 `widget_minimal.xml`**：只含 `LinearLayout` +
   `TextView`、零自定义资源，作为「RemoteViews 可用之前」的第一张卡，
   把添加瞬间的失败面压到理论最低；随后 `onUpdate` 提交已白名单化的主布局。
3. **本进程异常各自收口**：`DailyWidgetProvider` 全入口 `catch (Throwable)`、
   逐 id 隔离、Bundle 判空、`PendingIntent` 单独隔离；`paintFallback()` 保留但
   **只兜本 App 进程的构建/提交异常**（如 Binder 失败），不在文档里夸大其作用范围。
4. **写盘后同步直调刷新**：`DailyWidgetPlugin.refreshWidget()` 直接调
   `DailyWidgetProvider.refreshNow(ctx)`，不再依赖厂商是否放行自发广播；
   `sendBroadcast` 降为兼容兜底。

### previewLayout 已撤掉（真机回归）

曾加过 `android:previewLayout="@layout/daily_widget"` 想让 picker 直接预览真实卡片，
结果 ColorOS 桌面报「载入窗口小部件时出现问题」。该属性是 API 31 才加入的可缩放预览，
由**启动器宿主跨应用 inflate 本应用的布局资源**；部分 OEM host 用自身 Context 解析
资源 ID，会抛 `ResourcesNotFoundException`。按 AOSP `AppWidgetProviderInfo` 语义：
`previewLayout` 优先于 `previewImage`，两者都不提供时 picker 回退到应用图标，
现保持最小声明并加了反向门禁。

**但要诚实更正归因**：撤掉它只是移除了一处叠加风险，当时那张报错卡的**必崩根因**
其实是主布局的 `<View>` 分隔线（见上一节）。`previewLayout` 与 `initialLayout` 都曾
指向同一份非法布局，所以撤掉预览属性后桌面依旧加载失败 —— 这也是前几轮反复打补丁
却没根治的原因。

## 桌面组件长什么样

2×1 卡片（默认建议 2×2，可自由拉伸），M3E 大圆角 + surface 容器色（明/暗各一套），
四个元素：日期、`init → target`、「最短 N 步」。点整卡打开应用看完整 24 门盘面。
没打开过 App 时显示诚实的空状态 `? → ?` 与「打开应用生成今日一盘」，
不再放 `5 → 40` 这类会被误认成真实盘面的占位数字。
视觉规范从 Web 的 `VISUAL-SPEC.md` 延伸到 `values/colors.xml` / `values-night/colors.xml`。

**硬边界**：RemoteViews 不能跑 WebView / JS / CSS，也不支持任意自定义 View，
所以桌面只能是「原生重绘的极简版」；`updatePeriodMillis` 只是请求、系统可推迟，
因此插件写盘后同步直调 `refreshNow()` 刷新，广播仅作兼容兜底。完整说明见
`capacitor-daily-widget/README.md`。

### 自由调整与概况

`daily_widget_info.xml` 把 `resizeMode` 放开为横纵双向，`minResize*` 允许缩到
**1×1**，`targetCell*` 只给 2×2 的默认建议（不再是 2×1 锁死）。**不写死
`maxResizeWidth/Height`**：原先 500dp×400dp 超出常见手机屏幕，部分 OEM picker
会在扫描阶段据此判组件无效而过滤掉，不声明时系统按实际可容纳尺寸给上限。
`onAppWidgetOptionsChanged()` 按 `OPTION_APPWIDGET_*` 的 dp 尺寸分**紧凑 / 标准 / 扩展**
三档：紧凑只留日期 + `init → target` + 最短步数并缩小字号；标准与扩展显示附加概况
（盘面尺寸、运算门数、种子、连胜、步数、当前值、通关状态）；扩展再把主数字放大到 30sp。
所有文本单行省略，避免拉伸过程中裁字。

进度同步：`app.js` 的 `render()` 是状态唯一汇聚点，末尾派发 `dailymaze:state`；
`widget-bridge.ts` 无条件落盘一次后监听它并调 `updateProgress()`，回到前台再补一次
（覆盖跨日与后台通关）。接线层不再依赖 `getAppWidgetIds()` 的结果决定是否工作。

### 系统字体穿透

`@style/WidgetText` 的三项语义（`fontFamily=sans` / `ellipsize=end` / `maxLines=1`）
已**等价摊平**到布局的每个 `TextView`：`daily_widget.xml` 不再引用自定义 style，
避免启动器宿主用受限 Context 跨包 inflate 时解析 style 失败。`values/styles.xml`
仍作为规范存档保留。不设 `@font/` 自定义字体、不设 `android:typeface` 字面值；
字号一律 **sp**，动态字号也用 `COMPLEX_UNIT_SP`，厂商主题字体与系统字号设置照常穿透，
与 Web 侧的字体回退栈保持同一套视觉语言。

### 应用图标

`scripts/gen-launcher-icons.py` 生成 5 个密度 × 4 类共 20 张 PNG，采用
**方案 D · 最短解轨迹**：不画 24 门盘面，只留一条 4 段阶梯折线（par 语义）、
写 `5` 的实心圆角值 token（沿用 `VISUAL-SPEC.md` §3「唯一实心方块」）、拐点节点圆、
末端虚线终点环、底部三道步数刻度。配色与 widget 的 `values/colors.xml` 同源。
`mipmap-anydpi-v26` 的自适应图标指向 `@mipmap/ic_launcher_foreground` 与
`@color/ic_launcher_background`（明 `#6750A4` / 暗 `#4F378B`）。
Capacitor 默认那两份无引用的青绿网格矢量与默认前景已清除。

几何集中在 `SCHEME` 常量（归一化 1000 系）。`--check` 里的 `check_scheme()` 是
**纯数学**校验（不渲染、不依赖字体）：轨迹恰好 5 点 4 段且无斜线、终点环在末端右前方、
所有元素（含刻度与外溢量）落在 adaptive 保底可见区（中心 72dp = 66.7%）、构图居中；
再对 20 张 PNG 做不贴边 / 安全区 / bbox 居中的像素级检查。图标箭头时代的
「实心等腰三角」断言已随方案更替换掉，防止回退到旧画法。

生成与 `--check` 只依赖 **Pillow**（不引入 numpy 等第二依赖，CI 装包最轻）；
生成时需要一个系统 bold 字体画 token 里的「5」，CI 只跑 `--check` 不重新渲染，
因此不对 runner 提字体要求。CI 里 `Verify launcher icons reproducible` 用 `--check`
验全套尺寸与几何，`Verify launcher icons packaged in APK` 用 `unzip -l` +
`aapt dump badging` 断言**图标确实进了 APK**，并从 APK 解出 adaptive 前景与源码
比对尺寸，防止「源码修好了、APK 里还是旧图」这类漂移。

### 主题图标（跟随设备主题色）

两份 `mipmap-anydpi-v26/ic_launcher*.xml` 的 `<adaptive-icon>` 都加了
`<monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>`。Android 13+
（API 33）开启系统「主题图标 / Themed icons」时，系统取这层的 **alpha 掩膜**，
用壁纸派生的动态色着色背景层与前景层；低版本忽略该标签，继续使用彩色前景。

单色层由同一 `SCHEME` 几何渲染，与彩色前景**形状零漂移**：
- 前景纯白、无色相（不把 `#6750A4` 烘焙进取色层）
- token 里的「5」由紫底改为**透明挖空**，让着色后的背景层从数字处透出，
  与彩色版「5 露底色」语义一致
- 三道刻度改低 alpha，tint 后自然更淡，保留「次级」层次

`--check` 的 `check_monochrome()` 用 4 条强断言守住这些性质：排除两处有意
语义差异区后主体 alpha 掩膜逐像素一致 / 非透明像素无色相 / 「5」真挖空 /
刻度层次在。CI 另从 APK 解出二进制 XML 验 `monochrome` 声明，并比对单色层尺寸。

### 启动画面与「安装界面仍是旧图标」的排查

现象：APK 文件图标、桌面图标都是新版，但**系统安装确认页**与**打开应用时的圆形图标遮罩**
仍是 Capacitor 默认的蓝色 X 占位图。

**代码层真因（已修）**：`android/app/src/main/res/` 下曾有 **11 张 `splash.png`**
（横竖屏 × 5 密度 + 1 张 drawable/），是 Capacitor 模板自带的启动图；
`values/styles.xml` 的 `AppTheme.NoActionBarLaunch` 把 `android:background` 指向它，
`MainActivity` 又专门用了这个 theme。之前只清了默认青绿网格矢量与前景，
**漏了这 11 张 PNG**。Android 12+ 的系统 SplashScreen 会从 launch theme 的
windowBackground 提取图案放进圆形遮罩——这就是「打开时的图标遮罩」。
本轮已全部删除，并把 launch theme 改成 `core-splashscreen 1.0.1` 的标准属性：

```xml
<item name="windowSplashScreenBackground">@color/ic_launcher_background</item>
<item name="windowSplashScreenAnimatedIcon">@color/ic_launcher_background</item>
<item name="android:background">@color/ic_launcher_background</item>
```

早期版本这里指向 `@mipmap/ic_launcher_monochrome`，让起始窗口在**屏幕中心**
画单色层图标并淡入收束；这正是点桌面组件时「从中间出来、回中间去」的直接来源，
会把 Launcher 注入的卡片展开动画盖掉。现在图标与背景同取一套色，起始窗口是整片
纯色，仍沿用原有昼夜两套色，无写死色值、无渐变；`android:background` 只作
API<31 的纯色兜底。不设 `postSplashScreenTheme`：Capacitor `BridgeActivity`
不调用 `installSplashScreen()`。

**厂商侧推断（非本仓可控）**：`versionCode` 原为 1、`versionName` 原为 `"1.0"`，
从首版至今未变；同包名 + 同版本号反复覆盖安装时，MIUI 安装器
（`com.miui.packageinstaller`）按包名缓存应用图标，可能直接复用旧图标；
也不排除其预览取的是 launch theme 的 windowBackground。这一条**没有厂商源码可证**，
属按行业惯例推断。本轮把版本递增到 **`versionCode 2` / `versionName "1.0.1"`**
破缓存；若清了缓存仍显示旧图，需要清安装器数据或重启一次。

**排除项**：不是 mipmap 图标没换——20 张 PNG 全量重生成过，APK 文件与桌面都显示新版。

**生效条件（如实）**：设备 Android 13+、用户在系统设置里开启主题图标、且
启动器支持该特性；三者缺一即回落到固定色版本。厂商实现差异不属本仓可控范围。
效果模拟见 `docs/icon-proposals/图标_主题色模拟.png`（6 组动态色 + 固定色对照）。
**桌面组件**跟随系统动态色已一并接入，见下节。

方案对照与取舍见 `docs/icon-proposals/图标方案说明.md`（六套方案 × 三种外壳的预览与生成脚本）。

### 官方形状库作元素自身底板（第 4 步修正）

按 M3E 官方口径重做：**形状不是背景墙纸**。MDC-Android 1.14.0
`MaterialShapes.java` 的 35 形状里只取 3 个，由 `scripts/gen-shapes.mjs`
从实验田 `materialShapes.ts` 逐值导出到 `www/shapes.js`（sha256 + `--check`）：

- `SQUARE` → 值 token 自身底板
- `COOKIE_4` → **唯一一个**形状底板按钮（tension 的 exactly one element）
- `SOFT_BURST` → 通关覆盖层里一处 hero moment 淡入

已删除棋盘背后 3 形状静态拼贴、连胜徽章 / 终点节点 / 通关切形状等
「铺背景 + 给形状绑语义」的误用。交互态用空间弹簧驱动按钮底板尺寸形变，
对应 Views `StateListShapeAppearanceModel + SpringForce` 与 Compose
`ToggleButtonShapes`；**没有引入形变加载指示器、没有收编 1780 行 Morph 引擎**，
保住零依赖 / `file://` 直开。

官方两条形状线、源码佐证与自我纠错详见 `VISUAL-SPEC.md` §8；真浏览器专项
`node scripts/verify-shapes.cjs`（需先起 `python3 -m http.server 5423 --directory www`）。

## 构建

```bash
npm ci
npm run build:bridge      # Web → 原生接线脚本
npm run verify:web        # 187 项静态接线自检
npx cap sync android      # 复制 www + 生成插件注册
cd android && ./gradlew assembleDebug
```

产物：`android/app/build/outputs/apk/debug/app-debug.apk`

## CI

`.github/workflows/build.yml`：Node 22 + JDK 21 → `npm ci` → build:bridge →
verify:web（187 项）→ `tsc --noEmit` → `cap sync` → `git diff --exit-code` 卡生成物漂移
→ 图标可复跑校验 → 校验资产入包 → `assembleDebug` → **图标入 APK 断言** →
上传 APK artifact（名 `daily-maze-debug-apk`）→ 官方 Pages 三件套部署 `www/`。

生成物由 `cap sync` 复跑后 `git diff --exit-code` 卡住，防止接线漂移。

## 诚实留口

- 桌面组件是极简重绘版，不是 WebView 投影；不产生第二套玩法
- 未做签名 release 构建（debug APK 可直装，CI artifact 可直接下载）
- 真机（ColorOS 系）复现的「载入窗口小部件时出现问题」，经零上下文复核定位到
  `<View>` 分隔线违反 AOSP `RemoteViews` 白名单，已改为 `LinearLayout` 并加静态门禁；
  但拉伸手感、点击整卡回宿主、`widget_minimal.xml` 作为 initialLayout 在真机上的
  实际呈现仍无模拟器/真机完整实证
- 跨进程 `InflateException` 无法被 App 进程捕获，这是机制限制：运行期降级只能兜
  本进程异常，布局合法性只能靠编译期门禁保证。此前文档把它们混为一谈，已更正
- 部分 OEM 启动器对小组件 picker 的扫描口径与 `RemoteViews.apply()` 实现不公开，
  去掉超屏 `maxResize*`、撤 `previewLayout`、白名单化布局、同步直调刷新是按
  AOSP `AppWidgetProviderInfo` / `RemoteViews` 语义做的收口，不能保证覆盖所有
  厂商私有实现
- 字体 CDN、Google Fonts 外链：本页零外链，中文用系统字体回退栈


## 系统动态色穿透（Monet → WebView → 桌面组件）

此前 `style.css :root` 是烘焙的 M3 基准紫，原生层也不解析动态色，所以系统壁纸、
类原生主题与单应用主题覆盖（ColorBlendr 的「强制执行每个应用主题」）都落不到
界面上。现在按四层补齐，**静态页行为不变**：

| 层 | 落地 |
| --- | --- |
| 原生插件 | `capacitor-material-you/` 本地包（`hybrid-app-plugin` 同源副本，含 `dist/` 编译产物），`cap sync` 注册 `MaterialYouPlugin`；`DynamicColors.wrapContextIfAvailable` 解析 31 个 MD3 角色，浅深两套一次返回 |
| 宿主主题 | `MainActivity.onCreate` 调 `DynamicColors.applyToActivityIfAvailable(this)`，让系统/单应用动态色 overlay 落到宿主 Activity；`app/build.gradle` 显式依赖 material 1.12.0 |
| Web 接线 | `src/theme-bridge.ts` → `www/theme-bridge.js`，`isAvailable()` → `getSystemColors()` → 把 10 个 CSS 角色写成 inline 变量、同步 `meta[theme-color]` 与 `color-scheme`；系统深浅切换从缓存两套重绘，回前台重取覆盖改壁纸/改主题 |
| 桌面组件 | `values-v31` / `values-night-v31` 的 `colors.xml` 引用 AOSP 系统色资源（`@android:color/system_*`），低版本回落原静态色 |

降级如实：`source !== 'monet'`（含 8.1–11 的壁纸种子）、插件未注册、原生调用超时
（2500ms）、非 Capacitor 环境，一律保留静态基准色板，不伪称系统动态色，也不弹错。
`registerPlugin` 的 thenable Proxy 只活在局部变量，绝不作为 async 返回值；theme bridge
用 `--alias:@capacitor/core=./node_modules/@capacitor/core` 固定到宿主 7.6.11，
避免把插件 devDependency 里的 core 8 打包进来。

CI 断言覆盖：插件注册 `MaterialYouPlugin`、`theme-bridge.js` 入 APK 资产且含
`getSystemColors`、`verify:web` 的 187 项自检、以及 `cap sync` 后零漂移。

## 桌面组件点击动画（Android 13「从哪来回哪去」）

真机上同机部分小组件点开时能从卡片位置展开、返回时缩回原处，本仓却是
「从中间出来、回中间去」。按 `aosp-mirror/platform_frameworks_base` 的
`android-13.0.0_r1` 原文逐行核对：

- `RemoteViews.setOnClickPendingIntent()` 只包一层 `RemoteResponse.fromPendingIntent()`；
  默认 handler 走 `startPendingIntent(view, pi, response.getLaunchOptions(view))`。
- `getLaunchOptions()` 把 `RemoteViews.getSourceBounds(view)`（被点击 view 的屏幕矩形）
  写进 `Intent.getSourceBounds()`，其余一律 `ActivityOptions.makeBasic()` +
  `FLAG_ACTIVITY_NEW_TASK`；`config_overrideRemoteViewsActivityTransition` 为 `false`，
  没调 `addSharedElement` 也不走 `createSharedElementActivityOptions()`。
  旧版本默认的 `makeScaleUpAnimation` 在 13 已被换成 `makeBasic()`。
- 「从哪来回哪去」属于官方《实现同步应用转换》那套：由 Launcher/SystemUI 用
  `ActivityOptions.makeRemoteAnimation` / `RemoteAnimationAdapter` 注册，
  Launcher3 的 `QuickstepTransitionManager` 用 `FloatingIconView` 取
  `launcherIconBounds` 算图标/卡片 → 全屏窗口的缩放位移。这套 options 由**启动方**
  构造，widget provider 指定不了。

真机录屏三帧证明「圆角白卡从桌面浮出、收起回桌面」的形态存在，且**整张圆角卡
本身就能作源**，不是必须小图标锚点。因此本轮不动点击锚点（仍挂 `widget_root`，
28dp 圆角卡形态），也不加 `addSharedElement`（`BridgeActivity` 无对应
`transitionName`），只收掉两处会盖掉 host 注入的东西：

| 改动 | 意图 |
| --- | --- |
| `windowSplashScreenAnimatedIcon` 从 `@mipmap/ic_launcher_monochrome` 改为 `@color/ic_launcher_background`（与背景同源） | 起始窗口是整片纯色，不再有居中应用图标的淡入/收束抢戏；沿用昼夜两套色，无写死色值、无渐变 |
| `attachOpenIntent()` 的 Intent 加 `FLAG_ACTIVITY_NEW_TASK \| FLAG_ACTIVITY_CLEAR_TASK` | 每次点 widget 重建 task 与窗口，而不是把后台既有 `singleTask` 拉前台；热启动不建立新的 `RemoteTransition`，最容易退化成系统默认中心动画 |

`launchMode` 保持 Capacitor 模板的 `singleTask` 不动（评估过 `singleTop`／默认：
前者仍复用栈顶、不解决热启动，后者会让 WebView 多实例）。`verify:web` 与 CI
各加了 5 条源码门禁锁住这条链路，并禁止 provider 侧自造
`makeRemoteAnimation` / `addSharedElement` / `makeScaleUpAnimation`。

**这是试验项，需真机复核**：`CLEAR_TASK` 的代价是 WebView 重载，若真机上出现
重载感或闪一下，回退 `attachOpenIntent()` 里这一行即可；主题纯色改动可独立保留。
最终是否播「卡片展开 → 缩回」仍取决于该启动器是否为这次启动注入
`RemoteTransition`，厂商实现不公开，本仓只能保证不覆盖它。
