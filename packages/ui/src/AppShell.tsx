/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import type { CSSProperties, ReactNode, Ref } from 'react';
import { cx } from './kit';
import { DEFAULT_SPLIT_RATIO, usePreferences } from './preferences';
import { SplitPane } from './SplitPane';
import { Z_LAYERS } from './zLayers';

/** The CSS variable the sidebar's resize handle writes while dragging, so nothing re-renders. */
export const SIDEBAR_WIDTH_VAR = '--hr-sidebar-width';

export const SIDE_PANEL_WIDTH_VAR = '--hr-side-panel-width';

interface Props {
	/** The title bar. */
	header: ReactNode;
	headerHeight: number;
	activityBar: ReactNode;
	/** The secondary side bar at the right. Absent while it is closed. */
	sidePanel?: ReactNode;
	sidePanelWidth: number;
	/** The side panel takes the editor area too. */
	sidePanelMaximized: boolean;
	/** The sidebar. Absent while it has nothing to show. */
	navbar: ReactNode;
	navbarWidth: number;
	/** The sidebar is shown beside the content (wide windows). */
	navbarVisible: boolean;
	/** The sidebar is open as a slide-over (narrow windows). */
	navbarOpen: boolean;
	footer?: ReactNode;
	/** A panel of its own beside or under the main area (Database Studio's results). */
	results?: ReactNode;
	/** Accessible name of the results panel, and the ref and busy state of its section. */
	resultsLabel?: string;
	resultsRef?: Ref<HTMLElement>;
	resultsBusy?: boolean;
	footerHeight: number;
	children: ReactNode;
}

/**
 * The application frame: a title bar, then the activity bar, sidebar, editor area and secondary
 * side bar as separate rounded panels, and a status bar along the bottom. The frame is exactly the
 * window, so only the panes inside it scroll.
 *
 * The height is the viewport divided by the page zoom: CSS zoom scales content but not viewport
 * units, so without the division a zoomed-in page would overflow the window.
 */
export function AppShell({
	header,
	headerHeight,
	activityBar,
	sidePanel,
	sidePanelWidth,
	sidePanelMaximized,
	navbar,
	navbarWidth,
	navbarVisible,
	navbarOpen,
	footer,
	footerHeight,
	results,
	resultsLabel = 'Results',
	resultsRef,
	resultsBusy,
	children,
}: Props) {
	const position = usePreferences((state) => state.responsePosition);
	const ratio = usePreferences((state) => state.splitRatio[state.responsePosition]);
	const setSplitRatio = usePreferences((state) => state.setSplitRatio);
	const mainClass = cx(
		'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line bg-surface',
		!!sidePanel && sidePanelMaximized && 'md:hidden',
	);
	return (
		<div className="flex h-[calc(100dvh/var(--hr-zoom,1))] min-h-0 flex-col overflow-hidden bg-titlebar">
			{/* Above the sidebar so the menus drop down over it; below every dialog. */}
			<header
				className="relative flex-none overflow-visible bg-titlebar"
				style={{ height: headerHeight, zIndex: Z_LAYERS.header }}
			>
				{header}
			</header>

			<div className={cx('relative flex min-h-0 flex-1 pr-1', !footer && 'pb-1')}>
				{activityBar}
				{/*
				 * The sidebar stays mounted and animates: wide windows collapse its width to
				 * zero, narrow ones slide it in over the content. Its content keeps a fixed
				 * width so it is clipped, not squeezed, while it moves; `visibility` flips at
				 * the end of a collapse, so hidden controls cannot take focus. The drag handle
				 * sticks out 3px, hence the clip margin. While the user drags the edge the
				 * width follows the pointer with no easing.
				 */}
				<aside
					aria-label="Sidebar"
					data-closed-wide={!navbarVisible || undefined}
					data-closed-narrow={!navbarOpen || undefined}
					className={cx(
						'min-h-0 w-[var(--sidebar-w)] flex-none overflow-clip rounded-md border border-line bg-chrome [overflow-clip-margin:6px] not-data-[closed-wide]:md:mr-1',
						'transition-[width,translate,visibility] duration-[120ms] ease-out in-data-[resizing=col]:transition-none motion-reduce:transition-none',
						'md:data-[closed-wide]:invisible md:data-[closed-wide]:w-0 md:data-[closed-wide]:border-0',
						'max-md:absolute max-md:inset-y-0 max-md:left-12 max-md:z-[140] max-md:max-w-full max-md:shadow-popup',
						'max-md:data-[closed-narrow]:invisible max-md:data-[closed-narrow]:-translate-x-full',
					)}
					style={
						{
							'--sidebar-w': `var(${SIDEBAR_WIDTH_VAR}, ${navbarWidth}px)`,
						} as CSSProperties
					}
				>
					<div className="h-full w-[var(--sidebar-w)] min-w-0 max-w-full">{navbar}</div>
				</aside>

				<div
					className={cx(
						'flex min-h-0 min-w-0 flex-1',
						!!sidePanel && sidePanelMaximized && 'md:hidden',
					)}
				>
					<SplitPane
						layout={position}
						ratio={ratio}
						defaultRatio={DEFAULT_SPLIT_RATIO[position]}
						onRatioChange={(next) => setSplitRatio(position, next)}
						firstId="workbench-main"
						label="Resize the results"
						splitterClassName="!border-0 !bg-transparent"
						collapsed={!results}
						first={
							<main id="workbench-main" className={cx(mainClass, 'flex-1')}>
								{children}
							</main>
						}
						second={
							<section
								ref={resultsRef}
								tabIndex={-1}
								aria-label={resultsLabel}
								aria-busy={resultsBusy}
								// A size container, so the panel can follow its own width as the splitter moves.
								className="@container/workbench-pane flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-md border border-line bg-surface outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-primary)]"
							>
								{results}
							</section>
						}
					/>
				</div>

				{sidePanel && (
					<aside
						aria-label="Side panel"
						className={cx(
							'relative min-h-0 rounded-md border border-line bg-surface max-md:hidden',
							sidePanelMaximized
								? 'min-w-0 flex-1'
								: 'ml-1 w-[var(--side-w)] max-w-[45%] flex-none',
						)}
						style={
							{
								'--side-w': `var(${SIDE_PANEL_WIDTH_VAR}, ${sidePanelWidth}px)`,
							} as CSSProperties
						}
					>
						{sidePanel}
					</aside>
				)}
			</div>

			{footer && (
				<footer className="flex-none" style={{ height: footerHeight }}>
					{footer}
				</footer>
			)}
		</div>
	);
}
