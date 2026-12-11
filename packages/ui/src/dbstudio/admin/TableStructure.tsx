/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect, useState } from 'react';
import type { DbColumnInfo, DbIndexInfo } from '@httpreq/shared';
import { IconPencil, IconRefresh } from '../../icons';
import { ActionIcon, Alert, Button, Table, Text } from '../../kit';
import { useDbManager } from '../db/useDbManager';
import { openAdminTab, useAdmin } from './adminStore';
import { DbBox } from './server/DbBox';

/**
 * A table's structure, to read: its columns and indexes. Changing it happens in the designer, which
 * "Edit structure" opens as a screen of its own.
 */
export function TableStructure({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const { listMeta } = useDbManager();
    const profileId = tab?.profileId ?? '';
    const database = tab?.database;
    const schema = tab?.schema;
    const name = tab?.name ?? '';
    const [version, setVersion] = useState(0);
    const [data, setData] = useState<{ columns: DbColumnInfo[]; indexes: DbIndexInfo[] } | null>(
        null,
    );
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setError(null);
        const scope = { database, schema, name };
        Promise.all([
            listMeta(profileId, 'columns', scope) as Promise<DbColumnInfo[]>,
            listMeta(profileId, 'indexes', scope) as Promise<DbIndexInfo[]>,
        ]).then(
            ([columns, indexes]) =>
                !cancelled &&
                setData({
                    columns: [...columns].sort((a, b) => a.position - b.position),
                    indexes,
                }),
            (failure: unknown) =>
                !cancelled &&
                setError(failure instanceof Error ? failure.message : String(failure)),
        );
        return () => {
            cancelled = true;
        };
    }, [listMeta, profileId, database, schema, name, version]);

    if (!tab) return null;

    const edit = () =>
        openAdminTab({
            kind: 'design',
            title: `${name} (edit structure)`,
            profileId,
            database,
            schema,
            name,
        });

    return (
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-3" data-testid="table-structure">
            <div className="mb-3 flex items-center gap-2">
                <Button size="xs" leftSection={<IconPencil size={14} />} onClick={edit}>
                    Edit structure
                </Button>
                <ActionIcon
                    size="sm"
                    variant="subtle"
                    aria-label="Reload"
                    onClick={() => setVersion((value) => value + 1)}
                >
                    <IconRefresh size={15} />
                </ActionIcon>
            </div>
            {error ? (
                <Alert color="red" title="Could not read the structure">
                    {error}
                </Alert>
            ) : !data ? (
                <Text size="sm" className="text-dimmed" role="status">
                    Loading…
                </Text>
            ) : (
                <div className="flex flex-col gap-4">
                    <Table className="hr-db-table hr-db-compact">
                        <Table.Thead>
                            <Table.Tr>
                                {['#', 'Name', 'Type', 'Null', 'Default', 'Extra', 'Comment'].map(
                                    (label) => (
                                        <Table.Th key={label}>{label}</Table.Th>
                                    ),
                                )}
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {data.columns.map((column) => (
                                <Table.Tr key={column.name}>
                                    <Table.Td>{column.position}</Table.Td>
                                    <Table.Td>
                                        <span className="font-mono font-semibold">
                                            {column.name}
                                        </span>
                                        {column.primaryKey && (
                                            <span className="ml-1.5 text-dimmed">(primary)</span>
                                        )}
                                    </Table.Td>
                                    <Table.Td className="font-mono">{column.type}</Table.Td>
                                    <Table.Td>{column.nullable ? 'Yes' : 'No'}</Table.Td>
                                    <Table.Td className="font-mono">
                                        {column.default ?? <span className="text-dimmed">—</span>}
                                    </Table.Td>
                                    <Table.Td>
                                        {column.autoIncrement ? 'AUTO_INCREMENT' : ''}
                                    </Table.Td>
                                    <Table.Td>{column.comment ?? ''}</Table.Td>
                                </Table.Tr>
                            ))}
                        </Table.Tbody>
                    </Table>
                    <DbBox title="Indexes">
                        {data.indexes.length === 0 ? (
                            <Text size="sm" className="text-dimmed">
                                No index defined.
                            </Text>
                        ) : (
                            <Table className="hr-db-table hr-db-compact">
                                <Table.Thead>
                                    <Table.Tr>
                                        {['Name', 'Columns', 'Unique', 'Method'].map((label) => (
                                            <Table.Th key={label}>{label}</Table.Th>
                                        ))}
                                    </Table.Tr>
                                </Table.Thead>
                                <Table.Tbody>
                                    {data.indexes.map((index) => (
                                        <Table.Tr key={index.name}>
                                            <Table.Td className="font-mono">{index.name}</Table.Td>
                                            <Table.Td className="font-mono">
                                                {index.columns.join(', ')}
                                            </Table.Td>
                                            <Table.Td>{index.unique ? 'Yes' : 'No'}</Table.Td>
                                            <Table.Td>{index.method ?? ''}</Table.Td>
                                        </Table.Tr>
                                    ))}
                                </Table.Tbody>
                            </Table>
                        )}
                    </DbBox>
                </div>
            )}
        </div>
    );
}
