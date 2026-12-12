/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import {
	IconAlertTriangle,
	IconCopy,
	IconCopyPlus,
	IconDeviceFloppy,
	IconDots,
	IconFilter,
	IconListTree,
	IconLock,
	IconSettings,
	IconPlugConnected,
	IconRefresh,
} from '../icons';
import { useCallback, useMemo, useState } from 'react';
import { resolveInheritedAuth } from '@httpreq/api-client';
import { getAncestors, paramsFromUrl, urlWithParams } from '@httpreq/workspace';
import {
	type AuthConfig,
	type KeyValueItem,
	type WebSocketRequest,
	type WebSocketStatus,
} from '@httpreq/shared';
import { AuthorizationPanel } from '../auth/AuthorizationPanel';
import { useCapabilities } from '../capabilities';
import { emptySocket, useConnectionsStore } from '../connections';
import { Breadcrumb } from '../editor/Breadcrumb';
import { KeyValueTable } from '../editor/KeyValueTable';
import { Count } from '../editor/TabMarks';
import { countEnabled, DOT } from '../editor/tabSummary';
import { VariableInput } from '../editor/VariableInput';
import { ScrollableTabsList } from '../ScrollableTabsList';
import { useWorkbenchStore } from '../store';
import { useWebSocketApi } from './useWebSockets';
import {
	ActionIcon,
	Alert,
	Button,
	Menu,
	NumberInput,
	Stack,
	Switch,
	Tabs,
	TagsInput,
	Tooltip,
	VisuallyHidden,
	cx,
} from '../kit';

const STATUS_LABEL: Record<WebSocketStatus, string> = {
	disconnected: 'Disconnected',
	connecting: 'Connecting…',
	connected: 'Connected',
	disconnecting: 'Disconnecting…',
	error: 'Error',
};

interface Props {
	requestId: string;
	/** Files a request that is in no collection yet (via Save as); otherwise writes it to disk. */
	onSave?: () => void;
	/** Saves under a new name or in another collection or folder. */
	onSaveAs?: () => void;
	shortcuts?: { save?: string; saveAs?: string };
}

/**
 * The WebSocket request editor: connection controls and the same params/headers/auth surface as an
 * HTTP request. Its message log and composer are in the response panel (WebSocketMessages).
 *
 * Unlike HTTP requests, edits here are committed to the workspace immediately (as environments
 * are), so a socket request has no unsaved state to lose when its tab closes. Saving is about
 * where it lives: Save files a draft socket into a collection, Save as copies it elsewhere.
 */
export function WebSocketEditor({ requestId, onSave, onSaveAs, shortcuts = {} }: Props) {
	const workspace = useWorkbenchStore((state) => state.workspace);
	const edit = useWorkbenchStore((state) => state.editWebSocketRequest);
	const renameNode = useWorkbenchStore((state) => state.renameNode);
	const revealNode = useWorkbenchStore((state) => state.revealNode);
	const duplicateNode = useWorkbenchStore((state) => state.duplicateNode);
	const request = workspace.websocketRequests.find((item) => item.id === requestId);
	const socket = useConnectionsStore((state) => state.sockets[requestId]) ?? emptySocket();
	const api = useWebSocketApi();
	const capabilities = useCapabilities();
	const [tab, setTab] = useState<string | null>('params');

	const path = useMemo(() => getAncestors(workspace, requestId), [workspace, requestId]);
	const inherited = useMemo(
		() => resolveInheritedAuth(workspace, request?.parentId ?? null),
		[workspace, request?.parentId],
	);

	const patch = useCallback(
		(changes: Partial<WebSocketRequest>) => edit(requestId, changes),
		[edit, requestId],
	);

	if (!request) return null;

	const { status } = socket;
	const busy = status === 'connecting' || status === 'disconnecting';
	const connected = status === 'connected';

	const onUrlChange = (url: string) => patch({ url, params: paramsFromUrl(url, request.params) });
	const onParamsChange = (params: KeyValueItem[]) =>
		patch({ params, url: urlWithParams(request.url, params) });

	// Edits are committed as they are made, so a socket in a collection is always saved.
	const filed = request.parentId !== null;
	const saveTitle = filed
		? 'Saved — WebSocket changes are saved as you make them'
		: `Save to a collection${shortcuts.save ? ` (${shortcuts.save})` : ''}`;

	const reconnect = () => void api.reconnect(request);

	return (
		// The same container and bar as an HTTP request (see UrlBar), so switching between the two
		// kinds of tab does not move the controls.
		<div className="@container/request-editor flex min-h-0 min-w-0 flex-1 flex-col">
			<Breadcrumb
				path={path}
				name={request.name}
				onSelect={revealNode}
				onRename={(name) => renameNode(requestId, name)}
			/>
			<div className="flex items-center gap-1.5 px-2.5 pt-1.5 pb-2 @max-[420px]/request-editor:flex-wrap">
				<div className="flex h-8 min-w-0 flex-1 rounded-sm border border-line bg-field focus-within:border-primary @max-[420px]/request-editor:basis-full">
					<span
						aria-hidden
						className="flex flex-[0_0_74px] items-center border-r border-line px-2.5 text-[12px] font-semibold text-primary-text @max-[380px]/request-editor:flex-[0_0_64px]"
					>
						WS
					</span>
					<VariableInput
						className="flex-1 self-center focus-within:shadow-none!"
						variant="cell"
						value={request.url}
						onChange={onUrlChange}
						completion
						placeholder="wss://example.com/socket"
						aria-label="WebSocket URL"
						onKeyDown={(event) => {
							if (event.key === 'Enter' && !connected && !busy)
								void api.connect(request);
						}}
					/>
				</div>
				{/* The tab already shows the status; this announces it to screen readers. */}
				<VisuallyHidden aria-live="polite">{STATUS_LABEL[status]}</VisuallyHidden>

				{connected && (
					<Tooltip label="Reconnect">
						<ActionIcon
							variant="default"
							size={30}
							aria-label="Reconnect"
							onClick={reconnect}
							className="flex-none @max-[560px]/request-editor:hidden"
						>
							<IconRefresh size={15} />
						</ActionIcon>
					</Tooltip>
				)}

				{onSave && (
					<Tooltip label={saveTitle}>
						<Button
							variant="default"
							leftSection={<IconDeviceFloppy size={15} />}
							data-state={filed ? 'saved' : 'modified'}
							aria-keyshortcuts={shortcuts.save}
							onClick={onSave}
							className={cx(
								'h-8 flex-none @max-[560px]/request-editor:hidden',
								filed && 'text-dimmed',
							)}
						>
							{filed ? 'Saved' : 'Save'}
						</Button>
					</Tooltip>
				)}

				{connected || busy ? (
					<Button
						color="red"
						variant="light"
						onClick={() => api.disconnect(requestId)}
						className="h-8 flex-none @max-[420px]/request-editor:flex-1"
					>
						{status === 'connecting' ? 'Cancel' : 'Disconnect'}
					</Button>
				) : (
					<Button
						rightSection={<IconPlugConnected size={14} />}
						disabled={!request.url.trim()}
						onClick={() => void api.connect(request)}
						className="h-8 flex-none @max-[420px]/request-editor:flex-1"
					>
						Connect
					</Button>
				)}

				<Menu position="bottom-end" width={220}>
					<Menu.Target>
						<ActionIcon
							variant="default"
							size={30}
							aria-label="More WebSocket actions"
							className="hidden flex-none @max-[560px]/request-editor:flex"
						>
							<IconDots size={16} />
						</ActionIcon>
					</Menu.Target>
					<Menu.Dropdown>
						{onSave && (
							<Menu.Item
								leftSection={<IconDeviceFloppy size={15} />}
								rightSection={shortcuts.save}
								onClick={onSave}
							>
								{filed ? 'Saved' : 'Save'}
							</Menu.Item>
						)}
						{onSaveAs && (
							<Menu.Item
								leftSection={<IconCopyPlus size={15} />}
								rightSection={shortcuts.saveAs}
								onClick={onSaveAs}
							>
								Save as…
							</Menu.Item>
						)}
						{connected && (
							<Menu.Item leftSection={<IconRefresh size={15} />} onClick={reconnect}>
								Reconnect
							</Menu.Item>
						)}
						<Menu.Item
							leftSection={<IconCopy size={15} />}
							onClick={() => duplicateNode(requestId)}
						>
							Duplicate request
						</Menu.Item>
					</Menu.Dropdown>
				</Menu>
			</div>

			{socket.error && (
				<Alert
					color="red"
					variant="light"
					icon={<IconAlertTriangle size={16} />}
					title="Connection problem"
				>
					{socket.error}
				</Alert>
			)}

			<Tabs value={tab} onChange={setTab} className="min-h-0 flex-1 border-t border-line">
				<div className="flex h-[var(--hr-strip-height)] min-w-0 flex-none items-stretch bg-strip shadow-[inset_0_-1px_0_var(--color-line)]">
					<ScrollableTabsList
						active={tab}
						aria-label="WebSocket request"
						frameClassName="flex-1! px-0 shadow-none"
						className="px-2"
					>
						<Tabs.Tab editor value="params">
							<IconFilter size={14} aria-hidden />
							Params <Count value={countEnabled(request.params)} />
						</Tabs.Tab>
						<Tabs.Tab editor value="headers">
							<IconListTree size={14} aria-hidden />
							Headers <Count value={countEnabled(request.headers)} />
						</Tabs.Tab>
						<Tabs.Tab editor value="authorization">
							<IconLock size={14} aria-hidden />
							Authorization{' '}
							{request.auth.type !== 'none' && request.auth.type !== 'inherit' && (
								<span className={DOT} aria-label="configured" />
							)}
						</Tabs.Tab>
						<Tabs.Tab editor value="settings">
							<IconSettings size={14} aria-hidden />
							Settings
						</Tabs.Tab>
					</ScrollableTabsList>
				</div>

				<div className="min-h-0 flex-1 overflow-auto p-2.5">
					<Tabs.Panel value="params">
						<KeyValueTable
							items={request.params}
							onChange={onParamsChange}
							label="Query parameters"
							keyPlaceholder="Parameter"
							allowSecret
						/>
					</Tabs.Panel>

					<Tabs.Panel value="headers">
						<Stack gap="xs">
							{!capabilities.webSocketHeaders && (
								<Alert
									color="yellow"
									variant="light"
									icon={<IconAlertTriangle size={16} />}
								>
									Browsers cannot send handshake headers. These are kept with the
									request and are sent by the HttpReq desktop app; in the browser,
									use a query parameter or a subprotocol instead.
								</Alert>
							)}
							<KeyValueTable
								items={request.headers}
								onChange={(headers) => patch({ headers })}
								label="Handshake headers"
								keyPlaceholder="Header"
								allowSecret
							/>
							<TagsInput
								label="Subprotocols"
								description="Offered as Sec-WebSocket-Protocol during the handshake."
								placeholder="Add a subprotocol"
								value={request.subprotocols}
								onChange={(subprotocols) => patch({ subprotocols })}
							/>
						</Stack>
					</Tabs.Panel>

					<Tabs.Panel value="authorization">
						<AuthorizationPanel
							auth={request.auth}
							onChange={(auth: AuthConfig) => patch({ auth })}
							inherited={inherited}
							canInherit={request.parentId !== null}
							owner="WebSocket request"
						/>
					</Tabs.Panel>

					<Tabs.Panel value="settings">
						<Stack gap="md" className="max-w-[520px]">
							<NumberInput
								label="Handshake timeout"
								description="Milliseconds to wait for the server to accept the connection. 0 waits indefinitely."
								min={0}
								step={1000}
								value={request.settings.handshakeTimeoutMs}
								onChange={(value) =>
									patch({
										settings: {
											...request.settings,
											handshakeTimeoutMs:
												typeof value === 'number' ? value : 0,
										},
									})
								}
							/>
							<Switch
								label="Verify TLS certificate"
								description={
									capabilities.desktop
										? 'Turn off only for a server with a self-signed certificate you trust.'
										: 'Controlled by the browser; this setting applies in the desktop app.'
								}
								disabled={!capabilities.desktop}
								checked={request.settings.verifyTls}
								onChange={(event) =>
									patch({
										settings: {
											...request.settings,
											verifyTls: event.currentTarget.checked,
										},
									})
								}
							/>
							<Switch
								label="Reconnect automatically"
								description="Reconnects after an unclean close, such as a dropped network."
								checked={request.settings.autoReconnect}
								onChange={(event) =>
									patch({
										settings: {
											...request.settings,
											autoReconnect: event.currentTarget.checked,
										},
									})
								}
							/>
							<NumberInput
								label="Reconnect delay"
								description="Milliseconds between reconnect attempts."
								min={250}
								step={250}
								disabled={!request.settings.autoReconnect}
								value={request.settings.reconnectDelayMs}
								onChange={(value) =>
									patch({
										settings: {
											...request.settings,
											reconnectDelayMs:
												typeof value === 'number' ? value : 2000,
										},
									})
								}
							/>
							<NumberInput
								label="Message history limit"
								description="Oldest messages are dropped once the log reaches this many."
								min={10}
								max={10_000}
								step={50}
								value={request.settings.messageLimit}
								onChange={(value) =>
									patch({
										settings: {
											...request.settings,
											messageLimit: typeof value === 'number' ? value : 500,
										},
									})
								}
							/>
						</Stack>
					</Tabs.Panel>
				</div>
			</Tabs>
		</div>
	);
}
