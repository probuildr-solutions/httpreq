/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect, useRef } from 'react';
import { SIDE_PANEL_WIDTH_VAR } from './AppShell';
import { CodeGenerationPanel } from './codegen/CodeGenerationPanel';
import { ColumnResizeHandle } from './ColumnResizeHandle';
import { TaskList } from './dbstudio/tasks/TaskCenter';
import { HistoryPanel } from './explorer/HistoryPanel';
import { IconMaximize, IconMinimize, IconX } from './icons';
import { ActionIcon, Text, Tooltip, UnstyledButton } from './kit';
import {
    clampSidePanelWidth,
    DEFAULT_SIDE_PANEL_WIDTH,
    MAX_SIDE_PANEL_WIDTH,
    MIN_SIDE_PANEL_WIDTH,
    usePreferences,
} from './preferences';
import { useSidePanel } from './sidePanelStore';
import { editableRequest, useWorkbenchStore } from './store';

const TABS = [
    { id: 'code', label: 'Code' },
    { id: 'history', label: 'History' },
] as const;

/** Database Studio has its own view of the panel. */
const STUDIO_TABS = [{ id: 'tasks', label: 'Background Tasks' }] as const;

interface Props {
    /** Database Studio is showing, so the panel lists its background tasks. */
    studioActive?: boolean;
    /** The active tab is a request, so there is something to generate code for. */
    requestActive: boolean;
    maximized: boolean;
    onToggleMaximized: () => void;
    onClose: () => void;
    onClearHistory: () => void;
    onRemoveHistory: (entryIds: string[]) => Promise<void>;
}

function ActiveCode() {
    const request = useWorkbenchStore((state) =>
        state.activeRequestId ? editableRequest(state, state.activeRequestId) : undefined,
    );
    const focusWanted = useSidePanel((state) => state.focusCode);
    const focused = useSidePanel((state) => state.codeFocused);
    const panel = useRef<HTMLDivElement>(null);

    // Arriving from the `</>` button, the keyboard lands on the language selector.
    useEffect(() => {
        if (!focusWanted) return;
        const frame = requestAnimationFrame(() => {
            panel.current?.querySelector<HTMLElement>('button')?.focus();
            focused();
        });
        return () => cancelAnimationFrame(frame);
    }, [focusWanted, focused]);

    return request ? (
        <div ref={panel} className="flex min-h-0 flex-1 flex-col">
            <CodeGenerationPanel request={request} className="p-2" fill />
        </div>
    ) : null;
}

/** The secondary side bar, at the right of the editor area. */
export function SidePanel({
    studioActive,
    requestActive,
    maximized,
    onToggleMaximized,
    onClose,
    onClearHistory,
    onRemoveHistory,
}: Props) {
    const chosen = useSidePanel((state) => state.tab);
    const tab = studioActive ? 'tasks' : chosen;
    const setTab = useSidePanel((state) => state.setTab);
    const width = usePreferences((state) => state.sidePanelWidth);
    const setWidth = usePreferences((state) => state.setSidePanelWidth);

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="flex h-[var(--hr-strip-height)] flex-none items-center gap-1 rounded-t-md bg-strip pr-1.5 shadow-[inset_0_-1px_0_var(--color-line)]">
                <div
                    className="flex h-full min-w-0 flex-1 items-stretch px-2"
                    role="tablist"
                    aria-label="Side panel"
                >
                    {(studioActive ? STUDIO_TABS : TABS).map((item) => (
                        <UnstyledButton
                            key={item.id}
                            role="tab"
                            aria-selected={tab === item.id}
                            data-active={tab === item.id || undefined}
                            className="hr-tab relative px-3 text-[13px] text-dimmed hover:text-fg aria-selected:text-fg"
                            onClick={() => item.id !== 'tasks' && setTab(item.id)}
                        >
                            {item.label}
                        </UnstyledButton>
                    ))}
                </div>
                <Tooltip label={maximized ? 'Restore panel' : 'Maximize panel'}>
                    <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label={maximized ? 'Restore side panel' : 'Maximize side panel'}
                        onClick={onToggleMaximized}
                    >
                        {maximized ? <IconMinimize size={15} /> : <IconMaximize size={15} />}
                    </ActionIcon>
                </Tooltip>
                <Tooltip label="Close panel">
                    <ActionIcon
                        variant="subtle"
                        color="gray"
                        aria-label="Close side panel"
                        onClick={onClose}
                    >
                        <IconX size={15} />
                    </ActionIcon>
                </Tooltip>
            </div>

            <div className="flex min-h-0 flex-1 flex-col overflow-auto" role="tabpanel">
                {tab === 'tasks' ? (
                    <TaskList />
                ) : tab === 'history' ? (
                    <HistoryPanel onClear={onClearHistory} onRemove={onRemoveHistory} />
                ) : requestActive ? (
                    <ActiveCode />
                ) : (
                    <Text size="xs" className="p-3 text-dimmed">
                        Open a request to see it as code.
                    </Text>
                )}
            </div>

            {!maximized && (
                <ColumnResizeHandle
                    label="Resize side panel"
                    edge="left"
                    width={width}
                    min={MIN_SIDE_PANEL_WIDTH}
                    max={MAX_SIDE_PANEL_WIDTH}
                    defaultWidth={DEFAULT_SIDE_PANEL_WIDTH}
                    cssVariable={SIDE_PANEL_WIDTH_VAR}
                    clamp={clampSidePanelWidth}
                    onCommit={setWidth}
                />
            )}
        </div>
    );
}
