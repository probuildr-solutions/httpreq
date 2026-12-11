/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { within, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DbCell, DbConnectionStatus } from '@httpreq/shared';
import { useProfiles, type ConnectionProfile } from '../../db/profiles';
import { useLive } from '../../db/queryStore';
import { DbManagerContext, type DbManagerApi } from '../../db/useDbManager';
import type { DbOps, FetchedRows } from '../../db/dbOps';
import { openAdminTab, resetAdmin } from '../adminStore';
import { closeAdminDialog, useAdminDialog } from '../dialogStore';
import { ServerAdmin } from './ServerAdmin';
import { TableOperations } from './TableOperations';
import { CreateUserDialog } from './UserDialogs';

const profileId = 'b'.padEnd(16, '0');

const profile = (engine: 'mysql' | 'postgresql', host = 'localhost'): ConnectionProfile => ({
    id: profileId,
    name: 'Local',
    settings: { engine, host, port: 1, tls: { mode: 'prefer' } },
    group: '',
    favorite: false,
    lastUsed: null,
});

const result = (columns: string[], rows: DbCell[][]): FetchedRows => ({
    columns: columns.map((name) => ({ name, type: 'text' })),
    rows,
    rowCount: rows.length,
    complete: true,
    clipped: new Set(),
    elapsedMs: 1,
});

/** Answers the administration queries by what they read. */
type Answer = FetchedRows | Error;
const answers: Array<[RegExp, Answer]> = [];
const asked: string[] = [];

const ops: DbOps = {
    fetchRows: vi.fn(async (_id: string, sql: string) => {
        asked.push(sql);
        const hit = answers.find(([pattern]) => pattern.test(sql));
        if (hit && hit[1] instanceof Error) throw hit[1];
        return hit ? (hit[1] as FetchedRows) : result([], []);
    }),
    execute: vi.fn(async () => []),
};

const manager = {
    available: true,
    ops,
    db: { sessions: vi.fn(async () => []) },
    refresh: vi.fn(),
    newQuery: vi.fn(() => 'q1'),
    run: vi.fn(async () => undefined),
} as unknown as DbManagerApi;

function connect(
    engine: 'mysql' | 'postgresql',
    options: { host?: string; schema?: boolean; product?: string } = {},
) {
    useProfiles.setState({ profiles: [profile(engine, options.host)] });
    const status: DbConnectionStatus = {
        id: profileId,
        state: 'connected',
        reconnects: 0,
        server: {
            product: options.product ?? (engine === 'mysql' ? 'MySQL' : 'PostgreSQL'),
            version: engine === 'mysql' ? '8.0.35' : '16.2',
            secure: true,
        },
        permissions: { read: true, write: true, schema: options.schema ?? true },
    };
    useLive.setState({ status: { [profileId]: status } });
}

const renderServer = () => {
    const id = openAdminTab({ kind: 'server', title: 'Server', profileId }, { fresh: true });
    render(
        <DbManagerContext.Provider value={manager}>
            <ServerAdmin id={id} />
        </DbManagerContext.Provider>,
    );
};

const tabNames = () => screen.getAllByRole('tab').map((t) => t.textContent);

beforeEach(() => {
    resetAdmin();
    closeAdminDialog();
    answers.length = 0;
    asked.length = 0;
    vi.clearAllMocks();
    answers.push([
        /information_schema\.SCHEMATA/,
        result(
            ['name', 'charset', 'collation', 'tables', 'bytes'],
            [
                ['shop', 'utf8mb4', 'utf8mb4_0900_ai_ci', 3, 4096],
                ['hr', 'latin1', 'latin1_swedish_ci', 1, 0],
            ],
        ),
    ]);
});
afterEach(cleanup);

describe('server administration', () => {
    it('lists the sections MySQL has and leaves out PostgreSQL-only ones', async () => {
        connect('mysql');
        renderServer();
        expect(tabNames()).toEqual([
            'Databases',
            'Users and privileges',
            'Status',
            'Variables',
            'Processes',
            'Engines',
            'Character sets',
        ]);
        expect(await screen.findByText('shop')).toBeTruthy();
        expect(screen.getByText('hr')).toBeTruthy();
    });

    it('lists the sections PostgreSQL has and leaves out MySQL-only ones', () => {
        connect('postgresql');
        renderServer();
        expect(tabNames()).toEqual([
            'Databases',
            'Schemas',
            'Users and privileges',
            'Status',
            'Variables',
            'Processes',
            'Extensions',
            'Sequences',
        ]);
    });

    it('asks to connect first when the server is not connected', () => {
        useProfiles.setState({ profiles: [profile('mysql')] });
        useLive.setState({ status: {} });
        renderServer();
        expect(screen.getByText(/Connect to Local/)).toBeTruthy();
    });

    it('previews dropping a database instead of running it', async () => {
        connect('mysql');
        renderServer();
        await screen.findByText('shop');
        fireEvent.click(screen.getAllByRole('button', { name: 'Drop' })[0]!);
        const dialog = useAdminDialog.getState().dialog;
        expect(dialog).toMatchObject({
            kind: 'statements',
            danger: true,
            statements: ['DROP DATABASE `shop`;'],
        });
        expect(ops.execute).not.toHaveBeenCalled();
    });

    it('drops the ticked databases only after a preview, and never ticks a system one', async () => {
        answers.unshift([
            /information_schema\.SCHEMATA/,
            result(['name'], [['mysql'], ['shop'], ['hr']]),
        ]);
        connect('mysql');
        renderServer();
        await screen.findByText('shop');
        const dropSelected = () =>
            screen.getByRole('button', { name: 'Drop selected' }) as HTMLButtonElement;
        expect(dropSelected().disabled).toBe(true);
        expect(
            (screen.getByRole('checkbox', { name: 'Select mysql' }) as HTMLInputElement).disabled,
        ).toBe(true);

        fireEvent.click(screen.getByRole('checkbox', { name: 'Check all' }));
        fireEvent.click(dropSelected());

        expect(useAdminDialog.getState().dialog).toMatchObject({
            kind: 'statements',
            danger: true,
            statements: ['DROP DATABASE `shop`;', 'DROP DATABASE `hr`;'],
        });
        expect(ops.execute).not.toHaveBeenCalled();
    });

    it('disables schema changes for an account that cannot make them, and says why', async () => {
        connect('mysql', { schema: false });
        renderServer();
        await screen.findByText('shop');
        const create = screen.getByRole('button', { name: 'More options…' }) as HTMLButtonElement;
        expect(create.disabled).toBe(true);
        expect(
            (screen.getAllByRole('button', { name: 'Drop' })[0] as HTMLButtonElement).disabled,
        ).toBe(true);
    });

    it('shows a permission-denied state instead of an error', async () => {
        connect('mysql');
        answers.push([
            /mysql\.user/,
            new Error("SELECT command denied to user 'app'@'%' for table 'user'"),
        ]);
        renderServer();
        fireEvent.click(screen.getByRole('tab', { name: 'Users and privileges' }));
        expect(await screen.findByText('This account may not see this')).toBeTruthy();
        expect(screen.getByText(/keep their account tables private/)).toBeTruthy();
    });

    it('explains that a managed service changes settings through its parameter groups', async () => {
        connect('postgresql', { host: 'db.abc.us-east-1.rds.amazonaws.com' });
        answers.push([
            /pg_settings/,
            result(
                ['name', 'value', 'unit', 'category', 'description', 'context', 'source'],
                [['work_mem', '4096', 'kB', 'Resource Usage', 'Sets memory', 'user', 'default']],
            ),
        ]);
        renderServer();
        fireEvent.click(screen.getByRole('tab', { name: 'Variables' }));
        expect(await screen.findByText('work_mem')).toBeTruthy();
        expect(screen.getByText(/parameter groups/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    });

    it('filters a list and pages through it', async () => {
        connect('mysql');
        renderServer();
        await screen.findByText('shop');
        fireEvent.change(screen.getByRole('textbox', { name: 'Filter databases' }), {
            target: { value: 'hr' },
        });
        expect(screen.queryByText('shop')).toBeNull();
        expect(screen.getByText('hr')).toBeTruthy();
        expect(screen.getByText('1 of 2 rows')).toBeTruthy();
    });

    it('previews a variable change for a self-managed server', async () => {
        connect('mysql');
        answers.push([
            /SHOW GLOBAL VARIABLES/,
            result(['Variable_name', 'Value'], [['max_connections', '151']]),
        ]);
        renderServer();
        fireEvent.click(screen.getByRole('tab', { name: 'Variables' }));
        await screen.findByText('max_connections');
        fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
        const dialog = useAdminDialog.getState().dialog;
        expect(dialog?.kind).toBe('prompt');
        if (dialog?.kind === 'prompt') {
            dialog.onSubmit('300');
            await waitFor(() =>
                expect(useAdminDialog.getState().dialog).toMatchObject({
                    kind: 'statements',
                    statements: ['SET GLOBAL max_connections = 300;'],
                }),
            );
        }
    });
});

describe('table operations', () => {
    const goOf = (title: string | RegExp) =>
        within(screen.getByRole('region', { name: title })).getByRole('button', { name: 'Go' });

    const renderOps = (engine: 'mysql' | 'postgresql') => {
        connect(engine);
        const id = openAdminTab(
            {
                kind: 'operations',
                title: 't (operations)',
                profileId,
                database: 'shop',
                schema: engine === 'postgresql' ? 'public' : undefined,
                name: 'orders',
            },
            { fresh: true },
        );
        render(
            <DbManagerContext.Provider value={manager}>
                <TableOperations id={id} />
            </DbManagerContext.Provider>,
        );
    };

    it('offers each engine only its own maintenance', () => {
        renderOps('mysql');
        const names = () => screen.getAllByRole('button').map((b) => b.textContent ?? '');
        const offers = (label: string) => names().some((name) => name.startsWith(`${label} table`));
        expect(offers('Optimize')).toBe(true);
        expect(offers('Vacuum')).toBe(false);
        cleanup();
        renderOps('postgresql');
        expect(offers('Vacuum')).toBe(true);
        expect(offers('Optimize')).toBe(false);
    });

    it('previews a copy before anything runs', () => {
        renderOps('mysql');
        fireEvent.change(screen.getByRole('textbox', { name: 'Name of the copy' }), {
            target: { value: 'orders_bak' },
        });
        fireEvent.click(goOf(/^Copy table to/));
        expect(useAdminDialog.getState().dialog).toMatchObject({
            kind: 'statements',
            statements: [
                'CREATE TABLE `shop`.`orders_bak` LIKE `shop`.`orders`;',
                'INSERT INTO `shop`.`orders_bak` SELECT * FROM `shop`.`orders`;',
            ],
        });
        expect(ops.execute).not.toHaveBeenCalled();
    });

    it('shows the statement and warns before a heavy maintenance operation', () => {
        renderOps('postgresql');
        fireEvent.click(screen.getByRole('button', { name: /^Vacuum full table/ }));
        expect(screen.getByLabelText('Statements to run').textContent).toBe(
            'VACUUM (FULL) "public"."orders";',
        );
        expect(screen.getByText(/lock the tables or rewrite them/)).toBeTruthy();
    });

    it('refuses a change that changes nothing', () => {
        renderOps('mysql');
        fireEvent.click(goOf('Table options'));
        expect(screen.getByText('Change something first.')).toBeTruthy();
    });
});

describe('creating an account', () => {
    it('never shows the password in the preview but sends it as typed', async () => {
        connect('mysql');
        render(
            <DbManagerContext.Provider value={manager}>
                <CreateUserDialog
                    profileId={profileId}
                    engine="mysql"
                    onClose={() => undefined}
                    onDone={() => undefined}
                />
            </DbManagerContext.Provider>,
        );
        fireEvent.change(screen.getByLabelText('User name'), { target: { value: 'app' } });
        fireEvent.change(screen.getByLabelText('Password'), { target: { value: 's3cret!' } });
        fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
        const shown = screen.getByLabelText('Statements to run').textContent ?? '';
        expect(shown).toContain("IDENTIFIED BY '********'");
        expect(shown).not.toContain('s3cret!');
        fireEvent.click(screen.getByRole('button', { name: 'Create' }));
        await waitFor(() =>
            expect(ops.execute).toHaveBeenCalledWith(profileId, [
                "CREATE USER 'app'@'%' IDENTIFIED BY 's3cret!';",
            ]),
        );
    });
});
