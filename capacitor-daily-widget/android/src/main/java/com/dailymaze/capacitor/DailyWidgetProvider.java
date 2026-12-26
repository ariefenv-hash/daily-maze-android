/*
 * @license SPDX-License-Identifier: Apache-2.0
 * 桌面组件渲染：RemoteViews 不能跑 WebView / JS / CSS，所以只画原生 TextView。
 * 点击整块卡片 → 打开宿主 MainActivity（Capacitor 的 WebView 承载完整盘面）。
 *
 * 自由调整：onAppWidgetOptionsChanged 在用户拉伸时回调，按 options 的 dp 尺寸
 * 分紧凑 / 标准 / 扩展三档，动态改字号与附加概况区块的可见性，避免裁字。
 *
 * 立刻呈现口径：组件添加时卡片的完整骨架由 initialLayout（= daily_widget.xml 的
 * 空状态默认值）负责，系统只要渲染布局就有一张卡；真实数据由本类 paint() 从
 * SharedPreferences 写入。因此这里把所有可能收到广播的入口都收敛到 paintAll()，
 * 不依赖「必须先打开过 App」或「系统一定会发 APPWIDGET_UPDATE」。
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
        paintAll(ctx);
    }

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) paint(ctx, mgr, id);
    }

    /** Android 12+ 拉伸/缩小时回调；旧版本由 launcher 重新发 APPWIDGET_UPDATE 兜底。 */
    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle newOptions) {
        paint(ctx, mgr, id);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        String action = intent == null ? null : intent.getAction();
        if (DailyWidgetPlugin.ACTION_REFRESH.equals(action)
                || AppWidgetManager.ACTION_APPWIDGET_ENABLED.equals(action)
                || AppWidgetManager.ACTION_APPWIDGET_UPDATE.equals(action)) {
            // 显式兜底：部分 OEM 启动器只发 ENABLED 不发 UPDATE，或把广播推迟、
            // 合并上报。super 已分发到 onEnabled / onUpdate，这里重复重绘幂等无
            // 副作用，但能覆盖「添加后长时间停在假空卡」的情况。
            paintAll(ctx);
        }
    }

    /** 读当前已添加的组件 id 并逐个重绘；没有组件时静默返回，不构成接线闸门。 */
    private void paintAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, DailyWidgetProvider.class));
        if (ids.length == 0) return;
        for (int id : ids) paint(ctx, mgr, id);
    }

    /** 三档：紧凑只留日期 + 数字 + par；标准加概况；扩展再放大主数字。 */
    private static int tier(AppWidgetManager mgr, int id) {
        Bundle o = mgr.getAppWidgetOptions(id);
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

        // 点击整卡打开宿主；FLAG_IMMUTABLE 为 Android 12+ 要求
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open != null) {
            PendingIntent pi = PendingIntent.getActivity(ctx, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            v.setOnClickPendingIntent(R.id.widget_root, pi);
        }
        mgr.updateAppWidget(id, v);
    }
}
