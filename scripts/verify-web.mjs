/**
 * 零依赖静态自检：接线完整性 + 视觉规范 + 单页资产
 * CI 里 `npm run verify:web` 跑，本地 `node scripts/verify-web.mjs` 亦可。
 */
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
const root = new URL('..', import.meta.url).pathname;
const read = p => readFileSync(join(root, p), 'utf8');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
};

/* www 静态资产 */
for (const f of ['index.html','style.css','maze.js','app.js','widget-bridge.js'])
  ok('www/' + f, existsSync(join(root, 'www', f)));
const html = read('www/index.html');
ok('index 依次加载 app.js 与 widget-bridge.js',
  html.indexOf('app.js') < html.indexOf('widget-bridge.js'));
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

console.log(`\n  === ${pass} 项 / 失败 ${fail} ===`);
process.exit(fail ? 1 : 0);
