/*
 * @license SPDX-License-Identifier: Apache-2.0
 * 桌面组件渲染：RemoteViews 不能跑 WebView / JS / CSS，所以只画原生 TextView。
 * 点击整块卡片 → 打开宿主 MainActivity（Capacitor 的 WebView 承载完整盘面）。
 *
 * 自由调整：onAppWidgetOptionsChanged 在用户拉伸时回调，按 options 的 dp 尺寸
 * 分紧凑 / 标准 / 扩展三档，动态改字号与附加概况区块的可见性，避免裁字。
 *
 * 【健壮性口径 · 真根因收口】RemoteViews 的 XML inflate 发生在**启动器宿主
 * 进程**，AOSP RemoteViews.onLoadClass 用 LayoutInflater.Filter 校验
 * @RemoteViews.RemoteView 注解，白名单不含 android.view.View 基类。原布局里的
 * <View> 分隔线因此必抛 InflateException，桌面显示「载入窗口小部件时出现问题」。
 * 该异常跨进程、**本类的 try/catch 抓不到**，所以任何「运行期降级到保命布局」
 * 都拦不住它 —— 唯一可靠解法是布局本身静态合法，由 verify:web / CI 白名单门禁保证。
 *
 * 现在三条防线各自负责的范围（不再夸大）：
 *   1. 布局合法性（静态门禁）+ initialLayout 指向绝对最小的 widget_minimal.xml，
 *      保证「添加即有卡」；随后 onUpdate 提交白名单化的 daily_widget.xml。
 *   2. paintSafely() 逐 id 隔离**本 App 进程**的构建/提交异常（如 Binder 失败），
 *      降级到 widget_minimal.xml；它不承诺拦截宿主进程的 inflate 失败。
 *   3. 所有入口 catch (Throwable) 收口，异常不逃逸到广播接收器。
 * 另外 refreshNow() 供 Plugin 写盘后同步直调刷新，不依赖厂商是否放行自发广播。
 * 依赖数据只来自 SharedPreferences，不依赖 App 是否打开过、也不依赖
 * getAppWidgetIds() 的上报结果（后者在部分系统上会延迟或为空）。
 */
package com.dailymaze.capacitor;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;

public class DailyWidgetProvider extends AppWidgetProvider {

    /** 首个组件被添加：立刻重绘，不等 updatePeriodMillis，也不等宿主 App 启动。 */
    @Override
    public void onEnabled(Context ctx) {
        try { paintAll(ctx); } catch (Throwable t) { /* 不让异常逃逸到接收器 */ }
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        try {
            if (ids == null) return;
            for (int id : ids) paintSafely(ctx, mgr, id);
        } catch (Throwable t) { /* 不让异常逃逸到接收器 */ }
    }

    /** Android 12+ 拉伸/缩小时回调；旧版本由 launcher 重新发 APPWIDGET_UPDATE 兜底。 */
    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle newOptions) {
        try { paintSafely(ctx, mgr, id); } catch (Throwable t) { /* 同上 */ }
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        // super 会分发到 onEnabled / onUpdate / onAppWidgetOptionsChanged，
        // 那些回调内部已各自隔离异常；这里再收口一次，杜绝厂商 host 的
        // 私有广播或畸形 Intent 把异常抛回桌面进程。
        try {
            super.onReceive(ctx, intent);
        } catch (Throwable t) { /* 系统分发失败也不能让接收器崩 */ }

        String action = intent == null ? null : intent.getAction();
        // 只处理自定义刷新：ENABLED 已由 super → onEnabled → paintAll 处理，
        // UPDATE 已由 super → onUpdate 处理，这里不重复提交 RemoteViews。
        if (DailyWidgetPlugin.ACTION_REFRESH.equals(action)) {
            try { paintAll(ctx); } catch (Throwable t) { /* 同上 */ }
        }
    }

    /**
     * 供 Plugin 写盘后**同步直调**：不经过 sendBroadcast，避免部分国产 ROM 延迟、
     * 合并或拦截应用自发广播导致首帧迟迟不刷。内部已全量异常收口。
     */
    static void refreshNow(Context ctx) {
        try { new DailyWidgetProvider().paintAll(ctx); }
        catch (Throwable t) { /* 不让异常回传给 Capacitor 桥接层 */ }
    }

    /** 读当前已添加的组件 id 并逐个重绘；没有组件时静默返回，不构成接线闸门。 */
    private void paintAll(Context ctx) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, DailyWidgetProvider.class));
            if (ids == null || ids.length == 0) return;
            for (int id : ids) paintSafely(ctx, mgr, id);
        } catch (Throwable t) { /* getAppWidgetIds 在个别 ROM 上可能抛异常 */ }
    }

    /** 单个 id 的失败不波及其他 id，也不波及其他广播。仅兜本进程异常，不承诺拦截宿主 inflate 失败。 */
    private void paintSafely(Context ctx, AppWidgetManager mgr, int id) {
        try {
            paint(ctx, mgr, id);
        } catch (Throwable t) {
            try { paintFallback(ctx, mgr, id); } catch (Throwable t2) { /* 保命布局也失败则静默 */ }
        }
    }

    /** 三档：紧凑只留日期 + 数字 + par；标准加概况；扩展再放大主数字。 */
    private static int tier(AppWidgetManager mgr, int id) {
        Bundle o = null;
        try { o = mgr.getAppWidgetOptions(id); } catch (Throwable t) { return 1; }
        if (o == null) return 1;
        int minW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 110);
        int maxW = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, minW);
        int minH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110);
        int maxH = o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, minH);
        // 横竖屏 options 给的是区间，取较大值更贴近当前实际占位
        int w = Math.max(minW, maxW), h = Math.max(minH, maxH);
        if (w < 130 || h < 80) return 0;
        if (w >= 210 && h >= 130) return 2;
        return 1;
    }

    /** 点击整卡打开宿主；FLAG_IMMUTABLE 为 Android 12+ 要求。任何失败都不影响卡片渲染。
     *  点击锚点保持 widget_root（28dp 圆角整卡），AOSP13 RemoteViews.getLaunchOptions()
     *  会把这张卡的屏幕 bounds 写进 Intent.getSourceBounds()，供 Launcher 的
     *  FloatingIconView / RemoteAnimationAdapter 作展开起点。
     *  CLEAR_TASK 让这次点击重建 task 与窗口，而不是把后台既有 singleTask 热启动拉前台
     *  （热启动不建立新的 RemoteTransition，会退化成系统默认的中心动画）。
     *  代价是 WebView 重载，若真机上出现重载感，回退这一行即可。 */
    private static void attachOpenIntent(Context ctx, RemoteViews v, int rootId) {
        try {
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (open == null) return;
            open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            PendingIntent pi = PendingIntent.getActivity(ctx, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(rootId, pi);
        } catch (Throwable t) { /* 个别 ROM 的 PackageManager / PendingIntent 可能抛异常 */ }
    }

    /** 主路径：读共享盘面，按档位写 RemoteViews 并提交。异常由 paintSafely 捕获。 */
    private void paint(Context ctx, AppWidgetManager mgr, int id) {
        SharedPreferences p = ctx.getSharedPreferences(DailyWidgetPlugin.PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.daily_widget);
        String date = p.getString("date", "—");
        int init = p.getInt("init", 0), target = p.getInt("target", 0), par = p.getInt("par", 0);
        int size = p.getInt("size", 4), seed = p.getInt("seed", 0), gates = p.getInt("gates", 0);
        int steps = p.getInt("steps", 0), value = p.getInt("value", 0), streak = p.getInt("streak", 0);
        boolean won = p.getBoolean("won", false);

        v.setTextViewText(R.id.widget_date, date);
        v.setTextViewText(R.id.widget_init, par == 0 ? "?" : String.valueOf(init));
        v.setTextViewText(R.id.widget_target, par == 0 ? "?" : String.valueOf(target));
        v.setTextViewText(R.id.widget_par,
            par == 0 ? ctx.getString(R.string.widget_empty) : "最短 " + par + " 步");

        int t = tier(mgr, id);
        // 字号全部用 sp：厂商主题字体缩放一并穿透
        float mainSp = t == 0 ? 18f : (t == 2 ? 30f : 24f);
        v.setTextViewTextSize(R.id.widget_init, TypedValue.COMPLEX_UNIT_SP, mainSp);
        v.setTextViewTextSize(R.id.widget_target, TypedValue.COMPLEX_UNIT_SP, mainSp);
        v.setViewVisibility(R.id.widget_extra, t >= 1 ? View.VISIBLE : View.GONE);

        if (t >= 1) {
            v.setTextViewText(R.id.widget_meta,
                size + "×" + size + " 盘面 · " + gates + " 道运算门 · 种子 " + seed);
            String prog;
            if (par == 0) prog = "今日尚未生成盘面";
            else if (won) prog = "今日已解 · 连胜 " + streak + " 天";
            else if (steps > 0) prog = "进行中 · 第 " + steps + " 步 · 当前值 " + value;
            else prog = "今天第一盘 · 连胜 " + streak + " 天";
            v.setTextViewText(R.id.widget_progress, prog);
        }

        attachOpenIntent(ctx, v, R.id.widget_root);
        mgr.updateAppWidget(id, v);
    }

    /**
     * 保命路径：零自定义资源引用，只显示一行字面量文本并挂上点击。
     * 仅用于本进程构建/提交 RemoteViews 抛异常的情形；宿主进程 XML inflate
     * 失败抓不到，那类问题必须由静态白名单门禁在编译期杜绝。
     */
    private void paintFallback(Context ctx, AppWidgetManager mgr, int id) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_minimal);
        attachOpenIntent(ctx, v, R.id.widget_minimal_root);
        mgr.updateAppWidget(id, v);
    }
}
