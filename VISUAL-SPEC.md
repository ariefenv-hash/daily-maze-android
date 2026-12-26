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
- 已落地（动态色穿透）：接 `hybrid-app-plugin/capacitor-material-you` 的
  `getSystemColors()`，由 `src/theme-bridge.ts` 把系统 Monet 角色写成 inline
  `--md-sys-color-*`（优先级高于暗色媒体查询），只覆盖本文件声明的 10 个角色；
  运算门语义色保留原有辨识配色，静态值留作浏览器 / Pages / 旧设备兜底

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

## 8. 官方形状库作「元素自身底板」（MDC-Android 1.14.0 MaterialShapes.java）

> 第 4 步误用后按官方口径重做。**形状不是背景墙纸**，是按钮 / token 这类元素
> 自己的容器与裁切形状；不跑 Morph 逐帧形变、不引入加载指示器。
> 完整考证见 `M3E形状库官方用法考证.md`（本轮外置报告）。

### 官方两条形状线，别混

| | 体系 | 用途 |
|---|---|---|
| A | corner radius scale（10 档 + 逐角 override） | 常规按钮 / 卡片 / dialog 容器；按钮默认 `corner-full` |
| B | **Shape library / 35 官方形状**（RoundedPolygon） | 头像遮罩、图片裁切、hero CTA、**形变按钮容器**、加载指示器 |

B 的硬规矩（m3.material.io Shape 页，M3E 2025-05 更新）：
用得省（sparingly / "ask why this shape, here"）、只在 **exactly one element**
上破格造 tension、morph 必须由交互状态触发、**别铺在信息密集容器背后**、
**形状不绑定固定语义**（shape is versatile, not semantic）。

真源侧佐证：
- MDC-Android 1.14.0 `MaterialShapes.java` 的 35 常量在该版 Views 库里
  **唯一直接消费**是 `LoadingIndicatorDrawingDelegate` 的 7 形 Morph 序列
  ——正是本项目明确排除的那条线。
- 「按钮形状随交互弹簧形变」在 Views 侧由 `StateListShapeAppearanceModel` +
  `MaterialShapeDrawable.setCornerSpringForce()` 实现；Compose 侧由
  `RoundedPolygon.toShape()` + `ToggleButtonShapes(shape, pressedShape, checkedShape)` 实现。

### 来源与导出

实验田 `md3e-try` 的 `src/aosp/materialShapes.ts`（1780 行）是 MDC-Android 1.14.0
`MaterialShapes.java L58-497` 35 常量的逐顶点逐圆角值 Web 转译。本页不移植那
1780 行（会破坏零依赖 / `file://` 直开），而是构建期用 `scripts/gen-shapes.mjs`
从实验田真源导出 **3 条 SVG path** 到 `www/shapes.js`：

```
cubicsToSvgPath(polygon.cubics, 50, 50, 50)   // [-1,1] → 0..100 viewBox
```

每条 path 的 sha256 内嵌 `MANIFEST`，`--check` 纯 Node 校验，CI 也跑。
形状是三次贝塞尔闭合轮廓，用内联 `<svg viewBox="0 0 100 100">` 承载。

### 3 个形状，3 个落点（无零消费常量、无语义绑定）

| 形状 | 落点 | 角色 |
|---|---|---|
| `SQUARE` | 值 token 自身底板 | 官方圆润方，与图标 D 的实心圆角方块同源；通关只转绿、不换形状 |
| `COOKIE_4` | **唯一一个**形状底板按钮（tonal「重开」） | tension 的 exactly one element，`preserveAspectRatio="none"` 拉伸到按钮矩形 |
| `SOFT_BURST` | 通关覆盖层里一处 hero moment 淡入 | moments of delight；不铺背景、不表示「通关」 |

**已删除的误用**：棋盘背后 3 形状静态拼贴（`.bd-cookie9` / `.bd-softburst` /
`.bd-clamshell`）、连胜徽章固定 COOKIE_4、终点节点固定 CLAM_SHELL、通关切
COOKIE_9 这种给形状绑语义的做法。

### 形状按钮怎么落

- SVG 是按钮**自己的底板**：`preserveAspectRatio="none"` 拉伸到按钮矩形，
  本体 `background: transparent` + `border-radius: 0`，填充由 SVG 的
  `fill: var(--md-sys-color-secondary-container)` 承担，文字 `z-index:1`。
- 非矩形阴影放父级 `.shape-btn-wrap { filter: drop-shadow(...) }`；
  直接给被裁元素 `box-shadow` 会被裁掉或退化成矩形框。
- **交互态**：`:active` 用 `--motion-spring`（k=200 ζ=0.6 近似）驱动
  `scale(.93)` 的空间弹簧尺寸形变，状态层走 `color-mix()`。
  这是 Web 侧对 Views `StateListShapeAppearanceModel + SpringForce` /
  Compose `ToggleButtonShapes` 的**近似**，诚实标注为范围裁剪：
  未收编 polygon Morph 引擎，不是逐帧 path 插值，也不是能力缺失
  （CSS `d` 插值在 Chrome 153 可用）。

### 严格排除的东西

`M3LoadingIndicator`、7 形逐帧 Morph 序列、`INDETERMINATE_SHAPES`、
`getLoadingIndicatorMorphCubics`、`requestAnimationFrame` 循环、无限迭代动画
**全部没有**。生成一个关卡是秒开的，加载组件在这里没有用途。

### 取舍与自证

- **范围裁剪**：35 个官方形状只取 3 个；交互态走 corner/空间弹簧近似，
  不收编 `Morph` 的 `featureMapper` / `cutAndShift` 配对算法；`shapes.js`
  只是构建期导出的静态 path 数据（约 5 KB）。
- **不是 Web 极限**：SVG `<path>`、CSS `d` 插值、`mask-image` 在 Chrome 153 都可用。
- 证据：`scripts/verify-shapes.cjs` 真 Chrome + Playwright **39 项**
  （sha256 逐值、**严禁背景拼贴**、tension 唯一、按钮 path/层级/父级阴影、
  交互弹簧、明暗、4 视口、零循环动画、零 4xx、门点击不被拦截）；
  `npm run verify:web` 静态 **123 项**；`gen-shapes.mjs --check` 防导出漂移。

## 规范自检清单

- [x] 运行时零依赖、零外链、无 Tailwind、无 npm 构建；`file://` 直开可用
  （`www/shapes.js` 是构建期从实验田真源导出的静态 path 数据，不是运行时依赖）
- [x] 明暗各一套变量，组件不分支
- [x] 状态层取值与实验田同源
- [x] 涟漪 / 按钮 / 反馈条 / 弹簧 / 形状 全部走令牌
- [x] `prefers-reduced-motion` 与 `color-scheme` 就位
- [x] 每处"没搬实验田完整实现"都在上文标成范围裁剪，不冒充平台极限
- [x] 3 个官方形状由构建期真源导出，sha256 清单 + `--check` 防漂移（§8）
- [x] 形状只作元素自身底板，不铺背景、不绑语义、只有一个破格元素（§8）
- [x] 无加载指示器 / 无逐帧 Morph 循环 / 无 rAF 循环（§8）

