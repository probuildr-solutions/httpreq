/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { CommandMap } from '../commands';
import { IconSettings } from '../icons';
import { Tooltip, UnstyledButton, cx } from '../kit';
import { useWorkbenchStore, type SidebarView } from '../store';
import { useViewAvailability, VIEWS } from './views';

const ITEM = cx(
    'grid size-9 place-items-center rounded-md text-dimmed',
    'hover:not-data-[disabled]:text-fg',
    'data-[active]:bg-chrome-pressed data-[active]:text-fg',
    'data-[disabled]:cursor-default data-[disabled]:opacity-45',
);

interface Props {
    /** The sidebar is showing, so the current view's item is lit. */
    sidebarShown: boolean;
    onSelect: (view: SidebarView) => void;
    settings?: CommandMap[string];
}

/** The strip of views at the window's left edge. It stays while the sidebar is hidden. */
export function ActivityBar({ sidebarShown, onSelect, settings }: Props) {
    const view = useWorkbenchStore((state) => state.sidebarView);
    const isAvailable = useViewAvailability();

    return (
        <nav
            className="flex w-12 flex-none flex-col items-center gap-2 py-1"
            aria-label="Sidebar views"
        >
            {VIEWS.map((item) => {
                const unavailable = !isAvailable(item);
                const active = !unavailable && sidebarShown && view === item.id;
                return (
                    <Tooltip
                        key={item.id}
                        label={unavailable ? `${item.label} (desktop app only)` : item.label}
                        position="right"
                    >
                        <UnstyledButton
                            className={ITEM}
                            data-active={active || undefined}
                            data-disabled={unavailable || undefined}
                            aria-label={
                                unavailable ? `${item.label}, desktop app only` : item.label
                            }
                            aria-pressed={active}
                            aria-disabled={unavailable || undefined}
                            onClick={() => {
                                if (!unavailable) onSelect(item.id);
                            }}
                        >
                            <item.icon size={22} strokeWidth={0.95} />
                        </UnstyledButton>
                    </Tooltip>
                );
            })}
            <div className="flex-1" />
            {settings && (
                <Tooltip label="Settings" position="right">
                    <UnstyledButton className={ITEM} aria-label="Settings" onClick={settings.run}>
                        <IconSettings size={22} strokeWidth={0.95} />
                    </UnstyledButton>
                </Tooltip>
            )}
        </nav>
    );
}
