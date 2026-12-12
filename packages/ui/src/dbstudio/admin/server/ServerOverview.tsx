/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useState } from 'react';
import { CLOUD_LABEL, readQuery } from '@httpreq/db-admin';
import { Alert, Badge, Button, Loader, Text } from '../../../kit';
import { useProfiles } from '../../db/profiles';
import { useLive } from '../../db/queryStore';
import type { SectionProps } from './sections';
import { textOf, useServerContext, useServerRows } from './useServerRows';

/**
 * Writes a duration the way an administrator reads uptime.
 *
 * @param seconds - Whole seconds since the server started.
 * @returns `3d 4h 12m`, `4h 12m` or `12m`: the largest units that are non-zero, down to minutes.
 */
const formatUptime = (seconds: number): string => {
	const days = Math.floor(seconds / 86400);
	const hours = Math.floor((seconds % 86400) / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	if (days > 0) return `${days}d ${hours}h ${minutes}m`;
	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m`;
};

/**
 * One titled group of label/value pairs.
 *
 * @param props.title - The card heading.
 * @param props.rows - `[label, value]` pairs. A pair whose value is `undefined` or empty is not
 *   drawn, so a server that does not report a setting leaves no blank line.
 */
function Card({ title, rows }: { title: string; rows: Array<[string, string | undefined]> }) {
	const shown = rows.filter(([, value]) => value !== undefined && value !== '');
	return (
		<section className="min-w-72 flex-1 rounded-sm border border-line bg-chrome">
			<h3 className="m-0 border-b border-line px-3 py-1.5 text-sm font-semibold">{title}</h3>
			<dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 px-3 py-2 text-xs">
				{shown.map(([label, value]) => (
					<div key={label} className="contents">
						<dt className="text-dimmed">{label}</dt>
						<dd className="m-0 min-w-0 break-words select-text">{value}</dd>
					</div>
				))}
			</dl>
		</section>
	);
}

/**
 * What the connected server is: its product and version, the account and connection this session
 * uses, and how the server is configured. Everything is read from the server when the screen opens
 * (and again on Refresh), so it is always the live answer and never a saved one.
 *
 * Failure modes: a permission error (`denied`) is shown as a yellow notice because on a managed
 * service it is the expected answer; any other error is shown as-is so it can be diagnosed.
 * Encryption comes from the live connection status, not from a query, because the driver knows
 * whether TLS was negotiated and the server only reports it through optional views.
 *
 * @param props.profileId - The saved connection to describe. It must be connected.
 * @param props.engine - `mysql` or `postgresql`; selects the `serverInfo` query.
 */
export function ServerOverview({ profileId, engine }: Pick<SectionProps, 'profileId' | 'engine'>) {
	const [version, setVersion] = useState(0);
	const provider = useServerContext(profileId)?.provider ?? 'self-managed';
	const profile = useProfiles((state) => state.profiles.find((p) => p.id === profileId));
	const server = useLive((state) => state.status[profileId]?.server);
	const data = useServerRows(profileId, readQuery(engine, 'serverInfo'), version);

	if (data.state === 'loading' || data.state === 'idle') {
		return (
			<div className="flex items-center gap-2 p-3">
				<Loader size="xs" />
				<Text size="sm" className="text-dimmed">
					Reading server information…
				</Text>
			</div>
		);
	}
	if (data.state !== 'ready') {
		return (
			<Alert color={data.state === 'denied' ? 'yellow' : 'red'} className="m-3">
				{data.state === 'denied' ? 'This account may not read server details: ' : ''}
				{data.message}
			</Alert>
		);
	}
	const row = data.rows[0];
	const get = (name: string) => (row ? textOf(data.columns, row, name) : '');
	const uptime = Number(get('uptime'));
	const host = profile?.settings.host;
	const port = profile?.settings.port;
	const secure = server?.secure;

	return (
		<div className="flex flex-wrap gap-3 overflow-auto p-3" data-testid="server-overview">
			<Card
				title="Database server"
				rows={[
					[
						'Server',
						host ? `${host} via TCP/IP${port ? ` (port ${port})` : ''}` : undefined,
					],
					['Server type', server?.product],
					[
						'Server version',
						`${get('version')}${get('version_text') ? ` - ${get('version_text')}` : ''}`,
					],
					['Protocol version', get('protocol')],
					['User', get('user') || server?.user],
					['Current database', get('database')],
					['Server charset', get('charset')],
					['Server collation', get('collation')],
					[
						'Connection',
						secure === undefined
							? undefined
							: secure
								? 'Encrypted (TLS)'
								: 'SSL is not being used',
					],
				]}
			/>
			<Card
				title="Server environment"
				rows={[
					['Host name', get('hostname')],
					['Hosting', CLOUD_LABEL[provider]],
					['Operating system', [get('os'), get('machine')].filter(Boolean).join(' ')],
					['Data directory', get('data_directory')],
					['Time zone', get('time_zone')],
					[
						'Uptime',
						Number.isFinite(uptime) && get('uptime') ? formatUptime(uptime) : undefined,
					],
					['SQL mode', get('sql_mode')],
					['Connection id', server?.connectionId],
				]}
			/>
			<div className="flex w-full items-center gap-2">
				<Badge size="sm" color={secure ? 'teal' : 'yellow'}>
					{secure ? 'Encrypted' : 'Not encrypted'}
				</Badge>
				<Button size="xs" variant="subtle" onClick={() => setVersion((v) => v + 1)}>
					Refresh
				</Button>
			</div>
		</div>
	);
}
