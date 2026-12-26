package com.dailymaze.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.google.android.material.color.DynamicColors;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // 让系统动态色覆盖层落到宿主 Activity 主题上：类原生 ROM / 单应用主题
        // 覆盖（如 ColorBlendr 的"强制执行每个应用主题"）注入的 overlay 由此生效。
        // 插件内部仍用 DynamicColors.wrapContextIfAvailable 解析 31 个角色。
        try {
            DynamicColors.applyToActivityIfAvailable(this);
        } catch (Exception ignored) {
            // 少数 OEM 主题不是 Material Components 父类，忽略即可，不影响 WebView。
        }
        super.onCreate(savedInstanceState);
    }
}
