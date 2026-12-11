/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useCapabilities } from '../capabilities';
import {
    IconDatabase,
    IconFolders,
    IconHistory,
    IconRouter,
    IconServer,
    IconVariable,
} from '../icons';
import type { Icon } from '../icons';
import type { SidebarView } from '../store';

export interface ViewDefinition {
    id: SidebarView;
    label: string;
    icon: Icon;
    /** Only shown when the platform supports it; the browser sees it disabled instead. */
    desktopOnly?: boolean;
    /** Needs this capability on top of being the desktop app (the add-on's own bridge). */
    requires?: 'databaseStudio';
}

export const VIEWS: ViewDefinition[] = [
    { id: 'collections', label: 'Collections', icon: IconFolders },
    { id: 'environments', label: 'Environments', icon: IconVariable },
    { id: 'history', label: 'History', icon: IconHistory },
    { id: 'ssh', label: 'SSH', icon: IconServer, desktopOnly: true },
    { id: 'tunnels', label: 'Tunnels', icon: IconRouter, desktopOnly: true },
    {
        id: 'dbstudio',
        label: 'Database Studio',
        icon: IconDatabase,
        desktopOnly: true,
        requires: 'databaseStudio',
    },
];

/** Whether this platform can open a view. */
export const useViewAvailability = () => {
    const capabilities = useCapabilities();
    return (item: Pick<ViewDefinition, 'desktopOnly' | 'requires'>) =>
        (!item.desktopOnly || capabilities.ssh) && (!item.requires || capabilities[item.requires]);
};
