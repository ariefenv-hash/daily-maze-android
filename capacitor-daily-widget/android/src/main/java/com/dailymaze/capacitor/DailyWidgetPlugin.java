/*
 * @license SPDX-License-Identifier: Apache-2.0
 * 第 5 个插件：只负责「把 Web 侧每日盘面桥到原生」，不负责渲染。
 * 渲染归 AppWidgetProvider + RemoteViews（见 DailyWidgetProvider）。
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

    @PluginMethod
    public void updatePuzzle(PluginCall call) {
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

        // 主动触发一次刷新，不依赖 updatePeriodMillis（系统可推迟）
        Intent i = new Intent(ctx, DailyWidgetProvider.class);
        i.setAction(ACTION_REFRESH);
        i.setComponent(new ComponentName(ctx, DailyWidgetProvider.class));
        ctx.sendBroadcast(i);

        JSObject r = new JSObject();
        r.put("scheduled", true);
        call.resolve(r);
    }

    /** Web 侧状态变化（走步 / 撤销 / 重开 / 通关）时同步进度概况。 */
    @PluginMethod
    public void updateProgress(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        e.putInt("steps", call.getInt("steps", 0));
        e.putInt("value", call.getInt("value", 0));
        e.putInt("streak", call.getInt("streak", 0));
        e.putBoolean("won", Boolean.TRUE.equals(call.getBoolean("won", false)));
        e.apply();

        Intent i = new Intent(ACTION_REFRESH);
        i.setComponent(new ComponentName(ctx, DailyWidgetProvider.class));
        ctx.sendBroadcast(i);

        JSObject r = new JSObject();
        r.put("scheduled", true);
        call.resolve(r);
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        JSObject r = new JSObject();
        AppWidgetManager m = AppWidgetManager.getInstance(getContext());
        int[] ids = m.getAppWidgetIds(new ComponentName(getContext(), DailyWidgetProvider.class));
        r.put("available", ids.length > 0);
        call.resolve(r);
    }
}
