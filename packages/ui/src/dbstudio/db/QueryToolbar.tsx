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
import { Button, OverflowRow, Tooltip, type OverflowEntry } from '../../kit';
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
	/** Buttons at the start of the same row, set off from the actions by a divider. */
	leading?: ToolbarButton[];
}

/** A plain button of the row that is not one of `toolbarActions` (Clear, Format, a statement template). */
export interface ToolbarButton {
	id: string;
	label: string;
	disabled?: boolean;
	onClick: () => void;
}

/**
 * The bar under the SQL box, holding the actions of `toolbarActions`. Go, Run current and Stop are
 * always present and only switch between enabled and disabled, so starting a query never changes
 * the bar's width and nothing beside or above it moves. What does not fit a narrow pane moves into
 * a "More actions" menu instead of scrolling.
 */
export function QueryToolbar({ state, note, noFile, onAction, leading = [] }: QueryToolbarProps) {
	const actions = toolbarActions(state).filter((action) => !(noFile && action.id === 'save'));
	const entries: OverflowEntry[] = [
		...leading.map((button) => ({
			id: `lead-${button.id}`,
			label: button.label,
			disabled: button.disabled,
			onSelect: button.onClick,
			node: (
				<Button
					size="compact-sm"
					variant="light"
					disabled={button.disabled}
					onClick={button.onClick}
				>
					{button.label}
				</Button>
			),
		})),
		...actions.map((action, index) => ({
			id: action.id,
			label: action.label,
			icon: ICON[action.id],
			disabled: action.disabled,
			onSelect: () => onAction(action.id),
			// A divider where the group changes, and between the leading buttons and the actions.
			divider: index === 0 ? leading.length > 0 : actions[index - 1]!.group !== action.group,
			node: (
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
			),
		})),
	];
	return (
		<OverflowRow
			role="toolbar"
			aria-label="Query"
			className="box-border h-9 border-t border-line bg-chrome px-2"
			entries={entries}
			note={note || undefined}
		/>
	);
}
