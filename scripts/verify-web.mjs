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
for (const f of ['index.html','style.css','shapes.js','maze.js','app.js','widget-bridge.js'])
  ok('www/' + f, existsSync(join(root, 'www', f)));
const html = read('www/index.html');
ok('index 依次加载 shapes.js / app.js / widget-bridge.js',
  html.indexOf('shapes.js') < html.indexOf('app.js') && html.indexOf('app.js') < html.indexOf('widget-bridge.js'));
ok('无外链资源', !/(https?:)?\/\/[^\s"']+\.(js|css|woff2?)/.test(html));
ok('单屏契约 viewport', html.includes('viewport-fit=cover'));

/* Web → 原生接线 */
const bridge = read('src/widget-bridge.ts');
ok('bridge 从本地插件包导入', bridge.includes("from 'capacitor-daily-widget'"));
ok('bridge 先查 isAvailable', bridge.includes('isAvailable()'));
ok('bridge 推当日盘面', bridge.includes('updatePuzzle(bridge.getPuzzle())'));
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
ok('capacitor.plugins.json 注册 1 个插件', capPlugins.length === 1);
ok('classpath 指向 DailyWidgetPlugin', capPlugins[0].classpath === 'com.dailymaze.capacitor.DailyWidgetPlugin');
ok('capacitor.settings.gradle include 插件', read('android/capacitor.settings.gradle').includes("':capacitor-daily-widget'"));
ok('capacitor.build.gradle 依赖插件', read('android/app/capacitor.build.gradle').includes("project(':capacitor-daily-widget')"));
ok('MainActivity 继承 BridgeActivity', read('android/app/src/main/java/com/dailymaze/app/MainActivity.java').includes('extends BridgeActivity'));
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
ok('maxResize 允许放大', info.includes('maxResizeWidth="500dp"') && info.includes('maxResizeHeight="400dp"'));
ok('默认建议 2×2 而非 2×1', info.includes('targetCellWidth="2"') && info.includes('targetCellHeight="2"'));
const lay = read('capacitor-daily-widget/android/src/main/res/layout/daily_widget.xml');
ok('扩展概况区块存在', ['widget_extra','widget_meta','widget_progress'].every(x => lay.includes('android:id="@+id/'+x+'"')));
ok('概况默认隐藏', lay.includes('android:visibility="gone"'));
ok('所有 TextView 走统一 style', (lay.match(/style="@style\/WidgetText"/g) || []).length === 7);
ok('单行省略防裁字', lay.includes('@style/WidgetText') && read('capacitor-daily-widget/android/src/main/res/values/styles.xml').includes('android:ellipsize">end'));
const sty = read('capacitor-daily-widget/android/src/main/res/values/styles.xml');
ok('系统字体穿透 sans', sty.includes('<item name="android:fontFamily">sans</item>'));
ok('不锁自定义字体', !/<item[^>]*>@font\//.test(sty) && !lay.includes('@font/'));
ok('字号一律 sp', !lay.includes('android:textSize="\d+dp"'));
const prov = read('capacitor-daily-widget/android/src/main/java/com/dailymaze/capacitor/DailyWidgetProvider.java');
ok('onAppWidgetOptionsChanged 重绘', prov.includes('onAppWidgetOptionsChanged'));
ok('按 options 判三档', prov.includes('OPTION_APPWIDGET_MIN_WIDTH') && prov.includes('OPTION_APPWIDGET_MAX_HEIGHT'));
ok('动态字号用 sp', prov.includes('COMPLEX_UNIT_SP') && prov.includes('setTextViewTextSize'));
ok('概况区块按档位显隐', prov.includes('setViewVisibility'));
ok('Provider 消费进度字段', ['steps','value','streak','won'].every(x => prov.includes('"'+x+'"')));
const plg = read('capacitor-daily-widget/android/src/main/java/com/dailymaze/capacitor/DailyWidgetPlugin.java');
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
   styles.includes('@mipmap/ic_launcher_monochrome'));
ok('启动背景与图标同源', styles.includes('windowSplashScreenBackground') && styles.includes('@color/ic_launcher_background'));
ok('Capacitor 默认 splash.png 全清',
   !existsSync(join(root, 'android/app/src/main/res/drawable/splash.png')) &&
   readdirSync(join(root, 'android/app/src/main/res')).filter(d => d.startsWith('drawable')).length === 0);
ok('versionCode/versionName 已递增（破厂商安装器图标缓存）',
   /versionCode\s+([2-9]|\d{2,})/.test(read('android/app/build.gradle')) &&
   read('android/app/build.gradle').includes('versionName "1.0.1"'));
// 官方几何底板（MDC-Android 1.14.0 MaterialShapes.java，构建期导出）
const shapes = read('www/shapes.js');
const gen = read('scripts/gen-shapes.mjs');
const shCss = read('www/style.css');
ok('shapes.js 标注真源与导出方式',
   shapes.includes('MaterialShapes.java') && shapes.includes('cubicsToSvgPath') && shapes.includes('MANIFEST'));
ok('5 个形状均有 sha256 清单', (shapes.match(/"(SQUARE|COOKIE_9|SOFT_BURST|COOKIE_4|CLAM_SHELL)": "[a-f0-9]{64}"/g) || []).length === 5);
ok('gen-shapes.mjs 支持 --check 防漂移', gen.includes("args.includes('--check')") && gen.includes('function check()'));
ok('CI 校验几何底板导出未漂移', read('.github/workflows/build.yml').includes('gen-shapes.mjs --check'));
ok('形状底板有独立浏览器专项', existsSync(join(root, 'scripts/verify-shapes.cjs')));
ok('底板挂载点齐全', ['shape-backdrop','streak-badge','win-shape'].every(id => html.includes('id="' + id + '"')));
ok('CSS 定义三色拼贴底板', ['.bd-cookie9','.bd-softburst','.bd-clamshell'].every(c => shCss.includes(c)));
ok('CSS 定义 token / goal / badge 形状底板',
   ['.token-shape','.goal-shape','.streak .badge','.win-shape'].every(c => shCss.includes(c)));
ok('app.js 挂载 5 个形状（无零消费常量）',
   ['COOKIE_9','SOFT_BURST','CLAM_SHELL','COOKIE_4','SQUARE'].every(id => read('www/app.js').includes("'" + id + "'")));
ok('底板静态、不参与指针事件', shCss.includes('pointer-events: none') && shCss.includes('z-index: 0'));
ok('明确排除形变加载指示器',
   !/M3LoadingIndicator|LOADING_INDICATOR_SHAPES|getLoadingIndicatorMorphCubics|morphFraction/.test(shapes + read('www/app.js') + css));
ok('底板仍走 M3 令牌（无烘焙色）',
   shCss.includes('var(--md-sys-color-primary-container)') && shCss.includes('var(--md-sys-color-secondary-container)'));
ok('shapes.js 同步进 APK 资产（android/.gitignore 忽略该目录，须强制跟踪）',
   existsSync(join(root, 'android/app/src/main/assets/public/shapes.js')) &&
   read('android/app/src/main/assets/public/shapes.js') === shapes);

console.log(`\n  === ${pass} 项 / 失败 ${fail} ===`);
process.exit(fail ? 1 : 0);
