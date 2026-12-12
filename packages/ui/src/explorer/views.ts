/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useCapabilities } from '../capabilities';
import { IconApiStudio, IconDatabase, IconServer } from '../icons';
import type { Icon } from '../icons';
import type { SidebarView } from '../store';

export interface ViewDefinition {
	id: SidebarView;
	/** The views this entry holds as sections; the entry is lit for any of them. */
	members: SidebarView[];
	label: string;
	icon: Icon;
	/** Only shown when the platform supports it; the browser sees it disabled instead. */
	desktopOnly?: boolean;
	/** Needs this capability on top of being the desktop app (the add-on's own bridge). */
	requires?: 'databaseStudio';
}

export const VIEWS: ViewDefinition[] = [
	{
		id: 'collections',
		members: ['collections', 'environments'],
		label: 'API Requests Studio',
		icon: IconApiStudio,
	},
	{
		id: 'ssh',
		members: ['ssh', 'tunnels'],
		label: 'SSH Studio',
		icon: IconServer,
		desktopOnly: true,
	},
	{
		id: 'dbstudio',
		members: ['dbstudio'],
		label: 'Database Studio',
		icon: IconDatabase,
		desktopOnly: true,
		requires: 'databaseStudio',
	},
];

/** The sections an entry with more than one member switches between. */
export const SECTION_LABELS: Partial<Record<SidebarView, string>> = {
	collections: 'Collections',
	environments: 'Environments',
	ssh: 'SSH',
	tunnels: 'Tunnels',
};

/** Whether this platform can open a view. */
export const useViewAvailability = () => {
	const capabilities = useCapabilities();
	return (item: Pick<ViewDefinition, 'desktopOnly' | 'requires'>) =>
		(!item.desktopOnly || capabilities.ssh) && (!item.requires || capabilities[item.requires]);
};
