/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { dialectOf, dropTableSql, dropViewSql } from '@httpreq/db-admin';
import type { DbCell, DbTableInfo } from '@httpreq/shared';
import { formatBytes } from '../../../attachments';
import {
    IconAlertTriangle,
    IconDatabase,
    IconDownload,
    IconFileCode,
    IconKey,
    IconServer,
    IconSettings,
    IconSitemap,
    IconBolt,
    IconTable,
    type Icon,
} from '../../../icons';
import { Alert, Button, NumberInput, Text, TextInput } from '../../../kit';
import { useExplorerActions } from '../../db/explorerActions';
import type { ExplorerRow } from '../../db/explorerRows';
import { useProfiles } from '../../db/profiles';
import { useDbManager } from '../../db/useDbManager';
import { closeAdminTabNow, openAdminTab, patchAdmin, useAdmin } from '../adminStore';
import { useStudioStore } from '../../studioStore';
import { PrivilegesView } from '../PrivilegesView';
import { DatabaseOperations } from './DatabaseOperations';
import { openAdminDialog } from '../dialogStore';
import { EmbeddedSql } from '../EmbeddedSql';
import { DbBox } from './DbBox';
import { newTableDesign } from './newTableDesign';
import { RowsTable } from './RowsTable';
import type { RowsState } from './useServerRows';

const DEFAULT_COLUMNS = 4;
const MAX_NEW_COLUMNS = 100;

/** Asks for the two things needed to start a table, then opens the designer to finish it. */
function CreateTable({ onCreate }: { onCreate: (name: string, columns: number) => void }) {
    const [name, setName] = useState('');
    const [columns, setColumns] = useState<number | ''>(DEFAULT_COLUMNS);
    const ready = !!name.trim() && columns !== '' && columns >= 1;
    return (
        <DbBox title="Create new table" icon={<IconTable size={14} />}>
            <form
                className="flex flex-wrap items-end gap-4"
                onSubmit={(event) => {
                    event.preventDefault();
                    if (!ready) return;
                    onCreate(name.trim(), columns);
                    setName('');
                }}
            >
                <TextInput
                    size="xs"
                    label="Table name"
                    value={name}
                    onChange={(event) => setName(event.currentTarget.value)}
                    className="w-52"
                />
                <NumberInput
                    size="xs"
                    label="Number of columns"
                    min={1}
                    max={MAX_NEW_COLUMNS}
                    value={columns}
                    onChange={(value) => setColumns(value === '' ? '' : Math.round(Number(value)))}
                    className="w-44"
                />
                <Button type="submit" size="xs" disabled={!ready}>
                    Create
                </Button>
            </form>
        </DbBox>
    );
}

type DatabaseSection = 'structure' | 'sql' | 'operations' | 'privileges';

const COLUMNS = ['Table', 'Type', 'Rows', 'Size', 'Comment'];

/**
 * What a database (a schema, for PostgreSQL) holds: its tables and views with what can be done to
 * each, and a form that starts a new table. The tabs across the top lead to the other tools for
 * the same database.
 */
export function DatabaseView({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const profile = useProfiles((state) => state.profiles.find((p) => p.id === tab?.profileId));
    const manager = useDbManager();
    const actions = useExplorerActions();
    const { listMeta } = manager;
    const profileId = tab?.profileId ?? '';
    const database = tab?.database;
    const schema = tab?.schema;
    const engine = profile?.settings.engine === 'postgresql' ? 'postgresql' : 'mysql';
    const [version, setVersion] = useState(0);
    const reload = useCallback(() => setVersion((value) => value + 1), []);
    const [tables, setTables] = useState<DbTableInfo[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let live = true;
        setError(null);
        (
            listMeta(profileId, 'tables', {
                ...(database ? { database } : {}),
                ...(schema ? { schema } : {}),
            }) as Promise<DbTableInfo[]>
        ).then(
            (items) => live && setTables(items),
            (failure: unknown) =>
                live && setError(failure instanceof Error ? failure.message : String(failure)),
        );
        return () => {
            live = false;
        };
    }, [listMeta, profileId, database, schema, version]);

    const data = useMemo<RowsState>(
        () => ({
            state: 'ready',
            columns: COLUMNS,
            rows: (tables ?? []).map((table) => [
                table.name,
                table.kind,
                table.rows ?? '—',
                table.bytes === undefined ? '—' : formatBytes(table.bytes),
                table.comment ?? '',
            ]),
            complete: true,
        }),
        [tables],
    );

    if (!tab) return null;

    const here: ExplorerRow = {
        key: id,
        kind: schema ? 'schema' : 'database',
        depth: 0,
        label: schema ?? database ?? '',
        expandable: false,
        expanded: false,
        profileId,
        engine,
        database,
        schema,
    };
    const tableRow = (name: string, kind: 'table' | 'view' = 'table'): ExplorerRow => ({
        ...here,
        kind,
        label: name,
        table: name,
    });
    const can = actions.capabilities(here);
    const section = (tab.state.section as DatabaseSection | undefined) ?? 'structure';
    const showSection = (next: DatabaseSection) =>
        patchAdmin(id, (t) => ({ state: { ...t.state, section: next } }));

    const createTable = (name: string, columns: number) => {
        const created = openAdminTab(
            {
                kind: 'design',
                title: `${name} (new)`,
                profileId,
                database,
                schema,
                state: {
                    designer: {
                        design: newTableDesign(engine, { database, schema }, name, columns),
                        original: null,
                        section: 'columns',
                    },
                },
            },
            { fresh: true },
        );
        patchAdmin(created, { dirty: true });
    };

    const drop = (rows: DbCell[][]) => {
        const dialect = dialectOf(engine);
        openAdminDialog({
            kind: 'statements',
            title: rows.length === 1 ? `Drop ${rows[0]![0]}?` : `Drop ${rows.length} objects?`,
            statements: rows.map((row) => {
                const object = {
                    database: engine === 'mysql' ? database : undefined,
                    schema: engine === 'postgresql' ? schema : undefined,
                    name: String(row[0]),
                };
                return String(row[1]).includes('view')
                    ? dropViewSql(dialect, {
                          ...object,
                          materialized: row[1] === 'materialized view',
                      })
                    : dropTableSql(dialect, object);
            }),
            profileId,
            description: 'The tables and all their rows are deleted. This cannot be undone.',
            confirmLabel: 'Drop',
            danger: true,
            onDone: () => {
                reload();
                manager.refresh(profileId);
            },
        });
    };

    const sections: { label: string; icon: Icon; show: boolean; run: () => void }[] = [
        {
            label: 'SQL',
            icon: IconFileCode,
            show: true,
            run: () => showSection('sql'),
        },
        {
            label: 'Import',
            icon: IconDownload,
            show: can.supportsImport,
            run: () => actions.importData(here),
        },
        {
            label: 'Operations',
            icon: IconSettings,
            show: true,
            run: () => showSection('operations'),
        },
        {
            label: 'Privileges',
            icon: IconKey,
            show: true,
            run: () => showSection('privileges'),
        },
        {
            label: 'Triggers',
            icon: IconBolt,
            show: can.supportsTriggers,
            run: () => actions.triggers(here),
        },
        {
            label: 'Designer',
            icon: IconSitemap,
            show: can.supportsERDiagram,
            run: () => actions.relationships(here),
        },
    ];

    const crumb = (icon: ReactNode, text: string) => (
        <>
            {icon}
            <Text size="sm" className="font-medium">
                {text}
            </Text>
        </>
    );

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="database-view">
            <div className="box-border flex h-8 flex-none items-center gap-2 border-b border-line bg-chrome px-2">
                <button
                    type="button"
                    className="inline-flex items-center gap-2 border-0 bg-transparent p-0 text-inherit hover:underline"
                    onClick={() => actions.openServer(here)}
                >
                    {crumb(<IconServer size={14} />, `Server: ${profile?.name ?? 'Server'}`)}
                </button>
                <span aria-hidden>»</span>
                {crumb(<IconDatabase size={14} />, `Database: ${database}`)}
                {schema && (
                    <>
                        <span aria-hidden>»</span>
                        {crumb(<IconTable size={14} />, `Schema: ${schema}`)}
                    </>
                )}
            </div>
            <nav className="hr-db-nav flex flex-none overflow-x-auto" aria-label="Database">
                <button
                    type="button"
                    className="hr-tab"
                    data-active={section === 'structure' || undefined}
                    aria-current={section === 'structure' ? 'page' : undefined}
                    onClick={() => showSection('structure')}
                >
                    <IconTable size={14} />
                    Structure
                </button>
                {sections
                    .filter((item) => item.show)
                    .map((item) => (
                        <button
                            key={item.label}
                            type="button"
                            className="hr-tab"
                            data-active={item.label.toLowerCase() === section || undefined}
                            onClick={item.run}
                        >
                            <item.icon size={14} />
                            {item.label}
                        </button>
                    ))}
            </nav>

            {section === 'sql' ? (
                <EmbeddedSql id={id} />
            ) : section === 'privileges' ? (
                <PrivilegesView id={id} />
            ) : section === 'operations' ? (
                <DatabaseOperations
                    profileId={profileId}
                    engine={engine}
                    database={database}
                    schema={schema}
                    tables={(tables ?? [])
                        .filter((item) => !item.kind.includes('view'))
                        .map((item) => item.name)}
                    onDropped={() => {
                        // What this screen was about is gone.
                        closeAdminTabNow(id);
                        useStudioStore.setState((state) => {
                            const order = state.order.filter((item) => item !== id);
                            return { order, activeId: order.at(-1) ?? null };
                        });
                    }}
                />
            ) : error ? (
                <Alert color="red" className="m-3" title="Could not read the tables">
                    {error}
                </Alert>
            ) : tables === null ? (
                <Text size="sm" className="p-3 text-dimmed" role="status">
                    Loading…
                </Text>
            ) : tables.length === 0 ? (
                <div className="min-h-0 flex-1 overflow-auto p-3">
                    <div className="hr-db-note flex items-center gap-2 text-sm" role="status">
                        <IconAlertTriangle size={15} />
                        No tables found in database.
                    </div>
                    <div className="pt-3">
                        <CreateTable onCreate={createTable} />
                    </div>
                </div>
            ) : (
                <RowsTable
                    data={data}
                    label="tables"
                    onReload={reload}
                    bottom={<CreateTable onCreate={createTable} />}
                    bulk={{ label: 'Drop selected', onRun: drop }}
                    actions={(row) => {
                        const name = String(row[0]);
                        const isView = String(row[1]).includes('view');
                        return (
                            <span className="inline-flex gap-1">
                                <Button
                                    size="xs"
                                    variant="subtle"
                                    onClick={() =>
                                        actions.openData(tableRow(name, isView ? 'view' : 'table'))
                                    }
                                >
                                    Browse
                                </Button>
                                {!isView && (
                                    <Button
                                        size="xs"
                                        variant="subtle"
                                        onClick={() => actions.structure(tableRow(name))}
                                    >
                                        Structure
                                    </Button>
                                )}
                                {!isView && (
                                    <Button
                                        size="xs"
                                        variant="subtle"
                                        onClick={() => actions.tableOperations(tableRow(name))}
                                    >
                                        Operations
                                    </Button>
                                )}
                                <Button
                                    size="xs"
                                    variant="subtle"
                                    color="red"
                                    onClick={() => drop([row])}
                                >
                                    Drop
                                </Button>
                            </span>
                        );
                    }}
                />
            )}
        </div>
    );
}
