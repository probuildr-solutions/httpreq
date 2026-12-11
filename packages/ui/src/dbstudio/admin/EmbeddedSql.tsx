/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect } from 'react';
import { createEmbeddedQuery } from '../db/embeddedQuery';
import { useProfiles } from '../db/profiles';
import { QueryTab } from '../db/QueryTab';
import { useQueries } from '../db/queryStore';
import { tableStatement } from '../db/sqlText';
import { patchAdmin, useAdmin } from './adminStore';

/** The SQL section of a database or table screen. Its text and results stay with the tab. */
export function EmbeddedSql({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const engine = useProfiles(
        (state) => state.profiles.find((p) => p.id === tab?.profileId)?.settings.engine,
    );
    const sqlId = tab?.state.sqlId as string | undefined;
    const exists = useQueries((state) => !!sqlId && !!state.tabs[sqlId]);
    const missing = !!tab && !exists;

    useEffect(() => {
        const current = useAdmin.getState().tabs[id];
        if (!missing || !current) return;
        const { profileId, database, schema, name } = current;
        const created = createEmbeddedQuery({
            profileId,
            database,
            schema,
            title: name ?? schema ?? database ?? 'SQL',
            text:
                name && (engine === 'mysql' || engine === 'postgresql')
                    ? tableStatement(engine, 'select*', { schema, table: name }, [])
                    : '',
        });
        patchAdmin(id, (t) => ({ state: { ...t.state, sqlId: created } }));
    }, [id, missing, engine]);

    if (!tab || !sqlId || !exists) return null;
    return (
        <QueryTab
            key={sqlId}
            id={sqlId}
            target={{ database: tab.database, schema: tab.schema, table: tab.name }}
        />
    );
}
