/*
 * @license SPDX-License-Identifier: Apache-2.0
 * 桌面组件渲染：RemoteViews 不能跑 WebView / JS / CSS，所以只画四个数字。
 * 点击整块卡片 → 打开宿主 MainActivity（Capacitor 的 WebView 承载完整盘面）。
 */
package com.dailymaze.capacitor;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class DailyWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) paint(ctx, mgr, id);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        if (DailyWidgetPlugin.ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, DailyWidgetProvider.class));
            onUpdate(ctx, mgr, ids);
        }
    }

    private void paint(Context ctx, AppWidgetManager mgr, int id) {
        SharedPreferences p = ctx.getSharedPreferences(DailyWidgetPlugin.PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.daily_widget);
        String date = p.getString("date", "—");
        int init = p.getInt("init", 0), target = p.getInt("target", 0), par = p.getInt("par", 0);

        v.setTextViewText(R.id.widget_date, date);
        v.setTextViewText(R.id.widget_init, par == 0 ? "?" : String.valueOf(init));
        v.setTextViewText(R.id.widget_target, par == 0 ? "?" : String.valueOf(target));
        v.setTextViewText(R.id.widget_par, par == 0 ? "打开应用生成今日一盘" : "最短 " + par + " 步");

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
