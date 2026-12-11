/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProfiles } from '../db/profiles';
import { DbManagerContext, type DbManagerApi } from '../db/useDbManager';
import { openAdminTab, resetAdmin, useAdmin } from './adminStore';
import { PrivilegesView } from './PrivilegesView';
import { TableStructure } from './TableStructure';

const profileId = 'f'.padEnd(16, '0');
const ops = {
    fetchRows: vi.fn(async () => ({
        columns: ['grantee', 'type', 'privileges', 'grantable'].map((name) => ({
            name,
            type: 'text',
        })),
        rows: [["'root'@'localhost'", 'global', 'SELECT', 'NO']],
        complete: true,
    })),
};
const manager = {
    available: true,
    ops,
    newQuery: vi.fn(() => 'q1'),
    run: vi.fn(),
    listMeta: async (_id: string, kind: string) =>
        kind === 'columns'
            ? [{ name: 'id', position: 1, type: 'int', nullable: false, primaryKey: true }]
            : [],
} as unknown as DbManagerApi;

const open = (kind: 'privileges' | 'structure') =>
    openAdminTab({ kind, title: 'teste', profileId, database: 'test', name: 'teste' });
const show = (node: React.ReactNode) =>
    render(<DbManagerContext.Provider value={manager}>{node}</DbManagerContext.Provider>);

beforeEach(() => {
    resetAdmin();
    vi.clearAllMocks();
    useProfiles.setState({
        profiles: [
            {
                id: profileId,
                name: 'Local',
                settings: { engine: 'mysql', host: 'h', port: 1, tls: { mode: 'prefer' } },
                group: '',
                favorite: false,
                lastUsed: null,
            },
        ],
    });
});
afterEach(cleanup);

describe('privileges of a table', () => {
    it('lists who has access and exports an account’s grants', async () => {
        show(<PrivilegesView id={open('privileges')} />);
        expect(await screen.findByText('root')).toBeTruthy();
        expect(screen.getByText(/Users having access to/).textContent).toContain('test.teste');

        fireEvent.click(screen.getAllByRole('button', { name: 'Export' }).at(-1)!);

        expect(manager.newQuery).toHaveBeenCalledWith(
            profileId,
            "SHOW GRANTS FOR 'root'@'localhost';",
            'Grants · test.teste',
        );
    });
});

describe('structure of a table', () => {
    it('is read-only and opens the editor as a screen of its own', async () => {
        const id = open('structure');
        show(<TableStructure id={id} />);
        expect(await screen.findByText('int')).toBeTruthy();
        expect(screen.queryByRole('textbox')).toBeNull();

        fireEvent.click(screen.getByRole('button', { name: 'Edit structure' }));

        const tabs = Object.values(useAdmin.getState().tabs);
        expect(tabs.map((tab) => tab.kind)).toEqual(['structure', 'design']);
    });
});
