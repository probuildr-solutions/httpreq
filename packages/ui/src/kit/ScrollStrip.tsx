/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { IconChevronLeft, IconChevronRight } from '../icons';
import { useEffect, type ComponentPropsWithoutRef, type ElementType, type ReactNode } from 'react';
import { cx } from './cx';
import { useTabOverflow } from './tabBarUtils';

interface Props extends ComponentPropsWithoutRef<'div'> {
	/** Styles the frame that holds the arrows and the scrolling row. */
	frameClassName?: string;
	/** The element that scrolls; a tab list passes `Tabs.List` to keep its arrow-key handling. */
	as?: ElementType;
	children: ReactNode;
}

const ARROW =
	'mx-1 my-auto grid size-6 flex-none place-items-center rounded-full border border-line bg-surface p-0 text-dimmed transition-colors hover:bg-chrome-hover hover:text-fg disabled:pointer-events-none disabled:border-transparent disabled:bg-transparent disabled:opacity-30';

/**
 * A row that never shows a scrollbar: when it is wider than its pane, left and right arrows appear
 * beside it (disabled at either end), and a vertical wheel scrolls it sideways, as in the tab strip.
 * The arrows are shown only while there is something to scroll to, so a row that fits is unchanged.
 */
export function ScrollStrip({
	frameClassName,
	as: List = 'div',
	className,
	children,
	...props
}: Props) {
	const { listRef, canLeft, canRight, scrollPage } = useTabOverflow();

	useEffect(() => {
		const list = listRef.current;
		if (!list) return;
		const onWheel = (event: WheelEvent) => {
			if (list.scrollWidth <= list.clientWidth) return;
			if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
			event.preventDefault();
			list.scrollLeft +=
				event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
		};
		list.addEventListener('wheel', onWheel, { passive: false });
		return () => list.removeEventListener('wheel', onWheel);
	}, [listRef]);

	const overflowing = canLeft || canRight;
	return (
		<div className={cx('flex min-w-0 flex-none items-stretch', frameClassName)}>
			{overflowing && (
				<button
					type="button"
					aria-label="Scroll left"
					className={ARROW}
					disabled={!canLeft}
					onClick={() => scrollPage(-1)}
				>
					<IconChevronLeft size={14} />
				</button>
			)}
			<List
				ref={listRef}
				{...props}
				data-fade-start={canLeft || undefined}
				data-fade-end={canRight || undefined}
				className={cx(
					'hr-tab-viewport no-scrollbar flex min-w-0 flex-1 items-stretch overflow-x-auto overflow-y-hidden overscroll-x-contain',
					className,
				)}
			>
				{children}
			</List>
			{overflowing && (
				<button
					type="button"
					aria-label="Scroll right"
					className={ARROW}
					disabled={!canRight}
					onClick={() => scrollPage(1)}
				>
					<IconChevronRight size={14} />
				</button>
			)}
		</div>
	);
}
