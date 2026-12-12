/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { KeyValueItem } from '@httpreq/shared';

/** Rows that will be sent: switched on and named. */
export const countEnabled = (items: KeyValueItem[]) =>
	items.filter((item) => item.enabled && item.key.trim() !== '').length;

/** A small teal dot on a tab whose section has something configured. */
export const DOT = 'ml-1 inline-block size-1.5 rounded-full bg-teal-6 align-middle';
