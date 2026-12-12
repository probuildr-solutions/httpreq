/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProfiles, type ConnectionProfile } from '../db/profiles';
import { DbManagerContext, type DbManagerApi } from '../db/useDbManager';
import { DbStudioContext, type DbStudioApi } from '../useDbStudio';
import { ImportDialog } from './TransferDialogs';

const profile: ConnectionProfile = {
	id: 'a'.padEnd(16, '0'),
	name: 'Local',
	settings: { engine: 'mysql', host: 'localhost', port: 3306, tls: { mode: 'prefer' } },
	group: '',
	favorite: false,
	lastUsed: null,
};

const startScriptTask = vi.fn(async () => ({ started: true }));
const manager = {
	available: true,
	connect: vi.fn(async () => true),
	listMeta: vi.fn(async () => []),
	db: { startScriptTask },
} as unknown as DbManagerApi;

const pickFile = vi.fn(async () => ({ token: 't', name: 'dump.sql', size: 10 }));
const studio = { pickFile } as unknown as DbStudioApi;

beforeEach(() => {
	useProfiles.setState({ profiles: [profile] });
	vi.clearAllMocks();
});
afterEach(cleanup);

const renderDialog = (props: Partial<Parameters<typeof ImportDialog>[0]> = {}) =>
	render(
		<DbStudioContext.Provider value={studio}>
			<DbManagerContext.Provider value={manager}>
				<ImportDialog profileId={profile.id} {...props} />
			</DbManagerContext.Provider>
		</DbStudioContext.Provider>,
	);

const fileType = () => screen.getByRole('combobox', { name: 'File type' });
const startButton = () => screen.getByRole('button', { name: 'Start import' }) as HTMLButtonElement;

describe('ImportDialog', () => {
	it('opens without asking for a file, set to SQL when asked for SQL', () => {
		renderDialog({ format: 'sql' });
		expect(pickFile).not.toHaveBeenCalled();
		expect(fileType().textContent).toContain('SQL (.sql script)');
		expect(screen.getByRole('combobox', { name: 'Commit' })).toBeTruthy();
		expect(screen.queryByRole('combobox', { name: 'Table' })).toBeNull();
		expect(startButton().disabled).toBe(true);
	});

	it('offers SQL among the file types and starts on rows otherwise', async () => {
		renderDialog();
		expect(fileType().textContent).toContain('CSV');
		fireEvent.click(fileType());
		expect(await screen.findByRole('option', { name: 'SQL (.sql script)' })).toBeTruthy();
	});

	it('opens the file picker from the file field as well as from Choose', async () => {
		renderDialog();
		fireEvent.click(screen.getByRole('button', { name: 'No file chosen' }));
		expect(await screen.findByRole('button', { name: /dump\.sql/ })).toBeTruthy();
		fireEvent.click(screen.getByRole('button', { name: 'Choose…' }));
		expect(pickFile).toHaveBeenCalledTimes(2);
	});

	it('switches to SQL for a chosen .sql file and runs it', async () => {
		renderDialog({ database: 'shop' });
		fireEvent.click(screen.getByRole('button', { name: 'Choose…' }));
		await waitFor(() => expect(startButton().disabled).toBe(false));
		expect(fileType().textContent).toContain('SQL (.sql script)');
		fireEvent.click(startButton());
		await waitFor(() =>
			expect(startScriptTask).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionId: profile.id,
					fileToken: 't',
					dialect: 'mysql',
					database: 'shop',
					onError: 'stop',
					transaction: 'batch',
				}),
			),
		);
	});
});
