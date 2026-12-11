/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DbTableInfo } from '@httpreq/shared';
import { useProfiles } from '../../db/profiles';
import { DbManagerContext, type DbManagerApi } from '../../db/useDbManager';
import { openAdminTab, resetAdmin, useAdmin } from '../adminStore';
import { closeAdminDialog, useAdminDialog } from '../dialogStore';
import { DatabaseView } from './DatabaseView';

const profileId = 'c'.padEnd(16, '0');

let tables: DbTableInfo[] = [];
const manager = {
    available: true,
    listMeta: vi.fn(async () => tables),
    refresh: vi.fn(),
    newQuery: vi.fn(() => 'q1'),
} as unknown as DbManagerApi;

const renderView = () => {
    const id = openAdminTab({ kind: 'database', title: 'shop', profileId, database: 'shop' });
    render(
        <DbManagerContext.Provider value={manager}>
            <DatabaseView id={id} />
        </DbManagerContext.Provider>,
    );
};

beforeEach(() => {
    resetAdmin();
    closeAdminDialog();
    tables = [];
    useProfiles.setState({
        profiles: [
            {
                id: profileId,
                name: 'Local',
                settings: { engine: 'mysql', host: 'localhost', port: 1, tls: { mode: 'prefer' } },
                group: '',
                favorite: false,
                lastUsed: null,
            },
        ],
    });
});
afterEach(cleanup);

describe('database screen', () => {
    it('offers to create a table in an empty database and opens it in the designer', async () => {
        renderView();
        expect(await screen.findByText('No tables found in database.')).toBeTruthy();
        const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
        expect(create.disabled).toBe(true);

        fireEvent.change(screen.getByRole('textbox', { name: 'Table name' }), {
            target: { value: 'orders' },
        });
        fireEvent.click(create);

        const design = Object.values(useAdmin.getState().tabs).find(
            (tab) => tab.kind === 'design',
        )!;
        expect(design).toMatchObject({ database: 'shop', dirty: true });
        expect(design.state.designer).toMatchObject({
            original: null,
            design: { name: 'orders', database: 'shop', primaryKey: ['id'] },
        });
        expect(
            (design.state.designer as { design: { columns: unknown[] } }).design.columns,
        ).toHaveLength(4);
    });

    it('lists the tables and previews a drop instead of running it', async () => {
        tables = [{ name: 'orders', kind: 'table', rows: 3 }];
        renderView();
        expect(await screen.findByText('orders')).toBeTruthy();
        expect(screen.queryByText('No tables found in database.')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Drop' }));

        expect(useAdminDialog.getState().dialog).toMatchObject({
            kind: 'statements',
            danger: true,
            statements: ['DROP TABLE `shop`.`orders`;'],
        });
    });
});
