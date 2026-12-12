/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { ReactNode } from 'react';
import { cx } from './kit';

interface PaneHeaderProps {
	children: ReactNode;
	/** `bottom` puts the rule above the strip, for a header that sits under its content. */
	position?: 'top' | 'bottom';
	'aria-label'?: string;
}

/**
 * The heading strip a pane's title and controls sit in: one height, one rule, one set of
 * paddings, so that panes such as the WebSocket message log line up with the other panels.
 */
export function PaneHeader({ children, position = 'top', ...rest }: PaneHeaderProps) {
	return (
		<div
			className={cx(
				'flex min-h-[38px] flex-none items-center justify-between gap-2 px-2.5',
				position === 'top' ? 'border-b border-line' : 'border-t border-line',
			)}
			{...rest}
		>
			{children}
		</div>
	);
}
