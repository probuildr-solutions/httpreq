/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect, useState } from 'react';
import { detectProvider, readQuery, type ServerContext } from '@httpreq/db-admin';
import type { DbCell } from '@httpreq/shared';
import { formatCell } from '../../db/cells';
import { useProfiles } from '../../db/profiles';
import { useLive } from '../../db/queryStore';
import { useDbManager } from '../../db/useDbManager';

export type RowsState =
    | { state: 'idle' }
    | { state: 'loading' }
    | { state: 'error'; message: string }
    /** The account may not read this; the screen says so instead of showing a fault. */
    | { state: 'denied'; message: string }
    | { state: 'ready'; columns: string[]; rows: DbCell[][]; complete: boolean };

const DENIED =
    /denied|permission|privilege|not allowed|must be (?:owner|superuser)|\b42501\b|\b1142\b|\b1044\b|\b1227\b|\b1370\b/i;

export const isDenied = (message: string): boolean => DENIED.test(message);

/**
 * Runs a read-only statement from code and keeps the rows. A permission failure becomes its own
 * state, because on a managed service it is the expected answer and not a fault. Changing `reload`
 * runs the statement again.
 */
export function useServerRows(
    profileId: string,
    sql: string | null,
    reload = 0,
    maxRows = 5000,
): RowsState {
    const { ops } = useDbManager();
    const [state, setState] = useState<RowsState>({ state: 'idle' });
    useEffect(() => {
        if (!ops || !sql) {
            setState({ state: 'idle' });
            return;
        }
        let cancelled = false;
        setState({ state: 'loading' });
        ops.fetchRows(profileId, sql, { maxRows })
            .then((result) => {
                if (cancelled) return;
                setState({
                    state: 'ready',
                    columns: result.columns.map((c) => c.name),
                    rows: result.rows,
                    complete: result.complete,
                });
            })
            .catch((error: unknown) => {
                if (cancelled) return;
                const message = error instanceof Error ? error.message : String(error);
                setState({ state: isDenied(message) ? 'denied' : 'error', message });
            });
        return () => {
            cancelled = true;
        };
    }, [ops, profileId, sql, reload, maxRows]);
    return state;
}

/** A value of a named column, read without caring about the case the server used. */
export const cellOf = (columns: string[], row: DbCell[], name: string): DbCell => {
    const index = columns.findIndex((c) => c.toLowerCase() === name.toLowerCase());
    return index < 0 ? null : (row[index] ?? null);
};

export const textOf = (columns: string[], row: DbCell[], name: string): string => {
    const value = cellOf(columns, row, name);
    return value === null ? '' : formatCell(value);
};

/** The engine, version, hosting and known permissions of a connection, for deciding what to offer. */
export function useServerContext(profileId: string): ServerContext | null {
    const status = useLive((state) => state.status[profileId]);
    const profile = useProfiles((state) => state.profiles.find((p) => p.id === profileId));
    const engine = profile?.settings.engine;
    const probeSql =
        (engine === 'mysql' || engine === 'postgresql') && status?.state === 'connected'
            ? readQuery(engine, 'probe')
            : null;
    const probe = useServerRows(profileId, probeSql, 0, 1);
    if (!profile || (engine !== 'mysql' && engine !== 'postgresql') || !status?.server) return null;
    const ready = probe.state === 'ready' ? probe : null;
    const row = ready?.rows[0];
    const text = (name: string) => (ready && row ? textOf(ready.columns, row, name) : undefined);
    const flag = (name: string) =>
        row ? ['1', 'true'].includes(text(name)?.toLowerCase() ?? '') : false;
    return {
        engine,
        product: status.server.product,
        version: status.server.version,
        provider: detectProvider({
            host: profile.settings.host,
            directory: text('directory'),
            versionText: text('version_text'),
            rdsMarker: flag('rds'),
            cloudSqlMarker: flag('cloudsql'),
            azureMarker: flag('azure'),
        }),
        permissions: status.permissions,
    };
}
