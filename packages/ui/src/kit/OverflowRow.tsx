/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { IconDots } from '../icons';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActionIcon } from './buttons';
import { cx } from './cx';
import { Menu, Tooltip } from './overlays';

export interface OverflowEntry {
	id: string;
	/** What the row shows while the entry fits. */
	node: ReactNode;
	/** What the entry is called in the menu once it no longer fits. */
	label: string;
	icon?: ReactNode;
	disabled?: boolean;
	onSelect: () => void;
	/** A rule before this entry, in the row and in the menu. */
	divider?: boolean;
}

interface Props {
	entries: OverflowEntry[];
	/** Shown at the right while there is room to spare; dropped first when space runs out. */
	note?: ReactNode;
	moreLabel?: string;
	role?: string;
	'aria-label'?: string;
	className?: string;
}

const GAP = 6;
const MORE_WIDTH = 28;

/**
 * A row of actions that never scrolls and never wraps. When the pane is too narrow the entries that
 * do not fit move, from the end, into a "More actions" menu, and come back as the pane widens. Every
 * entry stays rendered (the hidden ones only invisible) so its width is known without a second pass.
 */
export function OverflowRow({
	entries,
	note,
	moreLabel = 'More actions',
	className,
	...props
}: Props) {
	const frame = useRef<HTMLDivElement>(null);
	const row = useRef<HTMLDivElement>(null);
	const noteBox = useRef<HTMLSpanElement>(null);
	const [fit, setFit] = useState({ count: entries.length, note: true });

	useLayoutEffect(() => {
		const measure = () => {
			const frameEl = frame.current;
			const rowEl = row.current;
			if (!frameEl || !rowEl) return;
			// Not laid out (hidden, or no layout engine): show everything.
			if (frameEl.clientWidth === 0) {
				setFit((current) =>
					current.count === entries.length && current.note
						? current
						: { count: entries.length, note: true },
				);
				return;
			}
			const widths = Array.from(
				rowEl.children,
				(child) => (child as HTMLElement).offsetWidth,
			);
			const available = frameEl.clientWidth;
			const total =
				widths.reduce((sum, w) => sum + w, 0) + GAP * Math.max(0, widths.length - 1);
			const noteWidth = (noteBox.current?.offsetWidth ?? 0) + GAP;
			let count = widths.length;
			let showNote = true;
			if (total + noteWidth > available) showNote = false;
			if (total > available) {
				const room = available - MORE_WIDTH - GAP;
				count = 0;
				let used = 0;
				for (const w of widths) {
					used += w + (count ? GAP : 0);
					if (used > room) break;
					count += 1;
				}
			}
			setFit((current) =>
				current.count === count && current.note === showNote
					? current
					: { count, note: showNote },
			);
		};
		measure();
		if (typeof ResizeObserver === 'undefined') return;
		const observer = new ResizeObserver(measure);
		if (frame.current) observer.observe(frame.current);
		return () => observer.disconnect();
	});

	const hidden = entries.slice(fit.count);
	return (
		<div
			ref={frame}
			className={cx('flex min-w-0 flex-none items-center gap-1.5 overflow-hidden', className)}
		>
			<div
				ref={row}
				{...props}
				className="flex min-w-0 flex-none items-center gap-1.5 whitespace-nowrap"
			>
				{entries.map((entry, index) => (
					<div
						key={entry.id}
						className={cx(
							'flex flex-none items-center gap-1.5',
							index >= fit.count && 'invisible',
						)}
						aria-hidden={index >= fit.count || undefined}
					>
						{entry.divider && (
							<span aria-hidden className="mx-0.5 h-4 w-px flex-none bg-line" />
						)}
						{entry.node}
					</div>
				))}
			</div>
			{hidden.length > 0 && (
				<Menu position="bottom-end" width={220}>
					<Menu.Target>
						<Tooltip label={moreLabel}>
							<ActionIcon
								size={22}
								variant="subtle"
								aria-label={moreLabel}
								className="ml-auto flex-none"
							>
								<IconDots size={14} />
							</ActionIcon>
						</Tooltip>
					</Menu.Target>
					<Menu.Dropdown aria-label={moreLabel}>
						{hidden.map((entry) => (
							<span key={entry.id} className="contents">
								{entry.divider && <Menu.Divider />}
								<Menu.Item
									leftSection={entry.icon}
									disabled={entry.disabled}
									onClick={entry.onSelect}
								>
									{entry.label}
								</Menu.Item>
							</span>
						))}
					</Menu.Dropdown>
				</Menu>
			)}
			{note && (
				<span
					ref={noteBox}
					className={cx(
						'ml-auto flex-none text-xs whitespace-nowrap text-dimmed',
						!fit.note && 'invisible absolute',
					)}
				>
					{note}
				</span>
			)}
		</div>
	);
}
