/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useMemo, useState } from 'react';
import {
    MYSQL_ENGINES,
    alterTableOptionsSql,
    copyTableSql,
    dialectOf,
    dropTableSql,
    maintenanceOps,
    maintenanceSql,
    moveTableSql,
    readQuery,
    renameTableSql,
    truncateTableSql,
    type MaintenanceInfo,
    type ObjectName,
    type TableOptions,
} from '@httpreq/db-admin';
import { Alert, Checkbox, NumberInput, Radio, Select, Text, TextInput } from '../../../kit';
import { useProfiles } from '../../db/profiles';
import { useDbManager } from '../../db/useDbManager';
import { openAdminTab, patchAdmin, useAdmin } from '../adminStore';
import { openAdminDialog } from '../dialogStore';
import { RunInQueryTab } from './DatabaseDialogs';
import { OperationBox, OperationLink } from './OperationBox';
import { textOf, useServerRows } from './useServerRows';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

const ROW_FORMATS = ['DEFAULT', 'DYNAMIC', 'COMPACT', 'REDUNDANT', 'COMPRESSED'];

const formatBytes = (value: string): string => {
    const n = Number(value);
    if (!Number.isFinite(n) || value === '') return '—';
    if (n < 1024) return `${n} B`;
    const units = ['KiB', 'MiB', 'GiB', 'TiB'];
    let size = n / 1024;
    let unit = 0;
    while (size >= 1024 && unit < units.length - 1) {
        size /= 1024;
        unit++;
    }
    return `${size.toFixed(size < 10 ? 2 : 1)} ${units[unit]}`;
};

/**
 * Everything that works on a table as a whole, the way phpMyAdmin's Operations page does: its
 * properties (storage engine, collation, comment, next auto-increment value), rename and move,
 * copy, maintenance (analyze, optimize, check, repair; vacuum, reindex) and the destructive
 * actions. Each button builds a statement, shows it, and runs it only when confirmed.
 */
export function TableOperations({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const profile = useProfiles((s) => s.profiles.find((p) => p.id === tab?.profileId));
    const manager = useDbManager();
    const engine = profile?.settings.engine === 'postgresql' ? 'postgresql' : 'mysql';
    const pg = engine === 'postgresql';
    const dialect = dialectOf(engine);
    const profileId = tab?.profileId ?? '';
    const table: ObjectName = useMemo(
        () => ({
            database: pg ? undefined : tab?.database,
            schema: pg ? (tab?.schema ?? 'public') : undefined,
            name: tab?.name ?? '',
        }),
        [pg, tab?.database, tab?.schema, tab?.name],
    );
    const [version, setVersion] = useState(0);
    const status = useServerRows(
        profileId,
        readQuery(
            engine,
            'tableStatus',
            pg ? { schema: table.schema } : { database: table.database },
        ),
        version,
    );
    const info = useMemo(() => {
        if (status.state !== 'ready') return null;
        const row = status.rows.find((r) => textOf(status.columns, r, 'name') === table.name);
        return row ? (name: string) => textOf(status.columns, row, name) : null;
    }, [status, table.name]);

    const collations = useServerRows(profileId, pg ? null : readQuery('mysql', 'collations'));
    const collationData =
        collations.state === 'ready'
            ? collations.rows.map((r) => {
                  const value = textOf(collations.columns, r, 'name');
                  return { value, label: value };
              })
            : [];

    // The databases (schemas, for PostgreSQL) a table can be moved or copied to.
    const targets = useServerRows(
        profileId,
        pg
            ? "SELECT nspname AS name FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema' ORDER BY nspname"
            : readQuery('mysql', 'databases'),
    );
    const places =
        targets.state === 'ready'
            ? targets.rows
                  .map((r) => textOf(targets.columns, r, 'name'))
                  .filter((n) => !/^(information_schema|performance_schema|mysql|sys)$/.test(n))
            : [];

    const form = (tab?.state.form ?? {}) as Record<string, unknown>;
    const field = <T,>(key: string, fallback: T): T => (key in form ? (form[key] as T) : fallback);
    const setField = (key: string, value: unknown) =>
        patchAdmin(id, (t) => ({
            state: { ...t.state, form: { ...((t.state.form as object) ?? {}), [key]: value } },
        }));

    const [error, setError] = useState<string | null>(null);
    const [maintenance, setMaintenance] = useState<{
        info: MaintenanceInfo;
        statements: string[];
    } | null>(null);

    if (!tab) return null;
    const reload = () => {
        setVersion((v) => v + 1);
        manager.refresh(profileId);
    };
    const review = (
        title: string,
        statements: string[],
        options: {
            description?: string;
            confirmLabel?: string;
            danger?: boolean;
            onDone?: () => void;
        } = {},
    ) =>
        openAdminDialog({
            kind: 'statements',
            title,
            statements,
            profileId,
            onDone: reload,
            ...options,
        });
    const attempt = (build: () => void) => {
        try {
            setError(null);
            build();
        } catch (e) {
            setError(message(e));
        }
    };

    const where = (pg ? table.schema : table.database) ?? '';
    const engineValue = field<string | null>('engine', null);
    const collationValue = field<string | null>('collation', null);
    const rowFormat = field<string | null>('rowFormat', null);
    const commentValue = field<string | null>('comment', null);
    const autoValue = field<number | string>('auto', '');
    const newName = field('rename', table.name);
    const moveDb = field<string>('move', where);
    const moveName = field('moveName', table.name);
    const copyTo = field<string>('copyTo', where);
    const copyName = field('copyName', `${table.name}_copy`);
    const copyWhat = field<string>('copyWhat', 'both');
    const copyDrop = field('copyDrop', false);
    const copySwitch = field('copySwitch', false);
    const currentComment = info?.('comment') ?? '';
    const placeNoun = pg ? 'schema' : 'database';
    const placeData = [...new Set([where, ...places])].map((value) => ({ value, label: value }));

    /** The tab keeps showing the table under its new name or place. */
    const follow = (place: string, name: string) => {
        patchAdmin(id, (t) => ({
            name,
            title: name,
            ...(pg ? { schema: place } : { database: place }),
            state: { ...t.state, form: {} },
        }));
        reload();
    };
    const open = (kind: 'table', place: string, name: string) =>
        openAdminTab({
            kind,
            title: name,
            profileId,
            database: pg ? tab.database : place,
            schema: pg ? place : undefined,
            name,
        });

    const move = () =>
        attempt(() =>
            review(
                `Move ${table.name} to ${moveDb}.${moveName.trim()}?`,
                [moveTableSql(dialect, table, moveDb, moveName.trim())],
                { confirmLabel: 'Move', onDone: () => follow(moveDb, moveName.trim()) },
            ),
        );

    const applyOptions = () =>
        attempt(() => {
            const statements = alterTableOptionsSql(dialect, table, {
                engine: engineValue ?? undefined,
                collation: collationValue ?? undefined,
                rowFormat: (rowFormat as TableOptions['rowFormat']) ?? undefined,
                autoIncrement: autoValue === '' ? undefined : Number(autoValue),
                comment:
                    commentValue !== null && commentValue !== currentComment
                        ? commentValue
                        : undefined,
            });
            const renamed = newName.trim() !== table.name ? newName.trim() : null;
            // Renaming comes last, so the other changes still find the table.
            if (renamed) statements.push(renameTableSql(dialect, table, renamed));
            if (statements.length === 0) throw new Error('Change something first.');
            review(`Change the options of ${table.name}`, statements, {
                description:
                    engineValue || collationValue || rowFormat
                        ? 'Changing the engine, collation or row format rebuilds the table, which can take a while on a large one.'
                        : undefined,
                confirmLabel: 'Apply',
                onDone: () => follow(where, renamed ?? table.name),
            });
        });

    const copy = () =>
        attempt(() => {
            const target: ObjectName = {
                ...(pg ? { schema: copyTo } : { database: copyTo }),
                name: copyName.trim(),
            };
            const structure = copyWhat !== 'data';
            const data = copyWhat !== 'structure';
            const statements = copyTableSql(dialect, table, target, { structure, data });
            if (copyDrop && structure) statements.unshift(dropTableSql(dialect, target));
            review(`Copy ${table.name} to ${copyTo}.${target.name}`, statements, {
                description:
                    copyDrop && structure
                        ? `The table ${target.name} is dropped first, with all its rows.`
                        : undefined,
                danger: copyDrop && structure,
                confirmLabel: 'Copy',
                onDone: () => {
                    reload();
                    if (copySwitch) open('table', copyTo, target.name);
                },
            });
        });

    const placeSelect = (label: string, value: string, key: string) => (
        <Select
            size="xs"
            aria-label={label}
            data={placeData}
            value={value}
            onChange={(next) => next && setField(key, next)}
            className="w-44"
        />
    );

    return (
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-3" data-testid="table-operations">
            <div className="flex flex-col gap-3">
                {status.state === 'ready' && info && (
                    <Text size="xs" className="text-dimmed">
                        {[
                            !pg && info('engine') ? info('engine') : null,
                            info('rows') ? `${info('rows')} rows (estimated)` : null,
                            `data ${formatBytes(info('data_bytes'))}`,
                            `indexes ${formatBytes(info('index_bytes'))}`,
                            !pg && info('collation') ? info('collation') : null,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </Text>
                )}
                {(status.state === 'error' || status.state === 'denied') && (
                    <Text size="xs" className="text-dimmed">
                        {status.message}
                    </Text>
                )}
                {error && <Alert color="red">{error}</Alert>}

                <OperationBox
                    title={`Move table to (${placeNoun}.table)`}
                    disabled={!moveName.trim() || (moveDb === where && moveName === table.name)}
                    onGo={move}
                >
                    <div className="flex items-center gap-1.5">
                        {placeSelect(`Move to ${placeNoun}`, moveDb, 'move')}
                        <span>.</span>
                        <TextInput
                            size="xs"
                            aria-label="Move to name"
                            value={moveName}
                            onChange={(e) => setField('moveName', e.target.value)}
                        />
                    </div>
                </OperationBox>

                <OperationBox title="Table options" disabled={!newName.trim()} onGo={applyOptions}>
                    <TextInput
                        size="xs"
                        label="Rename table to"
                        value={newName}
                        onChange={(e) => setField('rename', e.target.value)}
                        className="w-72"
                    />
                    <TextInput
                        size="xs"
                        label="Table comments"
                        value={commentValue ?? currentComment}
                        onChange={(e) => setField('comment', e.target.value)}
                        className="w-72"
                    />
                    {!pg && (
                        <>
                            <Select
                                size="xs"
                                label="Storage engine"
                                placeholder={info?.('engine') || 'Unchanged'}
                                clearable
                                data={MYSQL_ENGINES.map((e) => ({ value: e, label: e }))}
                                value={engineValue}
                                onChange={(v) => setField('engine', v)}
                                className="w-72"
                            />
                            <Select
                                size="xs"
                                label="Collation"
                                placeholder={info?.('collation') || 'Unchanged'}
                                clearable
                                data={collationData}
                                value={collationValue}
                                onChange={(v) => setField('collation', v)}
                                className="w-72"
                            />
                            <NumberInput
                                size="xs"
                                label="AUTO_INCREMENT"
                                placeholder={info?.('auto_increment') || 'Unchanged'}
                                min={1}
                                value={autoValue}
                                onChange={(v) => setField('auto', v)}
                                className="w-72"
                            />
                            <Select
                                size="xs"
                                label="ROW_FORMAT"
                                placeholder="Unchanged"
                                clearable
                                data={ROW_FORMATS.map((value) => ({ value, label: value }))}
                                value={rowFormat}
                                onChange={(v) => setField('rowFormat', v)}
                                className="w-72"
                            />
                        </>
                    )}
                </OperationBox>

                <OperationBox
                    title={`Copy table to (${placeNoun}.table)`}
                    disabled={!copyName.trim()}
                    onGo={copy}
                >
                    <div className="flex items-center gap-1.5">
                        {placeSelect(`Copy to ${placeNoun}`, copyTo, 'copyTo')}
                        <span>.</span>
                        <TextInput
                            size="xs"
                            aria-label="Name of the copy"
                            value={copyName}
                            onChange={(e) => setField('copyName', e.target.value)}
                        />
                    </div>
                    <Radio.Group value={copyWhat} onChange={(v) => setField('copyWhat', v)}>
                        <div className="flex flex-col gap-1">
                            <Radio size="xs" value="structure" label="Structure only" />
                            <Radio size="xs" value="both" label="Structure and data" />
                            <Radio size="xs" value="data" label="Data only" />
                        </div>
                    </Radio.Group>
                    <Checkbox
                        label="Add DROP TABLE"
                        checked={copyDrop}
                        disabled={copyWhat === 'data'}
                        onChange={(e) => setField('copyDrop', e.currentTarget.checked)}
                    />
                    <Checkbox
                        label="Switch to copied table"
                        checked={copySwitch}
                        onChange={(e) => setField('copySwitch', e.currentTarget.checked)}
                    />
                </OperationBox>

                <OperationBox title="Table maintenance">
                    <div className="w-full">
                        {maintenanceOps(engine).map((m) => (
                            <OperationLink
                                key={m.op}
                                label={`${m.label} table`}
                                description={m.description}
                                onClick={() =>
                                    attempt(() =>
                                        setMaintenance({
                                            info: m,
                                            statements: maintenanceSql(dialect, m.op, [table]),
                                        }),
                                    )
                                }
                            />
                        ))}
                    </div>
                </OperationBox>

                <OperationBox title="Delete data or table">
                    <div className="w-full">
                        <OperationLink
                            danger
                            label="Empty the table"
                            description="TRUNCATE: removes every row; the table stays."
                            onClick={() =>
                                review(
                                    `Delete every row of ${table.name}?`,
                                    [truncateTableSql(dialect, table)],
                                    {
                                        description:
                                            'All rows are removed and cannot be recovered. The table itself stays.',
                                        confirmLabel: 'Delete all rows',
                                        danger: true,
                                    },
                                )
                            }
                        />
                        <OperationLink
                            danger
                            label="Delete the table"
                            description="DROP: removes the table and every row."
                            onClick={() =>
                                review(
                                    `Drop table ${table.name}?`,
                                    [dropTableSql(dialect, table)],
                                    {
                                        description:
                                            'The table and all its rows are deleted. This cannot be undone.',
                                        confirmLabel: 'Drop table',
                                        danger: true,
                                    },
                                )
                            }
                        />
                    </div>
                </OperationBox>
            </div>
            {maintenance && (
                <RunInQueryTab
                    title={`${maintenance.info.label} · ${table.name}`}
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
