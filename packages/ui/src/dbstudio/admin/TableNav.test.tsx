/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { settleConfirm, useConfirmStore } from '../../confirm';
import { useProfiles } from '../db/profiles';
import { DbManagerContext, type DbManagerApi } from '../db/useDbManager';
import { openAdminTab, patchAdmin, resetAdmin, useAdmin } from './adminStore';
import { TableNav } from './TableNav';

const profileId = 'd'.padEnd(16, '0');
const manager = { available: true, newQuery: vi.fn(() => 'q1') } as unknown as DbManagerApi;

const open = (isView = false) => {
    const id = openAdminTab({
        kind: 'table',
        title: 'orders',
        profileId,
        database: 'shop',
        name: 'orders',
        state: isView ? { isView } : {},
    });
    render(
        <DbManagerContext.Provider value={manager}>
            <TableNav id={id} />
        </DbManagerContext.Provider>,
    );
    return () => useAdmin.getState().tabs[id]!;
};
const tabNames = () =>
    [...screen.getByRole('navigation', { name: 'Table' }).querySelectorAll('button')].map(
        (b) => b.textContent,
    );
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
    resetAdmin();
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

describe('table tabs', () => {
    it('offers the table operations and switches the same tab between them', () => {
        const tab = open();
        expect(tabNames()).toEqual([
            'Browse',
            'Structure',
            'SQL',
            'Search',
            'Insert',
            'Export',
            'Import',
            'Privileges',
            'Operations',
            'Triggers',
        ]);
        press('Structure');
        expect(tab().kind).toBe('structure');
        press('Insert');
        expect(tab()).toMatchObject({ kind: 'table', state: { intent: 'insert' } });
        expect(Object.keys(useAdmin.getState().tabs)).toHaveLength(1);
    });

    it('keeps unwritten changes unless discarding them is agreed', async () => {
        const tab = open();
        act(() => patchAdmin(tab().id, { dirty: true }));
        press('Operations');
        expect(useConfirmStore.getState().request?.title).toBe('Discard unsaved changes?');
        await act(async () => settleConfirm('cancel'));
        expect(tab()).toMatchObject({ kind: 'table', dirty: true });

        press('Operations');
        await act(async () => settleConfirm('confirm'));
        expect(tab()).toMatchObject({ kind: 'operations', dirty: false });
    });

    it('leaves out what a view cannot do', () => {
        open(true);
        expect(tabNames()).toEqual(['Browse', 'SQL', 'Search', 'Export', 'Privileges']);
    });
});
