/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { Select } from '../../kit';
import type { ConnectionProfile } from './profiles';

export interface QueryContextProps {
    profiles: ConnectionProfile[];
    connectionId: string | null;
    database: string | null;
    schema: string | null;
    databases: string[];
    schemas: string[];
    /** Whether the engine has schemas inside databases. */
    withSchemas: boolean;
    onConnection: (id: string | null) => void;
    onDatabase: (name: string | null) => void;
    onSchema: (name: string | null) => void;
}

/**
 * Where a query tab's statements run: its connection, database and schema, in the compact picker
 * size of the workspace switcher. Long names truncate inside fixed widths.
 */
export function QueryContext({
    profiles,
    connectionId,
    database,
    schema,
    databases,
    schemas,
    withSchemas,
    onConnection,
    onDatabase,
    onSchema,
}: QueryContextProps) {
    return (
        <>
            <Select
                size="toolbar"
                aria-label="Connection"
                placeholder="Choose a connection"
                value={connectionId}
                data={profiles.map((p) => ({ value: p.id, label: p.name }))}
                onChange={onConnection}
                className="w-40 min-w-24 shrink"
                menuWidth={220}
            />
            {databases.length > 0 && (
                <Select
                    size="toolbar"
                    aria-label="Database"
                    placeholder="Database"
                    clearable
                    value={database}
                    data={databases.map((name) => ({ value: name, label: name }))}
                    onChange={onDatabase}
                    className="w-32 min-w-20 shrink"
                    menuWidth={200}
                />
            )}
            {withSchemas && schemas.length > 0 && (
                <Select
                    size="toolbar"
                    aria-label="Schema"
                    placeholder="Schema"
                    clearable
                    value={schema}
                    data={schemas.map((name) => ({ value: name, label: name }))}
                    onChange={onSchema}
                    className="w-28 min-w-20 shrink"
                    menuWidth={180}
                />
            )}
        </>
    );
}
