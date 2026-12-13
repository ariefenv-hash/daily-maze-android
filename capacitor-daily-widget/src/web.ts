/** @license SPDX-License-Identifier: Apache-2.0 */
import { WebPlugin } from '@capacitor/core';
import type { DailyWidgetPlugin, DailyWidgetPuzzle, DailyWidgetProgress, DailyWidgetResult } from './definitions.js';

/** Web 端无桌面组件：静默成功，宿主页面不需要写平台分支。 */
export class DailyWidgetWeb extends WebPlugin implements DailyWidgetPlugin {
  async updatePuzzle(_p: DailyWidgetPuzzle): Promise<DailyWidgetResult> { return { scheduled: false }; }
  async updateProgress(_p: DailyWidgetProgress): Promise<DailyWidgetResult> { return { scheduled: false }; }
  async isAvailable(): Promise<{ available: boolean }> { return { available: false }; }
}
