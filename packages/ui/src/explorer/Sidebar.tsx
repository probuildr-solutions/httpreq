/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useEffect, useState } from 'react';
import { SIDEBAR_WIDTH_VAR } from '../AppShell';
import { useCapabilities } from '../capabilities';
import { ColumnResizeHandle } from '../ColumnResizeHandle';
import {
    clampSidebarWidth,
    DEFAULT_SIDEBAR_WIDTH,
    MAX_SIDEBAR_WIDTH,
    MIN_SIDEBAR_WIDTH,
    usePreferences,
} from '../preferences';
import { DbStudioPanel } from '../dbstudio/DbStudioPanel';
import { SshPanel } from '../ssh/SshPanel';
import { TunnelsPanel } from '../tunnels/TunnelsPanel';
import { DESKTOP_SIDEBAR_VIEWS, useWorkbenchStore } from '../store';
import { CollectionsExplorer } from './CollectionsExplorer';
import { ContainerSettingsDialog } from './ContainerSettingsDialog';
import { EnvironmentsPanel } from './EnvironmentsPanel';
import { HistoryPanel } from './HistoryPanel';
import { useViewAvailability, VIEWS } from './views';

interface Props {
    onClearHistory: () => void;
    onRemoveHistory: (entryIds: string[]) => Promise<void>;
    /** Closes the navigation drawer on small screens after something was opened. */
    onNavigate?: () => void;
}

/** The selected view, with a resize handle on the right edge. */
export function Sidebar({ onClearHistory, onRemoveHistory, onNavigate }: Props) {
    const view = useWorkbenchStore((state) => state.sidebarView);
    const setView = useWorkbenchStore((state) => state.setSidebarView);
    const capabilities = useCapabilities();
    const desktopViews = capabilities.ssh;
    const isAvailable = useViewAvailability();

    // A stored view from a desktop session must not leave the browser on an empty panel.
    useEffect(() => {
        const current = VIEWS.find((item) => item.id === view);
        if (current && DESKTOP_SIDEBAR_VIEWS.includes(view) && !isAvailable(current)) {
            setView('collections');
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- isAvailable only reads the two values below
    }, [desktopViews, capabilities.databaseStudio, setView, view]);
    const width = usePreferences((state) => state.sidebarWidth);
    const setWidth = usePreferences((state) => state.setSidebarWidth);
    const [settingsId, setSettingsId] = useState<string | null>(null);

    return (
        <div className="relative flex h-full min-h-0">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {view === 'collections' && (
                    <CollectionsExplorer onOpenSettings={setSettingsId} onOpened={onNavigate} />
                )}
                {view === 'environments' && <EnvironmentsPanel onOpened={onNavigate} />}
                {view === 'history' && (
                    <HistoryPanel
                        onClear={onClearHistory}
                        onRemove={onRemoveHistory}
                        onOpened={onNavigate}
                    />
                )}
                {view === 'ssh' && desktopViews && <SshPanel onOpened={onNavigate} />}
                {view === 'tunnels' && desktopViews && <TunnelsPanel />}
                {view === 'dbstudio' && desktopViews && capabilities.databaseStudio && (
                    <DbStudioPanel />
                )}
            </div>

            <ColumnResizeHandle
                label="Resize sidebar"
                edge="right"
                width={width}
                min={MIN_SIDEBAR_WIDTH}
                max={MAX_SIDEBAR_WIDTH}
                defaultWidth={DEFAULT_SIDEBAR_WIDTH}
                cssVariable={SIDEBAR_WIDTH_VAR}
                clamp={clampSidebarWidth}
                onCommit={setWidth}
            />
            <ContainerSettingsDialog nodeId={settingsId} onClose={() => setSettingsId(null)} />
        </div>
    );
}
