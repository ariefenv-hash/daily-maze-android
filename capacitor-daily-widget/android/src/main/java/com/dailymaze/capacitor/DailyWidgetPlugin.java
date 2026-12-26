/*
 * @license SPDX-License-Identifier: Apache-2.0
 * 第 5 个插件：只负责「把 Web 侧每日盘面桥到原生」，不负责渲染。
 * 渲染归 AppWidgetProvider + RemoteViews（见 DailyWidgetProvider）。
 *
 * 【健壮性口径】每个 @PluginMethod 都以单一出口 call.resolve() 收口：
 * 原生侧任何异常都转成 scheduled:false / available:false 返回，绝不把
 * Capacitor 的 Promise 挂在永久 pending 上，也不让异常冒到 WebView 桥接层。
 */
package com.dailymaze.capacitor;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "DailyWidget")
public class DailyWidgetPlugin extends Plugin {

    static final String PREFS = "daily-maze.widget.v1";
    static final String ACTION_REFRESH = "com.dailymaze.capacitor.REFRESH";

    /** 单一出口：resolve 只调一次，异常不逃逸。 */
    private static void finish(PluginCall call, boolean ok) {
        try {
            JSObject r = new JSObject();
            r.put("scheduled", ok);
            call.resolve(r);
        } catch (Throwable t) { /* 桥接已断，无可挽回，但不能抛回接收器 */ }
    }

    /**
     * 写盘后刷新卡片。主路径是**同步直调** DailyWidgetProvider.refreshNow()，
     * 不经 sendBroadcast —— 部分国产 ROM 会延迟、合并或拦截应用自发广播，
     * 导致首帧迟迟不刷。广播只作为兼容兜底保留，两者失败都不影响写盘结果。
     */
    private static void refreshWidget(Context ctx) {
        try { DailyWidgetProvider.refreshNow(ctx); }
        catch (Throwable t) { /* 不让异常回传给桥接层 */ }
        try {
            Intent i = new Intent(ACTION_REFRESH);
            i.setComponent(new ComponentName(ctx, DailyWidgetProvider.class));
            ctx.sendBroadcast(i);
        } catch (Throwable t) { /* 个别 ROM 限制隐式/显式广播 */ }
    }

    @PluginMethod
    public void updatePuzzle(PluginCall call) {
        boolean ok = false;
        try {
            Context ctx = getContext();
            SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
            e.putString("date", call.getString("date", ""));
            e.putInt("seed", call.getInt("seed", 0));
            e.putInt("size", call.getInt("size", 4));
            e.putInt("init", call.getInt("init", 0));
            e.putInt("target", call.getInt("target", 0));
            e.putInt("par", call.getInt("par", 0));
            e.putInt("gates", call.getArray("gates", new JSArray()).length());
            e.apply();
            ok = true;
            refreshWidget(ctx);
        } catch (Throwable t) { ok = false; }
        finish(call, ok);
    }

    /** Web 侧状态变化（走步 / 撤销 / 重开 / 通关）时同步进度概况。 */
    @PluginMethod
    public void updateProgress(PluginCall call) {
        boolean ok = false;
        try {
            Context ctx = getContext();
            SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
            e.putInt("steps", call.getInt("steps", 0));
            e.putInt("value", call.getInt("value", 0));
            e.putInt("streak", call.getInt("streak", 0));
            e.putBoolean("won", Boolean.TRUE.equals(call.getBoolean("won", false)));
            e.apply();
            ok = true;
            refreshWidget(ctx);
        } catch (Throwable t) { ok = false; }
        finish(call, ok);
    }

    /** 保留 API 完整性；Web 侧已不再把它当闸门，这里也永不抛异常。 */
    @PluginMethod
    public void isAvailable(PluginCall call) {
        boolean available = false;
        try {
            AppWidgetManager m = AppWidgetManager.getInstance(getContext());
            int[] ids = m.getAppWidgetIds(new ComponentName(getContext(), DailyWidgetProvider.class));
            available = ids != null && ids.length > 0;
        } catch (Throwable t) { available = false; }
        try {
            JSObject r = new JSObject();
            r.put("available", available);
            call.resolve(r);
        } catch (Throwable t) { /* 同上 */ }
    }
}
