/**
 * 零依赖静态自检：接线完整性 + 视觉规范 + 单页资产
 * CI 里 `npm run verify:web` 跑，本地 `node scripts/verify-web.mjs` 亦可。
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

/* www 静态资产 */
for (const f of ['index.html','style.css','shapes.js','maze.js','app.js','widget-bridge.js','theme-bridge.js'])
  ok('www/' + f, existsSync(join(root, 'www', f)));
const html = read('www/index.html');
ok('index 依次加载 shapes.js / app.js / widget-bridge.js',
  html.indexOf('shapes.js') < html.indexOf('app.js') && html.indexOf('app.js') < html.indexOf('widget-bridge.js'));
ok('无外链资源', !/(https?:)?\/\/[^\s"']+\.(js|css|woff2?)/.test(html));
ok('单屏契约 viewport', html.includes('viewport-fit=cover'));

/* Web → 原生接线 */
const bridge = read('src/widget-bridge.ts');
ok('bridge 从本地插件包导入', bridge.includes("from 'capacitor-daily-widget'"));
ok('bridge 不以 isAvailable 为闸门', !bridge.includes('(await DailyWidget.isAvailable())') && !bridge.includes('if (!native) return'));
ok('bridge 无条件落盘当日盘面', bridge.includes('updatePuzzle(bridge.getPuzzle())') && bridge.indexOf('updatePuzzle(bridge.getPuzzle())') < bridge.indexOf("'dailymaze:state'"));
ok('bridge 监听注册不在闸门之后', bridge.indexOf('addEventListener') > bridge.indexOf('updatePuzzle(bridge.getPuzzle())'));
ok('bridge 非原生环境静默降级', bridge.includes('catch (e)'));
ok('bridge 读 DailyMazeBridge', bridge.includes('window.DailyMazeBridge'));
const app = read('www/app.js');
ok('app.js 暴露 getPuzzle', app.includes('getPuzzle: ()'));
ok('app.js 暴露 getProgress', app.includes('getProgress: ()'));
ok('打包产物含插件方法名', read('www/widget-bridge.js').includes('updatePuzzle'));

/* 插件 TS 三件套 */
for (const f of ['definitions.ts','index.ts','web.ts'])
  ok('插件 src/' + f, existsSync(join(root, 'capacitor-daily-widget/src', f)));
ok('插件注册名 DailyWidget', read('capacitor-daily-widget/src/index.ts').includes("'DailyWidget'"));
ok('Web 实现静默返回', read('capacitor-daily-widget/src/web.ts').includes('scheduled: false'));
ok('definitions 含 gates 字段', read('capacitor-daily-widget/src/definitions.ts').includes('gates:'));

/* Android 接线 */
const capPlugins = JSON.parse(read('android/app/src/main/assets/capacitor.plugins.json'));
ok('capacitor.plugins.json 注册 2 个插件', capPlugins.length === 2);
ok('classpath 指向 DailyWidgetPlugin', capPlugins.some(x => x.classpath === 'com.dailymaze.capacitor.DailyWidgetPlugin'));
ok('classpath 指向 MaterialYouPlugin', capPlugins.some(x => x.classpath === 'com.materialyou.capacitor.MaterialYouPlugin'));
ok('capacitor.settings.gradle include 插件', read('android/capacitor.settings.gradle').includes("':capacitor-daily-widget'"));
ok('capacitor.build.gradle 依赖插件', read('android/app/capacitor.build.gradle').includes("project(':capacitor-daily-widget')"));
ok('capacitor.settings.gradle include 动态色插件', read('android/capacitor.settings.gradle').includes("':capacitor-material-you'"));
ok('capacitor.build.gradle 依赖动态色插件', read('android/app/capacitor.build.gradle').includes("project(':capacitor-material-you')"));
ok('MainActivity 继承 BridgeActivity', read('android/app/src/main/java/com/dailymaze/app/MainActivity.java').includes('extends BridgeActivity'));
/* 系统动态色穿透（原生 Monet → CSS 令牌） */
const themeSrc = read('src/theme-bridge.ts');
const themeJs = read('www/theme-bridge.js');
const appGradle = read('android/app/build.gradle');
const mainAct = read('android/app/src/main/java/com/dailymaze/app/MainActivity.java');
const myPkg = JSON.parse(read('capacitor-material-you/package.json'));
ok('本地插件包名为 capacitor-material-you', myPkg.name === 'capacitor-material-you' && existsSync(join(root, 'capacitor-material-you/dist/index.js')));
ok('插件原生实现为 MaterialYouPlugin', read('capacitor-material-you/android/src/main/java/com/materialyou/capacitor/MaterialYouPlugin.java').includes('@CapacitorPlugin(name = "MaterialYou")'));
ok('theme bridge 从本地插件包导入', themeSrc.includes("from 'capacitor-material-you'"));
ok('theme bridge 先查 isAvailable', themeSrc.includes('isAvailable()'));
ok('theme bridge 调 getSystemColors', themeJs.includes('getSystemColors'));
ok('theme bridge 带原生超时兜底', themeSrc.includes('PROBE_TIMEOUT_MS') && themeSrc.includes('withTimeout'));
ok('theme bridge 不 return Capacitor Proxy', themeSrc.includes('void e;') && !themeSrc.includes('return MaterialYou'));
ok('theme bridge 只写 CSS 声明的角色', themeSrc.includes('CSS_ROLES') && themeSrc.includes("'onSurfaceVariant'") && !themeSrc.includes('surfaceContainerHighest'));
ok('theme bridge 同步 meta theme-color', themeSrc.includes('theme-color'));
ok('theme bridge 跟随系统深浅', themeSrc.includes("prefers-color-scheme: dark"));
ok('theme bridge 回前台重取', themeSrc.includes("'visibilitychange'"));
ok('index 在 style.css 之后加载 theme-bridge.js', html.indexOf('style.css') < html.indexOf('theme-bridge.js'));
ok('静态基准色板仍是浏览器/Pages 兜底', read('www/style.css').includes('--md-sys-color-primary: #6750A4'));
ok('宿主显式依赖 material 1.12.0', appGradle.includes('com.google.android.material:material:1.12.0'));
ok('宿主 Activity 应用动态色覆盖层', mainAct.includes('DynamicColors.applyToActivityIfAvailable(this)'));
ok('widget 浅色档引用 AOSP 系统色资源', read('capacitor-daily-widget/android/src/main/res/values-v31/colors.xml').includes('@android:color/system_neutral1_10'));
ok('widget 暗色档引用 AOSP 系统色资源', read('capacitor-daily-widget/android/src/main/res/values-night-v31/colors.xml').includes('@android:color/system_neutral1_900'));
ok('CI 校验动态色插件已注册', read('.github/workflows/build.yml').includes("grep -q 'MaterialYouPlugin'"));
ok('CI 校验 theme-bridge.js 已入 APK 资产', read('.github/workflows/build.yml').includes('public/theme-bridge.js'));
ok('CI 校验桌面组件入包', read('.github/workflows/build.yml').includes('Verify app widget packaged in APK'));

const manifest = read('capacitor-daily-widget/android/src/main/AndroidManifest.xml');
ok('receiver 声明 APPWIDGET_UPDATE', manifest.includes('android.appwidget.action.APPWIDGET_UPDATE'));
ok('receiver 声明 provider meta-data', manifest.includes('android.appwidget.provider'));
ok('receiver exported 显式', manifest.includes('android:exported='));
ok('receiver 位于 application 内', manifest.indexOf('<application>') < manifest.indexOf('android:name="com.dailymaze.capacitor.DailyWidgetProvider"') && manifest.indexOf('</application>') > manifest.indexOf('android:resource="@xml/daily_widget_info"'));
ok('插件 Java 含 @CapacitorPlugin', read('capacitor-daily-widget/android/src/main/java/com/dailymaze/capacitor/DailyWidgetPlugin.java').includes('@CapacitorPlugin(name = "DailyWidget")'));
ok('Provider 用 RemoteViews', read('capacitor-daily-widget/android/src/main/java/com/dailymaze/capacitor/DailyWidgetProvider.java').includes('RemoteViews'));
ok('widget 布局引用规范色', read('capacitor-daily-widget/android/src/main/res/layout/daily_widget.xml').includes('@drawable/widget_bg'));

/* 视觉规范 */
const css = read('www/style.css');
ok('M3 令牌在 CSS', css.includes('--md-sys-color-primary'));
ok('折角 snackbar', css.includes('calc(100% - 12px) 0, 100% 12px'));
ok('弹簧缓动', css.includes('--motion-spring'));
ok('reduced-motion 收敛', css.includes('prefers-reduced-motion'));
ok('暗色令牌覆盖', css.includes('@media (prefers-color-scheme: dark)'));
ok('CI 配置存在', existsSync(join(root, '.github/workflows/build.yml')));

/* 小部件自由调整 + 概况 + 字体穿透 */
const info = read('capacitor-daily-widget/android/src/main/res/xml/daily_widget_info.xml');
ok('resizeMode 横向+纵向', info.includes('resizeMode="horizontal|vertical"'));
ok('minResize 允许缩到 1 格', info.includes('minResizeWidth="40dp"') && info.includes('minResizeHeight="40dp"'));
ok('不写死超屏 maxResize（避免 OEM picker 过滤）', !info.includes('maxResizeWidth=') && !info.includes('maxResizeHeight='));
ok('默认建议 2×2 而非 2×1', info.includes('targetCellWidth="2"') && info.includes('targetCellHeight="2"'));
ok('不声明 previewLayout（OEM host 跨包 inflate 雷区）', !info.includes('android:previewLayout='));
ok('不声明 previewImage（回退到 app icon 作 picker 预览）', !info.includes('android:previewImage='));
ok('initialLayout 指向绝对最小布局（添加即有卡）', info.includes('android:initialLayout="@layout/widget_minimal"'));
ok('widgetCategory 明确桌面', info.includes('android:widgetCategory="home_screen"'));
ok('receiver label 走资源', read('capacitor-daily-widget/android/src/main/AndroidManifest.xml').includes('android:label="@string/widget_label"'));
ok('空状态文案有字符串资源', read('capacitor-daily-widget/android/src/main/res/values/strings.xml').includes('name="widget_empty"'));
const lay = read('capacitor-daily-widget/android/src/main/res/layout/daily_widget.xml');
ok('扩展概况区块存在', ['widget_extra','widget_meta','widget_progress'].every(x => lay.includes('android:id="@+id/'+x+'"')));
ok('概况默认隐藏', lay.includes('android:visibility="gone"'));
ok('布局不引用自定义 style（OEM host 无 theme 会解析失败）', !lay.includes('style="@style/'));
ok('布局不引用 @string（少一层跨包字符串解析）', !lay.includes('="@string/'));
ok('7 个 TextView 属性等价摊平',
  (lay.match(/android:fontFamily="sans"/g) || []).length === 7 &&
  (lay.match(/android:ellipsize="end"/g) || []).length === 7 &&
  (lay.match(/android:maxLines="1"/g) || []).length === 7);
const sty = read('capacitor-daily-widget/android/src/main/res/values/styles.xml');
ok('style 规范仍存档 sans / ellipsize / maxLines',
  ['android:fontFamily">sans','android:ellipsize">end','android:maxLines">1'].every(x => sty.includes(x)));
ok('不锁自定义字体', !/<item[^>]*>@font\//.test(sty) && !lay.includes('@font/'));
ok('字号一律 sp', !lay.includes('android:textSize="\d+dp"'));
ok('initialLayout 是诚实空状态（无假盘面数字）',
  lay.includes('android:text="?"') && !lay.includes('android:text="5"') && !lay.includes('android:text="40"'));
ok('空状态提示是字面量', lay.includes('android:text="打开应用生成今日一盘"'));
/* AOSP RemoteViews.onLoadClass 的 LayoutInflater.Filter 白名单：
   只认带 @RemoteViews.RemoteView 注解的具体类，android.view.View 基类不在其中。
   注释里的示例文字要先剥掉，避免误命中。 */
const RV_WHITELIST = new Set([
  'AdapterViewFlipper','FrameLayout','GridLayout','GridView','LinearLayout','ListView',
  'RelativeLayout','StackView','ViewFlipper','ViewStub',
  'AnalogClock','Button','Chronometer','ImageButton','ImageView','ProgressBar',
  'TextClock','TextView','CheckBox','RadioButton','RadioGroup','Switch'
]);
const stripXml = s => s.replace(/<!--[\s\S]*?-->/g, '').replace(/<\?xml[^>]*\?>/g, '');
const xmlTags = s => [...new Set([...stripXml(s).matchAll(/<([A-Za-z][A-Za-z0-9_.]*)/g)].map(m => m[1]))];
const badTags = s => xmlTags(s).filter(t => !RV_WHITELIST.has(t));
ok('主布局仅用 RemoteViews 白名单标签', badTags(lay).length === 0, badTags(lay).join(','));
ok('主布局无 <View> 基类标签（AOSP Filter 必拒）', !/<View[\s/>]/.test(stripXml(lay)));
ok('分隔线改用白名单控件', !stripXml(lay).includes('<View ') && stripXml(lay).includes('android:layout_height="1dp"'));
const fb = read('capacitor-daily-widget/android/src/main/res/layout/widget_minimal.xml');
ok('保命布局仅用 RemoteViews 白名单标签', badTags(fb).length === 0, badTags(fb).join(','));
ok('保命布局无 <View> 基类标签', !/<View[\s/>]/.test(stripXml(fb)));
ok('保命布局存在且是最小 RemoteViews', fb.includes('widget_minimal_root') && fb.includes('widget_minimal_text'));
ok('保命布局零自定义资源引用',
  !/@style\/|@string\/|@color\/|@drawable\//.test(fb) && fb.includes('每日一盘 · 打开应用生成今日一盘'));
const prov = read('capacitor-daily-widget/android/src/main/java/com/dailymaze/capacitor/DailyWidgetProvider.java');
ok('Provider 全入口 catch Throwable 收口', (prov.match(/catch \(Throwable/g) || []).length >= 8);
ok('逐 id 隔离 paintSafely', prov.includes('private void paintSafely(') && prov.includes('paintFallback(ctx, mgr, id)'));
ok('保命布局被真正引用', prov.includes('R.layout.widget_minimal') && prov.includes('R.id.widget_minimal_root'));
ok('options Bundle 判空', prov.includes('if (o == null) return 1;'));
ok('PendingIntent 构建异常隔离', prov.includes('private static void attachOpenIntent(') && prov.includes('FLAG_IMMUTABLE'));
ok('onEnabled 立刻重绘', prov.includes('public void onEnabled(') && prov.includes('paintAll(ctx)'));
ok('paintAll 只由自定义刷新触发（ENABLED 走 onEnabled，不重复提交）',
  prov.includes('private void paintAll(') && prov.includes('ACTION_REFRESH.equals(action)') && !prov.includes('ACTION_APPWIDGET_ENABLED.equals(action)'));
ok('UPDATE 不在 onReceive 重复提交 RemoteViews', !prov.includes('ACTION_APPWIDGET_UPDATE.equals(action)'));
ok('Provider 空状态文案走资源', prov.includes('R.string.widget_empty'));
ok('onAppWidgetOptionsChanged 重绘', prov.includes('onAppWidgetOptionsChanged'));
ok('按 options 判三档', prov.includes('OPTION_APPWIDGET_MIN_WIDTH') && prov.includes('OPTION_APPWIDGET_MAX_HEIGHT'));
ok('动态字号用 sp', prov.includes('COMPLEX_UNIT_SP') && prov.includes('setTextViewTextSize'));
ok('概况区块按档位显隐', prov.includes('setViewVisibility'));
ok('Provider 消费进度字段', ['steps','value','streak','won'].every(x => prov.includes('"'+x+'"')));
const plg = read('capacitor-daily-widget/android/src/main/java/com/dailymaze/capacitor/DailyWidgetPlugin.java');
ok('Plugin 异常收口不逃逸', (plg.match(/catch \(Throwable/g) || []).length >= 4);
ok('Plugin 单一 resolve 出口', plg.includes('private static void finish(') && (plg.match(/call\.resolve\(r\)/g) || []).length === 2);
ok('Provider 暴露同步直调刷新入口', prov.includes('static void refreshNow('));
ok('Provider 声明宿主 inflate 失败抓不到（不夸大降级）', prov.includes('本类的 try/catch 抓不到'));
ok('Plugin 写盘后同步直调刷新（绕开 OEM 广播拦截）',
  plg.includes('private static void refreshWidget(') && plg.includes('DailyWidgetProvider.refreshNow(ctx)'));
ok('Plugin 广播仅剩兼容兜底（写盘两处均走直调）', plg.includes('sendBroadcast(i)') && (plg.match(/refreshWidget\(ctx\)/g) || []).length === 2);
ok('bridge 监听优先且 fire-and-forget', !bridge.includes('await safe(') && bridge.indexOf('addEventListener') < bridge.indexOf('pushPuzzle();\n  pushProgress();'));
ok('bridge wire 幂等', bridge.includes('let wired = false;') && bridge.includes('if (wired) return;'));
ok('bridge Promise 异常静默吞掉', bridge.includes('p.catch('));
ok('Plugin 暴露 updateProgress', plg.includes('public void updateProgress'));
ok('Plugin 存门数', plg.includes('"gates"'));
ok('definitions 含 Progress 接口', read('capacitor-daily-widget/src/definitions.ts').includes('DailyWidgetProgress'));
ok('Web 实现静默 updateProgress', read('capacitor-daily-widget/src/web.ts').includes('updateProgress'));
ok('bridge 推进度', bridge.includes('updateProgress(bridge.getProgress())'));
ok('bridge 监听状态事件', bridge.includes("'dailymaze:state'"));
ok('bridge 回前台补推', bridge.includes("'visibilitychange'"));
ok('app.js 派发状态事件', app.includes("new Event('dailymaze:state')"));

/* 应用图标（CI 也会把它打进 APK） */
for (const d of ['mdpi','hdpi','xhdpi','xxhdpi','xxxhdpi'])
  for (const f of ['ic_launcher.png','ic_launcher_round.png','ic_launcher_foreground.png','ic_launcher_monochrome.png'])
    ok('图标 '+d+'/'+f, existsSync(join(root, 'android/app/src/main/res/mipmap-'+d, f)));
ok('图标背景用 M3 primary', read('android/app/src/main/res/values/ic_launcher_background.xml').includes('#6750A4'));
ok('图标背景有暗色档', existsSync(join(root, 'android/app/src/main/res/values-night/ic_launcher_background.xml')));
ok('adaptive 指向前景 PNG', read('android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml').includes('@mipmap/ic_launcher_foreground'));
ok('图标生成脚本存在', existsSync(join(root, 'scripts/gen-launcher-icons.py')));
const gic = read('scripts/gen-launcher-icons.py');
ok('图标采用方案 D 最短解轨迹', gic.includes('SCHEME = dict(') && gic.includes('最短解轨迹'));
ok('D：4 段阶梯而非斜线/箭头', gic.includes('轨迹出现斜线') && !gic.includes('d.polygon(tri'));
ok('D：起点值 token + 虚线终点环', gic.includes("token_text") && gic.includes("'goal'") && gic.includes('d.arc('));
ok('D：par 步数刻度', gic.includes("'par'") && gic.includes("par_r"));
ok('图标几何自检可跑', gic.includes('def check_scheme()') && gic.includes('check_scheme()'));
ok('图标脚本只依赖 Pillow', !/__import__\('numpy'\)|import numpy/.test(gic) && gic.includes('ImageChops'));
ok('CI 校验图标几何', read('.github/workflows/build.yml').includes('gen-launcher-icons.py --check'));
ok('CI 校验图标入 APK', read('.github/workflows/build.yml').includes('Verify launcher icons'));
// Android 13+ themed icon（系统动态色）
const anydpi = 'android/app/src/main/res/mipmap-anydpi-v26/';
const li = read(anydpi + 'ic_launcher.xml');
const lir = read(anydpi + 'ic_launcher_round.xml');
ok('两份 adaptive-icon 均声明 monochrome 层',
   [li, lir].every(x => x.includes('<monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>')));
ok('单色层由同一几何常量生成', gic.includes('def motif(size, monochrome=False)') && gic.includes('monochrome=True'));
ok('单色层强校验存在', gic.includes('def check_monochrome()') && gic.includes('check_monochrome()'));
ok('CI 校验 monochrome 入 APK', read('.github/workflows/build.yml').includes("grep -q 'ic_launcher_monochrome'"));
ok('CI 校验 adaptive-icon 声明 monochrome', read('.github/workflows/build.yml').includes("b'monochrome' in d.replace"));
// 启动画面（Capacitor 默认蓝色 X 占位图残留 → 安装界面/打开遮罩）
const styles = read('android/app/src/main/res/values/styles.xml');
ok('launch theme 不再引用 Capacitor splash.png', !styles.includes('@drawable/splash'));
ok('启动画面取单色层（跟随动态色）',
   styles.includes('windowSplashScreenAnimatedIcon') &&
   styles.includes('@color/ic_launcher_background'));
ok('启动背景与图标同源', styles.includes('windowSplashScreenBackground') && styles.includes('@color/ic_launcher_background'));
ok('launch theme 不画居中应用图标（不抢 widget 展开动画）',
   !styles.includes('@mipmap/ic_launcher_monochrome'));
/* 桌面组件点击 → 应用窗口的过渡（Android 13「从哪来回哪去」） */
const appManifest = read('android/app/src/main/AndroidManifest.xml');
ok('点击锚点仍是整张圆角卡 widget_root（非自造小图标）',
   prov.includes('setOnClickPendingIntent(rootId, pi)') && lay.includes('@drawable/widget_bg'));
ok('点击 Intent 请求新 task 转场（避免 singleTask 热启动退化）',
   prov.includes('FLAG_ACTIVITY_CLEAR_TASK') && prov.includes('FLAG_ACTIVITY_NEW_TASK'));
ok('launchMode 保持 Capacitor 的 singleTask 契约', appManifest.includes('android:launchMode="singleTask"'));
ok('provider 侧不自造远程/缩放/共享元素动画',
   !/makeRemoteAnimation|addSharedElement|makeScaleUpAnimation|overridePendingTransition/.test(prov));
ok('Capacitor 默认 splash.png 全清',
   !existsSync(join(root, 'android/app/src/main/res/drawable/splash.png')) &&
   readdirSync(join(root, 'android/app/src/main/res')).filter(d => d.startsWith('drawable')).length === 0);
ok('versionCode/versionName 已递增（破厂商安装器图标缓存）',
   /versionCode\s+([2-9]|\d{2,})/.test(read('android/app/build.gradle')) &&
   read('android/app/build.gradle').includes('versionName "1.0.1"'));
// 官方形状库用法（MDC-Android 1.14.0 MaterialShapes.java，构建期导出）
const shapes = read('www/shapes.js');
const gen = read('scripts/gen-shapes.mjs');
const shCss = read('www/style.css');
const appJs = read('www/app.js');
ok('shapes.js 标注真源与导出方式',
   shapes.includes('MaterialShapes.java') && shapes.includes('cubicsToSvgPath') && shapes.includes('MANIFEST'));
ok('只导出 3 个形状且均有 sha256 清单（sparingly）',
   (shapes.match(/"(SQUARE|COOKIE_4|SOFT_BURST)": "[a-f0-9]{64}"/g) || []).length === 3 &&
   !/COOKIE_9|CLAM_SHELL|LOADING_INDICATOR_SHAPES/.test(shapes));
ok('gen-shapes.mjs 支持 --check 防漂移', gen.includes("args.includes('--check')") && gen.includes('function check()'));
ok('CI 校验形状导出未漂移', read('.github/workflows/build.yml').includes('gen-shapes.mjs --check'));
ok('形状用法有独立浏览器专项', existsSync(join(root, 'scripts/verify-shapes.cjs')));
ok('无背景拼贴挂载点', !html.includes('shape-backdrop') && !html.includes('streak-badge'));
ok('形状按钮与 hero 挂载点齐全', ['btn-reset','hero-shape'].every(id => html.includes('id="' + id + '"')));
ok('CSS 严禁三色拼贴背景层', !/\.bd-|shape-backdrop|goal-shape|streak \.badge|win-shape/.test(shCss));
ok('CSS：形状只裁按钮自身 / token 自身 / 单处 hero',
   ['.shape-btn-bg','.shape-btn-wrap','.token-shape','.hero-shape'].every(c => shCss.includes(c)));
ok('CSS：非矩形阴影放父级 drop-shadow', shCss.includes('.shape-btn-wrap { filter: drop-shadow'));
ok('CSS：交互态走空间弹簧（非加载动画）',
   shCss.includes(':active .shape-btn-bg') && shCss.includes('var(--motion-spring)') &&
   shCss.includes('StateListShapeAppearanceModel') && shCss.includes('ToggleButtonShapes'));
ok('app.js 只挂 3 个形状（无零消费常量）',
   ['SQUARE','COOKIE_4','SOFT_BURST'].every(id => appJs.includes("'" + id + "'")) &&
   !/COOKIE_9|CLAM_SHELL/.test(appJs));
ok('形状语义解绑（不叫终点/连胜/通关专用形状）',
   !/goal-shape|badge|通关专用/.test(appJs + shCss));
ok('明确排除形变加载指示器与 Morph 引擎',
   !/M3LoadingIndicator|LOADING_INDICATOR_SHAPES|getLoadingIndicatorMorphCubics|morphFraction|INDETERMINATE_SHAPES/.test(shapes + appJs + css));
ok('形状层仍走 M3 令牌（无烘焙色）',
   shCss.includes('var(--md-sys-color-primary-container)') && shCss.includes('var(--md-sys-color-secondary-container)'));
ok('shapes.js 同步进 APK 资产（android/.gitignore 忽略该目录，须强制跟踪）',
   existsSync(join(root, 'android/app/src/main/assets/public/shapes.js')) &&
   read('android/app/src/main/assets/public/shapes.js') === shapes);

console.log(`\n  === ${pass} 项 / 失败 ${fail} ===`);
process.exit(fail ? 1 : 0);
