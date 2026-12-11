/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProfiles } from '../db/profiles';
import { patchQuery, resetQueries, useQueries } from '../db/queryStore';
import { DbManagerContext, type DbManagerApi } from '../db/useDbManager';
import { useStudioStore } from '../studioStore';
import { openAdminTab, resetAdmin } from './adminStore';
import { EmbeddedSql } from './EmbeddedSql';

vi.mock('../../editor/CodeEditor', () => ({
    CodeEditor: ({ value }: { value: string }) => <div data-testid="editor">{value}</div>,
}));

const profileId = 'e'.padEnd(16, '0');
const manager = {
    available: true,
    engines: [],
    listMeta: async (_id: string, kind: string) => (kind === 'columns' ? [{ name: 'id' }] : []),
    setText: (id: string, text: string) => patchQuery(id, { text }),
    setBottom: vi.fn(),
    run: vi.fn(),
} as unknown as DbManagerApi;

beforeEach(() => {
    resetAdmin();
    resetQueries();
    localStorage.clear();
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

describe('the SQL section of a table', () => {
    it('runs in the table screen without adding a tab, against its database', async () => {
        const id = openAdminTab({
            kind: 'sql',
            title: 'teste',
            profileId,
            database: 'test',
            name: 'teste',
        });
        render(
            <DbManagerContext.Provider value={manager}>
                <EmbeddedSql id={id} />
            </DbManagerContext.Provider>,
        );
        expect(await screen.findByText('Run SQL query/queries on table test.teste:')).toBeTruthy();
        expect(screen.getByTestId('editor').textContent).toBe('SELECT * FROM `teste` WHERE 1;');
        const [query] = Object.values(useQueries.getState().tabs);
        expect(query).toMatchObject({ database: 'test', profileId });
        expect(useStudioStore.getState().order).not.toContain(query!.id);

        await screen.findByRole('list', { name: 'Columns' });
        fireEvent.click(screen.getByRole('button', { name: 'DELETE' }));
        expect(screen.getByTestId('editor').textContent).toBe('DELETE FROM `teste` WHERE 0;');
        fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
        fireEvent.click(screen.getByRole('button', { name: 'Get auto-saved query' }));
        expect(screen.getByTestId('editor').textContent).toBe('DELETE FROM `teste` WHERE 0;');
        expect(manager.run).not.toHaveBeenCalled();
    });
});
