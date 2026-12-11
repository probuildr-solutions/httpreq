/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useState } from 'react';
import {
    alterDatabaseSql,
    dialectOf,
    dropDatabaseSql,
    dropSchemaSql,
    maintenanceOps,
    maintenanceSql,
    readQuery,
    renameSchemaSql,
    type MaintenanceInfo,
} from '@httpreq/db-admin';
import { Alert, Select, Text, TextInput } from '../../../kit';
import { useDbManager } from '../../db/useDbManager';
import { openAdminDialog } from '../dialogStore';
import { RunInQueryTab } from './DatabaseDialogs';
import { OperationBox, OperationLink } from './OperationBox';
import { textOf, useServerRows } from './useServerRows';

/**
 * What works on a database (MySQL) or schema (PostgreSQL) as a whole: its properties, maintenance
 * of all its tables and dropping it. Each action shows its statements before they run.
 */
export function DatabaseOperations({
    profileId,
    engine,
    database,
    schema,
    tables,
    onDropped,
}: {
    profileId: string;
    engine: 'mysql' | 'postgresql';
    database?: string;
    schema?: string;
    /** The tables maintenance runs on. */
    tables: string[];
    onDropped: () => void;
}) {
    const manager = useDbManager();
    const pg = engine === 'postgresql';
    const dialect = dialectOf(engine);
    const name = (pg ? schema : database) ?? '';
    const noun = pg ? 'schema' : 'database';
    const [collation, setCollation] = useState<string | null>(null);
    const [newName, setNewName] = useState(name);
    const [error, setError] = useState<string | null>(null);
    const [maintenance, setMaintenance] = useState<{
        info: MaintenanceInfo;
        statements: string[];
    } | null>(null);
    const collations = useServerRows(profileId, pg ? null : readQuery('mysql', 'collations'));

    const attempt = (build: () => void) => {
        try {
            setError(null);
            build();
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : String(failure));
        }
    };
    const review = (
        title: string,
        statements: string[],
        options: {
            description?: string;
            confirmLabel?: string;
            danger?: boolean;
            onDone?: () => void;
        },
    ) => openAdminDialog({ kind: 'statements', title, statements, profileId, ...options });

    return (
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-3" data-testid="database-operations">
            <div className="flex flex-col gap-3">
                {error && <Alert color="red">{error}</Alert>}

                {pg ? (
                    <OperationBox
                        title="Rename schema to"
                        disabled={!newName.trim() || newName.trim() === name}
                        onGo={() =>
                            attempt(() =>
                                review(
                                    `Rename ${name} to ${newName.trim()}?`,
                                    [renameSchemaSql(dialect, name, newName.trim())],
                                    {
                                        confirmLabel: 'Rename',
                                        onDone: () => {
                                            manager.refresh(profileId);
                                            onDropped();
                                        },
                                    },
                                ),
                            )
                        }
                    >
                        <TextInput
                            size="xs"
                            aria-label="New schema name"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            className="w-72"
                        />
                    </OperationBox>
                ) : (
                    <OperationBox
                        title="Collation"
                        disabled={!collation}
                        onGo={() =>
                            attempt(() =>
                                review(
                                    `Change the collation of ${name}`,
                                    alterDatabaseSql(dialect, name, {
                                        collation: collation ?? undefined,
                                    }),
                                    {
                                        description:
                                            'Tables already in the database keep their own collation.',
                                        confirmLabel: 'Apply',
                                    },
                                ),
                            )
                        }
                    >
                        <Select
                            size="xs"
                            aria-label="Collation"
                            placeholder="Choose a collation"
                            data={
                                collations.state === 'ready'
                                    ? collations.rows.map((row) => {
                                          const value = textOf(collations.columns, row, 'name');
                                          return { value, label: value };
                                      })
                                    : []
                            }
                            value={collation}
                            onChange={setCollation}
                            className="w-72"
                        />
                    </OperationBox>
                )}

                <OperationBox title="Table maintenance">
                    {tables.length === 0 ? (
                        <Text size="xs" className="text-dimmed">
                            There are no tables to maintain.
                        </Text>
                    ) : (
                        <div className="w-full">
                            {maintenanceOps(engine).map((m) => (
                                <OperationLink
                                    key={m.op}
                                    label={`${m.label} all tables`}
                                    description={m.description}
                                    onClick={() =>
                                        attempt(() =>
                                            setMaintenance({
                                                info: m,
                                                statements: maintenanceSql(
                                                    dialect,
                                                    m.op,
                                                    tables.map((table) => ({
                                                        ...(pg ? { schema } : { database }),
                                                        name: table,
                                                    })),
                                                ),
                                            }),
                                        )
                                    }
                                />
                            ))}
                        </div>
                    )}
                </OperationBox>

                <OperationBox title={`Remove ${noun}`}>
                    <div className="w-full">
                        <OperationLink
                            danger
                            label={`Drop the ${noun}`}
                            description={
                                pg
                                    ? 'The schema must be empty.'
                                    : 'DROP: removes the database and everything in it.'
                            }
                            onClick={() =>
                                review(
                                    `Drop ${noun} ${name}?`,
                                    [
                                        pg
                                            ? dropSchemaSql(dialect, name)
                                            : dropDatabaseSql(dialect, name),
                                    ],
                                    {
                                        description: pg
                                            ? 'The schema must be empty.'
                                            : 'The database and everything in it is deleted. This cannot be undone.',
                                        confirmLabel: `Drop ${noun}`,
                                        danger: true,
                                        onDone: () => {
                                            manager.refresh(profileId);
                                            onDropped();
                                        },
                                    },
                                )
                            }
                        />
                    </div>
                </OperationBox>
            </div>
            {maintenance && (
                <RunInQueryTab
                    title={`${maintenance.info.label} · ${name}`}
                    description={maintenance.info.description}
                    statements={maintenance.statements}
                    profileId={profileId}
                    heavy={maintenance.info.heavy}
                    onClose={() => setMaintenance(null)}
                />
            )}
        </div>
    );
}
