/** @license SPDX-License-Identifier: Apache-2.0 */
import { registerPlugin } from '@capacitor/core';
import type { DailyWidgetPlugin } from './definitions.js';

export const DailyWidget = registerPlugin<DailyWidgetPlugin>('DailyWidget', {
  web: () => import('./web.js').then(m => new m.DailyWidgetWeb()),
});
export * from './definitions.js';
