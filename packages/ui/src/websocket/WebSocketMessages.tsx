/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { IconSend } from '../icons';
import { WEBSOCKET_PAYLOAD_TYPES, type WebSocketPayloadType } from '@httpreq/shared';
import { emptySocket, useConnectionsStore } from '../connections';
import { CodeEditor } from '../editor/CodeEditor';
import { Button, SegmentedControl, Textarea } from '../kit';
import { useWorkbenchStore } from '../store';
import { MessageList } from './MessageList';
import { useWebSocketApi } from './useWebSockets';

/** Monaco language for the composer, so JSON and XML get highlighting and folding. */
const LANGUAGE: Record<WebSocketPayloadType, string> = {
	text: 'plaintext',
	json: 'json',
	xml: 'xml',
	binary: 'plaintext',
};

const PLACEHOLDER: Record<WebSocketPayloadType, string> = {
	text: 'Message text',
	json: '{ "type": "ping" }',
	xml: '<message />',
	binary: 'Hexadecimal bytes, e.g. 48 65 6c 6c 6f',
};

/**
 * What the response panel shows for a WebSocket request: the message log, with the composer under
 * it so that a message is written next to where its reply arrives.
 */
export function WebSocketMessages({ requestId }: { requestId: string }) {
	const request = useWorkbenchStore((state) =>
		state.workspace.websocketRequests.find((item) => item.id === requestId),
	);
	const patch = useWorkbenchStore((state) => state.editWebSocketRequest);
	// Read here, so a new message re-renders only this panel.
	const socket = useConnectionsStore((state) => state.sockets[requestId]) ?? emptySocket();
	const api = useWebSocketApi();

	if (!request) return null;

	const connected = socket.status === 'connected';
	const send = () => api.send(request, request.draftPayloadType, request.draftMessage);
	const setDraft = (draftMessage: string) => patch(requestId, { draftMessage });

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="min-h-0 flex-1">
				<MessageList
					messages={socket.messages}
					status={socket.status}
					onClear={() => api.clear(requestId)}
				/>
			</div>
			<div className="flex flex-none flex-col gap-2 border-t border-line px-2.5 py-2">
				<div className="flex flex-wrap items-center gap-2">
					<SegmentedControl
						size="xs"
						value={request.draftPayloadType}
						onChange={(value) =>
							patch(requestId, { draftPayloadType: value as WebSocketPayloadType })
						}
						data={WEBSOCKET_PAYLOAD_TYPES.map((type) => ({
							value: type,
							label: type.toUpperCase(),
						}))}
						aria-label="Payload type"
					/>
					<Button
						className="ml-auto"
						size="xs"
						leftSection={<IconSend size={15} />}
						disabled={!connected || !request.draftMessage}
						onClick={send}
					>
						Send
					</Button>
				</div>
				{request.draftPayloadType === 'text' || request.draftPayloadType === 'binary' ? (
					<Textarea
						autosize
						minRows={3}
						maxRows={10}
						aria-label="Message to send"
						placeholder={PLACEHOLDER[request.draftPayloadType]}
						value={request.draftMessage}
						onChange={(event) => setDraft(event.currentTarget.value)}
						onKeyDown={(event) => {
							// Ctrl/Cmd+Enter sends, so Enter can still add a line to the message.
							if (
								event.key === 'Enter' &&
								(event.metaKey || event.ctrlKey) &&
								connected
							) {
								event.preventDefault();
								send();
							}
						}}
					/>
				) : (
					// One editor for JSON and XML: switching format changes its language, not the editor.
					<CodeEditor
						// Monaco sizes itself to its frame, so the frame needs a definite height and must be
						// allowed to shrink horizontally; an auto-sized frame is what squeezed it.
						className="h-[180px] w-full min-w-0 flex-none"
						value={request.draftMessage}
						onChange={setDraft}
						language={LANGUAGE[request.draftPayloadType]}
						ariaLabel="Message to send"
					/>
				)}
			</div>
		</div>
	);
}
