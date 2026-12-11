/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useMemo, useState } from 'react';
import { dialectOf, privilegesOnSql, showGrantsSql, PRIVILEGES } from '@httpreq/db-admin';
import type { DbCell } from '@httpreq/shared';
import { IconKey, IconPlus } from '../../icons';
import { Button } from '../../kit';
import { useProfiles } from '../db/profiles';
import { useDbManager } from '../db/useDbManager';
import { useAdmin } from './adminStore';
import { DbBox } from './server/DbBox';
import { RowsTable } from './server/RowsTable';
import { CreateUserDialog, GrantDialog } from './server/UserDialogs';
import { textOf, useServerRows, type RowsState } from './server/useServerRows';

type Account = { name: string; host?: string };

/** `'root'@'%'` as MySQL writes a grantee; anything else is a role's name. */
const accountOf = (grantee: string): Account => {
    const match = /^'(.*)'@'(.*)'$/.exec(grantee);
    return match ? { name: match[1]!, host: match[2]! } : { name: grantee };
};

/**
 * Who has access to a database, schema or table, at which level and with which privileges, with
 * granting, revoking, exporting an account's grants and adding an account.
 */
export function PrivilegesView({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const profile = useProfiles((state) => state.profiles.find((p) => p.id === tab?.profileId));
    const manager = useDbManager();
    const engine = profile?.settings.engine === 'postgresql' ? 'postgresql' : 'mysql';
    const mysql = engine === 'mysql';
    const dialect = dialectOf(engine);
    const profileId = tab?.profileId ?? '';
    const database = tab?.database;
    const schema = tab?.schema;
    const table = tab?.name;
    const [version, setVersion] = useState(0);
    const reload = () => setVersion((value) => value + 1);
    const [dialog, setDialog] = useState<
        { kind: 'create' } | { kind: 'grant' | 'revoke'; user: Account } | null
    >(null);
    const result = useServerRows(
        profileId,
        privilegesOnSql(dialect, { database, schema, table }),
        version,
    );

    const data = useMemo<RowsState>(() => {
        if (result.state !== 'ready') return result;
        return {
            state: 'ready',
            complete: result.complete,
            columns: ['User name', ...(mysql ? ['Host name'] : []), 'Type', 'Privileges', 'Grant'],
            rows: result.rows.map((row) => {
                const account = accountOf(textOf(result.columns, row, 'grantee'));
                const type = textOf(result.columns, row, 'type');
                const held = textOf(result.columns, row, 'privileges');
                const every: readonly string[] =
                    PRIVILEGES[engine][type as 'database' | 'table'] ?? [];
                const list = held.split(', ');
                return [
                    account.name,
                    ...(mysql ? [account.host ?? ''] : []),
                    type,
                    every.length && every.every((p) => list.includes(p)) ? 'ALL PRIVILEGES' : held,
                    ['yes', 'true', '1', 't'].includes(
                        textOf(result.columns, row, 'grantable').toLowerCase(),
                    )
                        ? 'Yes'
                        : 'No',
                ];
            }),
        };
    }, [result, mysql, engine]);

    if (!tab) return null;
    const object = [schema ?? database, table].filter(Boolean).join('.');
    const userOf = (row: DbCell[]): Account => ({
        name: String(row[0]),
        ...(mysql ? { host: String(row[1]) } : {}),
    });

    /** The statements that give these accounts what they have, listed in a query tab. */
    const exportGrants = (rows: DbCell[][]) => {
        const accounts = new Map(rows.map((row) => [JSON.stringify(userOf(row)), userOf(row)]));
        const text = [...accounts.values()]
            .map((user) => `${showGrantsSql(dialect, user)};`)
            .join('\n');
        const queryId = manager.newQuery(profileId, text, `Grants · ${object}`);
        void manager.run(queryId, { text, mode: 'all' });
    };

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="privileges">
            <RowsTable
                data={data}
                label="accounts"
                onReload={reload}
                emptyText="No account with access is visible to you."
                deniedHint="Reading who has access needs permission on the server's account tables."
                top={
                    <h3 className="hr-db-legend mb-0 pt-3">
                        <IconKey size={14} />
                        Users having access to &quot;{object}&quot;
                    </h3>
                }
                bottom={
                    <DbBox title="New">
                        <Button
                            size="xs"
                            variant="light"
                            leftSection={<IconPlus size={14} />}
                            onClick={() => setDialog({ kind: 'create' })}
                        >
                            {mysql ? 'Add user account' : 'Add role'}
                        </Button>
                    </DbBox>
                }
                bulk={{ label: 'Export', onRun: exportGrants }}
                actions={(row) => {
                    const user = userOf(row);
                    // PUBLIC is every role, not an account that can be edited here.
                    const editable = mysql || user.name !== 'PUBLIC';
                    return (
                        <span className="inline-flex gap-1">
                            <Button
                                size="xs"
                                variant="subtle"
                                disabled={!editable}
                                onClick={() => setDialog({ kind: 'grant', user })}
                            >
                                Grant
                            </Button>
                            <Button
                                size="xs"
                                variant="subtle"
                                disabled={!editable}
                                onClick={() => setDialog({ kind: 'revoke', user })}
                            >
                                Revoke
                            </Button>
                            <Button
                                size="xs"
                                variant="subtle"
                                disabled={!editable}
                                onClick={() => exportGrants([row])}
                            >
                                Export
                            </Button>
                        </span>
                    );
                }}
            />
            {dialog?.kind === 'create' && (
                <CreateUserDialog
                    profileId={profileId}
                    engine={engine}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        reload();
                    }}
                />
            )}
            {(dialog?.kind === 'grant' || dialog?.kind === 'revoke') && (
                <GrantDialog
                    profileId={profileId}
                    engine={engine}
                    user={dialog.user}
                    revoke={dialog.kind === 'revoke'}
                    target={{
                        level: table ? 'table' : schema ? 'schema' : 'database',
                        database,
                        schema,
                        table,
                    }}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        reload();
                    }}
                />
            )}
        </div>
    );
}
