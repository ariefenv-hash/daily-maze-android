/**
 * @license SPDX-License-Identifier: Apache-2.0
 * 第 3 步 · 桌面组件桥接（与 hybrid-app-plugin 现有 4 个插件同构）
 */
import type { Plugin } from '@capacitor/core';

/** 由 Web 侧 `DailyMazeBridge.getPuzzle()` 原样传入，不新增字段。 */
export interface DailyWidgetPuzzle {
  date: string;
  seed: number;
  size: number;
  init: number;
  target: number;
  par: number;
  gates: Array<{ from: [number, number]; to: [number, number]; op: string }>;
}

/** 由 Web 侧 `DailyMazeBridge.getProgress()` 原样传入，供扩展档显示概况。 */
export interface DailyWidgetProgress {
  steps: number;
  value: number;
  pos: { x: number; y: number };
  won: boolean;
  streak: number;
}

export interface DailyWidgetResult { scheduled: boolean; }

export interface DailyWidgetPlugin extends Plugin {
  /** 把当日盘面写入原生 SharedPreferences 并触发 AppWidget 更新。 */
  updatePuzzle(p: DailyWidgetPuzzle): Promise<DailyWidgetResult>;
  /** 状态变化时同步进度概况（连胜 / 步数 / 当前值 / 是否通关）。 */
  updateProgress(p: DailyWidgetProgress): Promise<DailyWidgetResult>;
  /** 宿主不支持（Web / 桌面浏览器）时返回 false，调用方静默跳过。 */
  isAvailable(): Promise<{ available: boolean }>;
}
