# 统一视觉规范 · 每日一盘 ↔ md3e-try 实验田

> 第 2 步的产物。**不是把 React 组件搬过来**，而是把实验田的取值抽成一套纯 CSS 令牌，
> 让这个零依赖静态页与实验田说同一种设计语言。逐项来源、落地方式与取舍如下。

## 1. 色：M3 系统角色

`style.css :root` 声明 `--md-sys-color-*`，与实验田 `dist/assets/index-*.css` 中出现的
`--md-sys-color-primary / on-primary / primary-container / on-primary-container /
secondary-container / on-secondary-container / surface / on-surface / outline /
outline-variant` 同一套角色名与取值族。

- 明暗由 `@media (prefers-color-scheme: dark)` 切换，**不写第二套组件**
- `color-scheme: light dark` 同步驱动原生控件（滚动条、选择高亮）
- 派生面用 `color-mix(in srgb, ...)` 实时算，不烘焙第三套色值
- 可选延伸：接 `hybrid-app-plugin/capacitor-material-you` 的 `getSystemColors()`，
  把系统 Monet 角色覆盖到这套变量上，桌面与 Web 同色

**取舍**：实验田的完整 token 表来自 MDC/AOSP 逐值取证，本页只保留当前 UI 真正用到的 12 个角色。
没用到的不复制（全量核查后 0 个零消费令牌），避免"规范很全、页面很轻"变成"规范很全、页面也很重"。

## 2. 状态层：涟漪

实验田 `AospRippleSurface` / `RippleEngine.ts` 的状态层取值：
`hover 0.08 / focus 0.12 / pressed 0.12`（与 frostwaste 侧 AOSP 取值同源）。
三个值分别消费在 `.btn:hover`、`.btn:focus-visible`、`.ripple-wave`。

落地为 `--state-hover / --state-focus / --state-pressed / --state-layer`，
`.ripple-host` + `.ripple-wave` 用 CSS `@keyframes ripple-expand` 做扩散，
时长 `--dur-long 500ms`，缓动 `--motion-emphasized`。

**取舍**：实验田的 WebGL2 `RippleShader`（AOSP 17 逐值移植，含噪声 2.1、
`in_pixelDensity` 双轴、sparkle 等）**没有搬**。本页只有一块卡片需要点击反馈，
上 WebGL2 是杀鸡用牛刀，也破坏 `file://` 直开与零依赖。
这是**范围裁剪**，不是 Web 平台极限——能力齐备，当前实现止步于此。

## 3. 形状：M3E 大圆角

`--shape-sm 12 / md 20 / lg 28 / full 999`，对应实验田
`MaterialShapesGallery` / `materialShapes.ts` 的 `CornerRounding` 圆润度语言。

- 棋盘卡 `--shape-lg`，节点 `--shape-sm`，运算门与按钮 `--shape-full`
- 携带值的 token 用 `--shape-md`，是全场唯一的"实心 + 圆角方块"
- 终点是**虚线描边圆**，与 token 的实心形成"目标 / 当前"的语义对比

**取舍**：不上 `RoundedPolygon` / `Morph` 的 9 形逐帧形变。棋盘是静态网格，
形状变化只发生在 token 的位移上，用 `--motion-spring` 就够了。

## 4. 动效：弹簧手感

实验田 `springPresets.ts` 的 k=200 / ζ=0.6 近似为
`--motion-spring: cubic-bezier(0.34, 1.35, 0.64, 1)`，
`--motion-emphasized: cubic-bezier(0.2, 0, 0, 1)`，
时长 `--dur-short 180 / medium 320 / long 500`。

- token 落位走 spring，是唯一持续动画
- 运算门按下 `scale(.88)` + spring 回弹
- `prefers-reduced-motion` 全量收敛到 `.01ms`

## 5. 反馈：折角 snackbar（呼应 R53 考证）

`.toast` 用 **6px 圆角 + 右上角 12px 直切**：
`clip-path: polygon(0 0, calc(100% - 12px) 0, 100% 12px, 100% 100%, 0 100%)`，
左侧 `::before` 是 3px 轨道刻度虚线，底色 inverse-surface。

这不是随手画的：
- MDC 1.4.0 `CutCornerTreatment.java` 的 `(size,0)–(0,size)` 直线与本式同构
- `ShapeAppearanceModel` 的逐角 `cornerFamily*` 即「其余圆角 + 单角直切」的官方能力
- 2018「Material makes it possible」宣传片的**形状族四连**第二个就是右上角 45° 直切
- 老版 `frostwaste-md3e` 的折角 Toast 原式即此，注释自称「二次转化：不做胶囊，做带轨道刻度的信号条」
- 完整证据链见 `md1-md2-port` 的 `docs/AUDIT-R53.md` 与 `docs/AUDIT.md` 第 53 轮章节

**如实**：MDC Snackbar 默认只有 4dp 纯圆角、**无任何切角资源**
（`mtrl_snackbar_background_corner_radius`）。折角是 shape theming 的品牌化用法，
不是组件出厂皮肤。本页把它作为唯一反馈条，是为了让「实验田 / 老版 / 新精简版」三处视觉同源。

## 6. 按钮与文字

实验田 `MaterialButton` 的两种变体落成 `.btn`（text）与 `.btn.tonal`（filled tonal）：
`--shape-full` 圆角、13px/700、状态层 hover/pressed、`:focus-visible` 才出焦点环。
字体栈沿用实验田的 `Google Sans Flex / Roboto Flex` 优先、中文系统字体回退，
但**不引入 24 MB 本地字体文件**——零外链、`file://` 直开优先。

## 7. 单屏契约

实验田展示页是多板块滚动，本页按调研里的「一画面即契约」收敛：
所有解题信息同屏可见、不滚动、无隐藏线索。
`body::before` 是实验田 `AmbientBackdrop` 的静态化极淡环境光（无 WebGL）。

## 8. 官方几何底板（MDC-Android 1.14.0 MaterialShapes.java）

> 第 4 步的产物。**形状本身就是底板/容器**，不是加载指示器，也不跑 Morph 逐帧形变。
> 这是 M3E 里「形变组件」的另一类合法用途：把官方形状当作承载内容的底层面。

### 来源与导出

实验田 `md3e-try` 的 `MaterialShapesGallery` 收编了 MDC-Android 1.14.0
`MaterialShapes.java L58-497` 的 **35 个公开形状常量**，逐个经
`normalize(shape, radial=true)` 归一，底座是 androidx.graphics.shapes 的
`RoundedPolygon` / `Cubic.circularArc`；实验田 `src/aosp/materialShapes.ts`
（1780 行）是逐顶点逐圆角值的 Web 转译。

本页**不移植那 1780 行**（会破坏零依赖 / `file://` 直开），而是构建期用
`scripts/gen-shapes.mjs` 从实验田真源导出 **5 条 SVG path** 到 `www/shapes.js`：

```
cubicsToSvgPath(polygon.cubics, 50, 50, 50)   // [-1,1] → 0..100 viewBox
```

每条 path 的 sha256 内嵌在 `shapes.js` 的 `MANIFEST`，`--check` 纯 Node 校验，
CI 也跑这一步；手改任一控制点立刻红。形状是**三次贝塞尔闭合轮廓**，
CSS `clip-path` 不便等比缩放，所以用内联 `<svg viewBox="0 0 100 100">` 承载。

### 5 个形状，各有落点（无零消费常量）

| 形状 | 落点 | 角色 |
|---|---|---|
| `COOKIE_9` | 棋盘中央大底板 / 通关时 token 底板 | primary-container，九瓣圆润 |
| `SOFT_BURST` | 棋盘右上拼贴 / 通关浮现层 | secondary-container，柔星芒 |
| `CLAM_SHELL` | 棋盘左下拼贴 / 终点节点虚线描边 | 低权重 primary，贝壳 |
| `COOKIE_4` | 顶栏连胜徽章（14px） | currentColor，四瓣 |
| `SQUARE` | 值 token 底板 | 官方圆润方，与图标 D 的实心圆角方块同源 |

棋盘那一层是 **3 个形状的静态拼贴**（多重几何组件），`pointer-events:none` /
`z-index:0`，棋盘内容 `z-index:1`；三色分别取 `primary-container` /
`secondary-container` / `primary` 的令牌，暗色下再降一档 opacity 免得抢棋盘。
所有底板都走 M3 令牌，没有烘焙第三套色值。

### 一次状态切换，不是加载动画

token 底板平时是 `SQUARE`；通关时**一次性**换成 `COOKIE_9` 并转绿，配合已有的
折角 snackbar 与 1.2s 通关覆盖层。`win-shape` 也是通关时淡入一次的 `SOFT_BURST`。
两处都没有 `requestAnimationFrame` 循环、没有无限迭代动画——**严格排除
`M3LoadingIndicator` 那条 650ms / 7 形逐帧形变线**：生成一个关卡是秒开的，
加载组件在这里没有用途，属于范围裁剪而非「Web 做不到」。

### 取舍与自证

- **范围裁剪**：35 个官方形状只取 5 个；不收编 `Morph` 的 `featureMapper` /
  `cutAndShift` 配对算法，`shapes.js` 只是构建期导出的静态 path 数据（6.8 KB）。
- **不是 Web 极限**：SVG `<path>` 与 CSS `d` 插值在 Chrome 153 都可用（实验田已证），
  这里选静态底板是设计取舍，不是能力缺失。
- 证据：`scripts/verify-shapes.cjs` 真 Chrome + Playwright **29 项**
  （sha256 逐值、拼贴层级、各处底板、通关切换、明暗、4 视口、零循环动画、
  零 4xx、门点击不被拦截）；`npm run verify:web` 静态 **120 项**含形状体系断言；
  `node scripts/gen-shapes.mjs --check` 防导出漂移。

## 规范自检清单

- [x] 运行时零依赖、零外链、无 Tailwind、无 npm 构建；`file://` 直开可用
  （`www/shapes.js` 是构建期从实验田真源导出的静态 path 数据，不是运行时依赖）
- [x] 明暗各一套变量，组件不分支
- [x] 状态层取值与实验田同源
- [x] 涟漪 / 按钮 / 反馈条 / 弹簧 / 形状 全部走令牌
- [x] `prefers-reduced-motion` 与 `color-scheme` 就位
- [x] 每处"没搬实验田完整实现"都在上文标成范围裁剪，不冒充平台极限
- [x] 5 个官方几何底板由构建期真源导出，sha256 清单 + `--check` 防漂移（§8）
- [x] 无加载指示器 / 无逐帧 Morph 循环；通关形状切换是一次性的（§8）

