/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { isAdminTabId, useAdmin } from '../admin/adminStore';
import { useStudioStore } from '../studioStore';
import { isQueryTabId, useQueries } from './queryStore';

/**
 * The query whose results Database Studio shows in its panel outside the tabs: the active query
 * tab, or the SQL box of the active database or table screen. `null` when the active tab has no
 * results to show, which hides the panel.
 */
export function useResultsQueryId(enabled: boolean): string | null {
	const activeId = useStudioStore((state) => state.activeId);
	const embedded = useAdmin((state) => {
		const tab = activeId && isAdminTabId(activeId) ? state.tabs[activeId] : undefined;
		const showsSql =
			tab?.kind === 'sql' || (tab?.kind === 'database' && tab.state.section === 'sql');
		return showsSql ? (tab?.state.sqlId as string | undefined) : undefined;
	});
	const exists = useQueries((state) => !!embedded && !!state.tabs[embedded]);
	if (!enabled || !activeId) return null;
	if (isQueryTabId(activeId)) return activeId;
	return embedded && exists ? embedded : null;
}
