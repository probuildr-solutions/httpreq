/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { DbCell } from '@httpreq/shared';
import type { SelectOption } from '../../../kit';
import { textOf } from './useServerRows';

/**
 * The collations of a server as choices, grouped under their character set (`utf8mb4`, `latin1`…).
 * The list arrives ordered by character set, so each group is already contiguous. With `charset`
 * given only that set's collations are offered.
 */
export function collationOptions(
	columns: string[],
	rows: DbCell[][],
	charset?: string | null,
): SelectOption[] {
	return rows.flatMap((row) => {
		const value = textOf(columns, row, 'name');
		const set = textOf(columns, row, 'charset') || value.split('_')[0] || 'other';
		return !charset || set === charset ? [{ value, label: value, group: set }] : [];
	});
}
