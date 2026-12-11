/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { IconArrowDown, IconArrowUp, IconRefresh, IconSearch } from '../../../icons';
import { useMemo, useState, type ReactNode } from 'react';
import type { DbCell } from '@httpreq/shared';
import {
    ActionIcon,
    Alert,
    Button,
    Checkbox,
    Select,
    Table,
    Text,
    TextInput,
    Tooltip,
} from '../../../kit';
import { formatCell } from '../../db/cells';
import type { RowsState } from './useServerRows';

const PAGE_SIZES = ['25', '50', '100', '250'].map((value) => ({ value, label: `${value} rows` }));

const compare = (a: DbCell, b: DbCell): number => {
    if (a === null || a === undefined) return b === null || b === undefined ? 0 : -1;
    if (b === null || b === undefined) return 1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    const x = formatCell(a);
    const y = formatCell(b);
    const nx = Number(x);
    const ny = Number(y);
    if (x !== '' && y !== '' && !Number.isNaN(nx) && !Number.isNaN(ny)) return nx - ny;
    return x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' });
};

/**
 * The one table the administration screens use for server-side lists: a filter box, sortable
 * headers, a page-size choice and pages, with a loading, empty, error and permission-denied state.
 * The list is already in memory (at most a few thousand rows), so filtering and sorting are local.
 */
export function RowsTable({
    data,
    label,
    toolbar,
    onReload,
    hidden = [],
    actions,
    emptyText = 'Nothing to show.',
    deniedHint,
    top,
    bottom,
    bulk,
}: {
    /** Drawn under the list, scrolling with it. */
    bottom?: ReactNode;
    /** Drawn above the list, scrolling with it: a form that adds to it. */
    top?: ReactNode;
    /** Ticks on the rows, and one action on all the ticked ones. */
    bulk?: {
        label: string;
        disabled?: boolean;
        canSelect?: (row: DbCell[], columns: string[]) => boolean;
        onRun: (rows: DbCell[][], columns: string[]) => void;
    };
    data: RowsState;
    label: string;
    toolbar?: ReactNode;
    onReload?: () => void;
    /** Columns that are read but not shown. */
    hidden?: string[];
    /** Per-row buttons, drawn in a trailing column. */
    actions?: (row: DbCell[], columns: string[]) => ReactNode;
    emptyText?: string;
    /** What to tell the person when the account may not read this list. */
    deniedHint?: string;
}) {
    const [filter, setFilter] = useState('');
    const [sort, setSort] = useState<{ column: number; direction: 'asc' | 'desc' } | null>(null);
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(50);
    // Rows are remembered by what they hold, so a filter or a sort keeps the ticks.
    const [ticked, setTicked] = useState<ReadonlySet<DbCell[]>>(() => new Set());

    const ready = data.state === 'ready' ? data : null;
    const visible = useMemo(() => {
        if (!ready) return [];
        const hide = new Set(hidden.map((h) => h.toLowerCase()));
        return ready.columns
            .map((name, index) => ({ name, index }))
            .filter((c) => !hide.has(c.name.toLowerCase()));
    }, [ready, hidden]);

    const rows = useMemo(() => {
        if (!ready) return [];
        const needle = filter.trim().toLowerCase();
        const out = needle
            ? ready.rows.filter((row) =>
                  row.some((cell) => formatCell(cell).toLowerCase().includes(needle)),
              )
            : ready.rows.slice();
        if (sort) {
            const sign = sort.direction === 'asc' ? 1 : -1;
            out.sort((a, b) => sign * compare(a[sort.column] ?? null, b[sort.column] ?? null));
        }
        return out;
    }, [ready, filter, sort]);

    const pages = Math.max(1, Math.ceil(rows.length / pageSize));
    const current = Math.min(page, pages - 1);
    const shown = rows.slice(current * pageSize, (current + 1) * pageSize);

    const selectable =
        bulk && ready ? shown.filter((row) => bulk.canSelect?.(row, ready.columns) ?? true) : [];
    // Only rows still in the list count: a reload replaces them.
    const chosen = ready ? ready.rows.filter((row) => ticked.has(row)) : [];
    const allTicked = selectable.length > 0 && selectable.every((row) => ticked.has(row));
    const tick = (targets: DbCell[][], on: boolean) =>
        setTicked((current) => {
            const next = new Set(current);
            for (const row of targets) {
                if (on) next.add(row);
                else next.delete(row);
            }
            return next;
        });

    return (
        <div className="flex min-h-0 flex-1 flex-col" data-testid={`rows-${label}`}>
            <div className="min-h-0 flex-1 overflow-auto px-3 pb-3">
                {top}
                <div className="flex flex-wrap items-center gap-2 py-3">
                    {bulk && (
                        <div className="flex items-stretch overflow-hidden rounded-sm border border-line">
                            <Checkbox
                                label="Check all"
                                className="items-center border-r border-line px-3 py-1"
                                checked={allTicked}
                                disabled={selectable.length === 0}
                                onChange={(event) => tick(selectable, event.currentTarget.checked)}
                            />
                            <button
                                type="button"
                                className="border-0 bg-transparent hover:bg-hover px-4 text-xs font-medium disabled:opacity-50"
                                disabled={bulk.disabled || chosen.length === 0}
                                onClick={() => ready && bulk.onRun(chosen, ready.columns)}
                            >
                                {bulk.label}
                            </button>
                        </div>
                    )}
                    {toolbar}
                    <span className="ml-auto" />
                    <TextInput
                        size="xs"
                        aria-label={`Filter ${label}`}
                        placeholder="Search"
                        leftSection={<IconSearch size={13} />}
                        value={filter}
                        onChange={(e) => {
                            setFilter(e.target.value);
                            setPage(0);
                        }}
                        className="w-56"
                    />
                    {onReload && (
                        <Tooltip label="Reload">
                            <ActionIcon
                                size="sm"
                                variant="subtle"
                                aria-label={`Reload ${label}`}
                                onClick={onReload}
                            >
                                <IconRefresh size={15} />
                            </ActionIcon>
                        </Tooltip>
                    )}
                </div>
                {(data.state === 'loading' || data.state === 'idle') && (
                    <Text size="sm" className="p-3 text-dimmed" role="status">
                        Loading…
                    </Text>
                )}
                {data.state === 'error' && (
                    <Alert color="red" className="m-3" title="Could not read this list">
                        {data.message}
                    </Alert>
                )}
                {data.state === 'denied' && (
                    <Alert color="yellow" className="m-3" title="This account may not see this">
                        <div className="whitespace-pre-wrap">{data.message}</div>
                        {deniedHint && <div className="mt-1">{deniedHint}</div>}
                    </Alert>
                )}
                {ready && rows.length === 0 && (
                    <Text size="sm" className="p-3 text-dimmed">
                        {filter ? 'Nothing matches the filter.' : emptyText}
                    </Text>
                )}
                {ready && rows.length > 0 && (
                    <Table className="hr-db-table hr-db-compact text-[12.5px]">
                        <Table.Thead className="sticky top-0">
                            <Table.Tr>
                                {bulk && <Table.Th className="w-1" />}
                                {visible.map((c) => (
                                    <Table.Th key={c.index} className="px-2 whitespace-nowrap">
                                        <button
                                            type="button"
                                            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 font-semibold text-inherit"
                                            onClick={() =>
                                                setSort((s) =>
                                                    s?.column === c.index
                                                        ? s.direction === 'asc'
                                                            ? { column: c.index, direction: 'desc' }
                                                            : null
                                                        : { column: c.index, direction: 'asc' },
                                                )
                                            }
                                        >
                                            {c.name}
                                            {sort?.column === c.index &&
                                                (sort.direction === 'asc' ? (
                                                    <IconArrowUp size={12} />
                                                ) : (
                                                    <IconArrowDown size={12} />
                                                ))}
                                        </button>
                                    </Table.Th>
                                ))}
                                {actions && <Table.Th className="w-1">Action</Table.Th>}
                            </Table.Tr>
                        </Table.Thead>
                        <Table.Tbody>
                            {shown.map((row, i) => (
                                <Table.Tr
                                    key={current * pageSize + i}
                                    data-selected={ticked.has(row) || undefined}
                                >
                                    {bulk && (
                                        <Table.Td>
                                            <Checkbox
                                                size="xs"
                                                aria-label={`Select ${formatCell(row[visible[0]?.index ?? 0] ?? null)}`}
                                                checked={ticked.has(row)}
                                                disabled={!selectable.includes(row)}
                                                onChange={(event) =>
                                                    tick([row], event.currentTarget.checked)
                                                }
                                            />
                                        </Table.Td>
                                    )}
                                    {visible.map((c) => (
                                        <Table.Td
                                            key={c.index}
                                            className="max-w-[28rem] truncate px-2 font-mono"
                                            title={formatCell(row[c.index] ?? null)}
                                        >
                                            {row[c.index] === null || row[c.index] === undefined ? (
                                                <span className="text-dimmed">NULL</span>
                                            ) : (
                                                formatCell(row[c.index] ?? null)
                                            )}
                                        </Table.Td>
                                    ))}
                                    {actions && (
                                        <Table.Td className="px-2 whitespace-nowrap">
                                            {actions(row, ready.columns)}
                                        </Table.Td>
                                    )}
                                </Table.Tr>
                            ))}
                        </Table.Tbody>
                    </Table>
                )}
                {bottom && <div className="pt-4">{bottom}</div>}
            </div>
            {ready && (
                <div className="hr-db-footer box-border flex h-7 flex-none items-center gap-2 border-t border-line bg-chrome px-2 text-xs">
                    <span className="font-medium">Total:</span>
                    <Text size="xs" className="font-medium">
                        {rows.length === ready.rows.length
                            ? `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`
                            : `${rows.length} of ${ready.rows.length} rows`}
                        {!ready.complete && ' (list cut at the first 5,000)'}
                    </Text>
                    <span className="ml-auto" />
                    <Select
                        size="xs"
                        aria-label="Rows per page"
                        data={PAGE_SIZES}
                        value={String(pageSize)}
                        onChange={(v) => {
                            if (v) {
                                setPageSize(Number(v));
                                setPage(0);
                            }
                        }}
                        className="w-28"
                    />
                    <Button
                        size="xs"
                        variant="subtle"
                        disabled={current === 0}
                        onClick={() => setPage(current - 1)}
                    >
                        Previous
                    </Button>
                    <Text size="xs">
                        {current + 1} / {pages}
                    </Text>
                    <Button
                        size="xs"
                        variant="subtle"
                        disabled={current >= pages - 1}
                        onClick={() => setPage(current + 1)}
                    >
                        Next
                    </Button>
                </div>
            )}
        </div>
    );
}
