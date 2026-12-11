/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { confirmAction } from '../../confirm';
import {
    IconBolt,
    IconDownload,
    IconFileCode,
    IconKey,
    IconPlus,
    IconSearch,
    IconSchema,
    IconSettings,
    IconTable,
    IconUpload,
    type Icon,
} from '../../icons';
import { useExplorerActions } from '../db/explorerActions';
import type { ExplorerRow } from '../db/explorerRows';
import { useProfiles } from '../db/profiles';
import { patchAdmin, useAdmin, type AdminKind } from './adminStore';
import { Crumbs } from './Crumbs';
import type { TableIntent } from './tableSections';

/**
 * The path to the selected table and the tabs for what can be done with it. Browse, Structure,
 * Operations and Triggers change what this tab shows; the rest open the tool for the job.
 */
export function TableNav({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const profile = useProfiles((state) => state.profiles.find((p) => p.id === tab?.profileId));
    const actions = useExplorerActions();
    const engine = profile?.settings.engine;
    if (!tab?.name || (engine !== 'mysql' && engine !== 'postgresql')) return null;

    const { name, database, schema, profileId } = tab;
    const isView = tab.state.isView === true;
    const row: ExplorerRow = {
        key: id,
        kind: isView ? 'view' : 'table',
        depth: 0,
        label: name,
        expandable: false,
        expanded: false,
        profileId,
        engine,
        database,
        schema,
        table: name,
    };
    const can = actions.capabilities(row);

    /** Changes what this tab shows. Edits that were not written are only dropped if agreed. */
    const show = async (kind: AdminKind, intent?: TableIntent) => {
        const current = useAdmin.getState().tabs[id];
        if (!current) return;
        const leaving = current.kind !== kind;
        if (leaving && current.dirty) {
            const answer = await confirmAction({
                title: 'Discard unsaved changes?',
                message: `The changes to ${name} have not been written to the database.`,
                confirmLabel: 'Discard',
                danger: true,
            });
            if (answer !== 'confirm') return;
        }
        patchAdmin(id, (t) => ({
            kind,
            title: name,
            state: { ...t.state, intent },
            ...(leaving ? { dirty: false } : {}),
        }));
    };

    const items: {
        label: string;
        icon: Icon;
        show?: boolean;
        active?: boolean;
        run: () => void;
    }[] = [
        {
            label: 'Browse',
            icon: IconTable,
            active: tab.kind === 'table',
            run: () => void show('table'),
        },
        {
            label: 'Structure',
            icon: IconSchema,
            show: !isView,
            active: tab.kind === 'structure' || tab.kind === 'indexes',
            run: () => void show('structure'),
        },
        {
            label: 'SQL',
            icon: IconFileCode,
            active: tab.kind === 'sql',
            run: () => void show('sql'),
        },
        { label: 'Search', icon: IconSearch, run: () => void show('table', 'search') },
        {
            label: 'Insert',
            icon: IconPlus,
            show: !isView,
            run: () => void show('table', 'insert'),
        },
        { label: 'Export', icon: IconUpload, run: () => actions.exportData(row) },
        {
            label: 'Import',
            icon: IconDownload,
            show: !isView && can.supportsImport,
            run: () => actions.importData(row),
        },
        {
            label: 'Privileges',
            icon: IconKey,
            active: tab.kind === 'privileges',
            run: () => void show('privileges'),
        },
        {
            label: 'Operations',
            icon: IconSettings,
            show: !isView,
            active: tab.kind === 'operations',
            run: () => void show('operations'),
        },
        {
            label: 'Triggers',
            icon: IconBolt,
            show: !isView && can.supportsTriggers,
            active: tab.kind === 'triggers',
            run: () => void show('triggers'),
        },
    ];

    return (
        <>
            <div className="box-border flex h-8 flex-none items-center border-b border-line bg-chrome px-2">
                <Crumbs id={id} />
            </div>
            <nav className="hr-db-nav flex flex-none overflow-x-auto" aria-label="Table">
                {items
                    .filter((item) => item.show !== false)
                    .map((item) => (
                        <button
                            key={item.label}
                            type="button"
                            className="hr-tab"
                            data-active={item.active || undefined}
                            aria-current={item.active ? 'page' : undefined}
                            onClick={item.run}
                        >
                            <item.icon size={14} />
                            {item.label}
                        </button>
                    ))}
            </nav>
        </>
    );
}
