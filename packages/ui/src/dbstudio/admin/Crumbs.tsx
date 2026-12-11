/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { Fragment } from 'react';
import { IconDatabase, IconServer, IconTable, type Icon } from '../../icons';
import { Text } from '../../kit';
import { useExplorerActions } from '../db/explorerActions';
import type { ExplorerRow } from '../db/explorerRows';
import { useProfiles } from '../db/profiles';
import { useAdmin } from './adminStore';

/**
 * "Server » Database » Table" for the tab's object. The server and database lead to their screens;
 * on a screen below the table's own (`trail`), the table leads back to its structure.
 */
export function Crumbs({ id, trail }: { id: string; trail?: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const profile = useProfiles((state) => state.profiles.find((p) => p.id === tab?.profileId));
    const actions = useExplorerActions();
    if (!tab) return null;

    const { database, schema, name, profileId } = tab;
    const isView = tab.state.isView === true;
    const row: ExplorerRow = {
        key: id,
        kind: isView ? 'view' : 'table',
        depth: 0,
        label: name ?? '',
        expandable: false,
        expanded: false,
        profileId,
        engine: profile?.settings.engine ?? 'mysql',
        database,
        schema,
        table: name,
    };

    const parts: { label: string; icon?: Icon; onClick?: () => void }[] = [
        {
            label: `Server: ${profile?.name ?? 'Server'}`,
            icon: IconServer,
            onClick: () => actions.openServer(row),
        },
        {
            label: `Database: ${database}`,
            icon: IconDatabase,
            onClick: () =>
                actions.openDatabase({
                    ...row,
                    kind: schema ? 'schema' : 'database',
                    label: schema ?? database ?? '',
                }),
        },
    ];
    if (name)
        parts.push({
            label: `${isView ? 'View' : 'Table'}: ${name}`,
            icon: IconTable,
            onClick: trail ? () => actions.structure(row) : undefined,
        });
    if (trail) parts.push({ label: trail });

    return (
        <nav className="flex min-w-0 items-center gap-2 whitespace-nowrap" aria-label="Breadcrumb">
            {parts.map((part, index) => {
                const content = (
                    <>
                        {part.icon && <part.icon size={14} />}
                        <Text size="sm" className="font-medium">
                            {part.label}
                        </Text>
                    </>
                );
                return (
                    <Fragment key={part.label}>
                        {index > 0 && <span aria-hidden>»</span>}
                        {part.onClick ? (
                            <button
                                type="button"
                                className="inline-flex items-center gap-2 border-0 bg-transparent p-0 text-inherit hover:underline"
                                onClick={part.onClick}
                            >
                                {content}
                            </button>
                        ) : (
                            <span className="inline-flex items-center gap-2">{content}</span>
                        )}
                    </Fragment>
                );
            })}
        </nav>
    );
}
