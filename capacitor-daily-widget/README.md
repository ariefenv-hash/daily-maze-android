# capacitor-daily-widget

第 3 步的**最小可行骨架**：给「每日一盘」加一个 2×1 的 Android 桌面组件。

与 `hybrid-app-plugin` 现有 4 个插件同构（`definitions.ts` / `index.ts` / `web.ts`
+ `android/` + `@CapacitorPlugin`），可直接作为第 5 个插件并进那个仓库。

## 分工

| 层 | 做什么 |
|---|---|
| Web（`DailyMazeBridge.getPuzzle()`） | 已有的确定性每日盘面，零改动 |
| `DailyWidgetPlugin`（Java） | 只把 `date/init/target/par` 写进 SharedPreferences 并广播刷新 |
| `DailyWidgetProvider`（Java） | RemoteViews 渲染 4 个数字，点击打开宿主 WebView |
| `capacitor-material-you`（已接入） | 给 WebView 送系统 Monet 色板；widget 侧由 `values-v31/colors.xml` 引用 AOSP 系统色资源，把视觉规范延伸到桌面 |

## 硬边界（如实）

- **RemoteViews 不能跑 WebView / JS / CSS**，也不支持任意自定义 View。桌面组件只能是「原生重绘的极简版」，
  24 个运算门不上桌面。想画完整盘面必须走 Glance/Compose 或系统 `RemoteViews` 的有限控件集，
  那已经不是「小组件」而是第二套 UI 实现，与本轮「简洁」的目标相悖。
- `updatePeriodMillis=86400000` 只是**请求**，系统可推迟；所以插件里额外发了一次主动广播，
  `onEnabled` / `onUpdate` / 拉伸回调与 `ACTION_REFRESH` 全部收敛到逐 id 隔离的
  `paintSafely()`。
- 添加组件时系统可能只渲染 `initialLayout`、不立刻发 `APPWIDGET_UPDATE`，所以该布局的默认值
  就是完整的空状态骨架（`? → ?` + 「打开应用生成今日一盘」），不含假盘面数字。
- **三条防线**：① 跨包布局只用框架控件/属性/颜色资源/字面量，不引用自定义 style 与
  `@string`；② 主布局构建或提交抛异常时 `paintFallback()` 降级到
  `res/layout/widget_minimal.xml`（零自定义资源引用的保命布局）；③ 全入口
  `catch (Throwable)`，逐 id 隔离，异常绝不逃逸到接收器（OEM 桌面正是据此判加载失败）。
- 插件每个 `@PluginMethod` 以单一 `call.resolve()` 收口，原生异常转 `scheduled:false`，
  不让 Capacitor 的 Promise 永久 pending。
- 桌面组件**不产生新玩法**：点开就回到同一张盘，仍是每日一题、一个动词。
- 编译由仓库根的 GitHub Actions（`assembleDebug`）验证；本地开发时 `npm run build:apk` 复跑。
- `capacitor.plugins.json` 由 `cap sync` 生成，Capacitor 7 的 `PluginManager` 自动注册，
  **不需要**在 `MainActivity` 手写 `registerPlugin`。

## Web 侧接线（已落地）

`src/widget-bridge.ts` 用 esbuild 打成 `www/widget-bridge.js`，`index.html` 在 `app.js` 之后加载：

```ts
import { DailyWidget } from 'capacitor-daily-widget';
const bridge = window.DailyMazeBridge;
// 不查 isAvailable()：部分系统/启动器会延迟上报 widget id，闸门会让接线层直接退出
await DailyWidget.updatePuzzle(bridge.getPuzzle());
window.addEventListener('dailymaze:state', () =>
  DailyWidget.updateProgress(bridge.getProgress()));
```

`app.js` 暴露的 `DailyMazeBridge.getPuzzle()` 是唯一数据源，接线层不新增字段。

Web 端 `DailyWidgetWeb` 静默返回 `scheduled:false`，所以纯静态 Pages 版不需要任何平台分支。

## 本仓库已接线的增强

- **自由调整**：`res/xml/daily_widget_info.xml` 放开 `minResize*` 与 `resizeMode`，
  默认建议 2×2；不写死超出屏幕的 `maxResize*`，避免部分 OEM picker 直接过滤掉组件。
  **不声明 `previewLayout`**：真机 ColorOS 上它让启动器跨包 inflate 布局并报
  「载入窗口小部件时出现问题」，已撤掉，picker 回退到应用图标作预览（`verify:web`
  与 CI 有反向门禁）。`DailyWidgetProvider.onAppWidgetOptionsChanged()` 按
  `OPTION_APPWIDGET_*` 分紧凑 / 标准 / 扩展三档，动态改字号（`COMPLEX_UNIT_SP`）与
  `widget_extra` 概况区块可见性。
- **概况**：`updateProgress()` 接收 Web 侧 `getProgress()` 的快照，显示盘面尺寸、
  运算门数、种子、连胜、步数、当前值、通关状态。
- **字体穿透**：`values/styles.xml` 的 `@style/WidgetText` 语义（`sans` / `ellipsize=end` /
  `maxLines=1`）已等价摊平到每个 `TextView`，布局不再引用自定义 style；字号一律 `sp`，
  跟随厂商主题字体与系统字号。
- **应用图标**：由仓库根 `scripts/gen-launcher-icons.py` 生成，CI 断言已打进 APK。
- **入包断言**：CI 的 `Verify app widget packaged in APK` 校验合并后 manifest 的 receiver、
  `res/xml/daily_widget_info.xml` / `res/layout/daily_widget.xml` /
  `res/layout/widget_minimal.xml` / `widget_bg.xml`、dex 内两个类、APK 侧插件注册与
  `widget-bridge.js`，并有源码侧反向门禁（禁止 `previewLayout`、布局自定义 style、
  保命布局的资源引用被加回），防止「源码修好了 APK 里还是旧实现」。
