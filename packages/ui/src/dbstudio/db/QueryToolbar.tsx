/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import {
    IconArrowBackUp,
    IconCheck,
    IconDeviceFloppy,
    IconDownload,
    IconPlayerPlay,
    IconPlayerStop,
    IconPlayerTrackNext,
    IconRoute,
    IconTransactionBitcoin,
} from '../../icons';
import type { ReactNode } from 'react';
import { Button, Tooltip } from '../../kit';
import { toolbarActions, type ToolbarActionId, type ToolbarState } from './toolbarActions';

const ICON: Record<ToolbarActionId, ReactNode> = {
    run: <IconPlayerPlay size={13} />,
    runAll: <IconPlayerTrackNext size={13} />,
    stop: <IconPlayerStop size={13} />,
    explain: <IconRoute size={13} />,
    save: <IconDeviceFloppy size={13} />,
    export: <IconDownload size={13} />,
    begin: <IconTransactionBitcoin size={13} />,
    commit: <IconCheck size={13} />,
    rollback: <IconArrowBackUp size={13} />,
};

export interface QueryToolbarProps {
    state: ToolbarState;
    /** Shown at the right: "Not connected · connects when you run". */
    note: string;
    /** For a box inside a screen, which has no tab to save to a file. */
    noFile?: boolean;
    onAction: (id: ToolbarActionId) => void;
}

/**
 * The bar under the SQL box, holding the actions of `toolbarActions`. Go, Run current and Stop are
 * always present and only switch between enabled and disabled, so starting a query never changes
 * the bar's width and nothing beside or above it moves.
 */
export function QueryToolbar({ state, note, noFile, onAction }: QueryToolbarProps) {
    const actions = toolbarActions(state).filter((action) => !(noFile && action.id === 'save'));
    return (
        <div
            role="toolbar"
            aria-label="Query"
            className="box-border flex h-9 flex-none items-center gap-1.5 overflow-x-auto overflow-y-hidden border-t border-line bg-chrome px-2 whitespace-nowrap"
        >
            {actions.map((action, index) => (
                <ToolbarItem
                    key={action.id}
                    // A divider where the group changes.
                    divider={index > 0 && actions[index - 1]!.group !== action.group}
                >
                    <Tooltip label={action.tooltip}>
                        <Button
                            size="compact-sm"
                            variant={action.variant}
                            color={action.color}
                            leftSection={ICON[action.id]}
                            disabled={action.disabled}
                            data-action={action.id}
                            onClick={() => onAction(action.id)}
                        >
                            {action.label}
                        </Button>
                    </Tooltip>
                </ToolbarItem>
            ))}
            <span className="ml-auto flex-none text-xs text-dimmed">{note}</span>
        </div>
    );
}

function ToolbarItem({ divider, children }: { divider: boolean; children: ReactNode }) {
    return (
        <>
            {divider && <span aria-hidden className="mx-0.5 h-4 w-px flex-none bg-line" />}
            {children}
        </>
    );
}
