/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { useState, type ReactNode } from 'react';
import { IconMaximize, IconMinimize, IconSliders } from './icons';
import { ActionIcon, CloseButton, Group, Modal, type ModalRootProps } from './kit';

export interface AppModalProps extends Omit<ModalRootProps, 'children' | 'maximized'> {
	title: ReactNode;
	/** The picture beside the title; sliders when none is given. */
	icon?: ReactNode;
	/** The body: the message, content or form fields. It scrolls when the dialog is taller than the window. */
	children?: ReactNode;
	/**
	 * The action buttons (Cancel, Save, Delete…), right-aligned in a footer pinned below the body,
	 * so a long form never scrolls its actions out of view.
	 */
	footer?: ReactNode;
	/** Secondary actions at the left end of the footer, such as “Test connection”. */
	footerStart?: ReactNode;
	withCloseButton?: boolean;
}

/**
 * Every dialog in the app, drawn as a window: a title bar with an icon, the title and the window
 * controls, a scrolling body and a footer of actions, all on one surface and divided by rules.
 * Use this instead of a bare `Modal` so popups stay consistent. Only the body scrolls.
 */
export function AppModal({
	title,
	icon,
	children,
	footer,
	footerStart,
	withCloseButton = true,
	onClose,
	...props
}: AppModalProps) {
	const [maximized, setMaximized] = useState(false);
	// A small dialog is a question; there is nothing to make larger.
	const maximizable = props.size !== 'sm';
	return (
		<Modal {...props} maximized={maximized} onClose={onClose}>
			{/* Title bar, body and footer share one gutter, the same on both sides. */}
			<header className="flex h-11 flex-none items-center gap-1 border-b border-line px-4">
				<span aria-hidden className="mr-1.5 flex flex-none text-dimmed">
					{icon ?? <IconSliders size={14} />}
				</span>
				<h2 className="m-0 min-w-0 flex-1 truncate text-[13px] font-normal">{title}</h2>
				{maximizable && (
					<ActionIcon
						size={24}
						variant="subtle"
						data-window-control
						aria-label={maximized ? 'Restore size' : 'Maximize'}
						onClick={() => setMaximized((value) => !value)}
					>
						{maximized ? <IconMinimize size={15} /> : <IconMaximize size={15} />}
					</ActionIcon>
				)}
				{withCloseButton && <CloseButton size={24} onClick={onClose} />}
			</header>
			<div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
			{(footer || footerStart) && (
				// A little deeper than the title bar, with the same side gutters as the fields.
				<footer className="flex min-h-12 flex-none flex-wrap items-center gap-2 border-t border-line px-4 py-2 [&_button]:h-7 [&_button]:min-h-7 [&_button]:px-3">
					{footerStart && <Group gap="xs">{footerStart}</Group>}
					<Group gap="xs" className="ml-auto">
						{footer}
					</Group>
				</footer>
			)}
		</Modal>
	);
}
