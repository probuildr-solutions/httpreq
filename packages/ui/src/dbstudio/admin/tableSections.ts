/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useStudioStore } from '../studioStore';
import { useAdmin, type AdminKind, type AdminTab } from './adminStore';

/** The kinds of tab that are one section of a table's screen. */
export const TABLE_SECTIONS: readonly AdminKind[] = [
    'table',
    'structure',
    'privileges',
    'indexes',
    'triggers',
    'operations',
    'sql',
];

/** Something the rows section should do as soon as it can: asked for by the Search or Insert tab. */
export type TableIntent = 'search' | 'insert';

/**
 * Brings forward the tab that already shows this table, whichever section it is on. Returns false
 * when there is none.
 */
export const showOpenTable = (
    target: Pick<AdminTab, 'profileId' | 'database' | 'schema' | 'name'>,
): boolean => {
    const open = Object.values(useAdmin.getState().tabs).find(
        (tab) =>
            TABLE_SECTIONS.includes(tab.kind) &&
            tab.profileId === target.profileId &&
            (tab.database ?? '') === (target.database ?? '') &&
            (tab.schema ?? '') === (target.schema ?? '') &&
            tab.name === target.name,
    );
    if (open) useStudioStore.setState({ activeId: open.id });
    return !!open;
};
