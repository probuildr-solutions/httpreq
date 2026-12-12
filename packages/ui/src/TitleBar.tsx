/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import {
	IconLayoutColumns,
	IconLayoutRows,
	IconLayoutSidebarLeftCollapse,
	IconLayoutSidebarLeftExpand,
	IconLayoutSidebarRight,
	IconMinus,
	IconMinimize,
	IconMaximize,
	IconLayoutBottom,
	IconLayoutBottomFilled,
	IconLayoutSidebarRightFilled,
	IconMenu2,
	IconMoon,
	IconSun,
	IconX,
} from './icons';
import { useEffect, useState, type ReactNode } from 'react';
import type { DesktopBridge, DesktopWindowState } from '@httpreq/shared';
import { AppLogo } from './AppLogo';
import type { CommandMap } from './commands';
import { ActionIcon, Tooltip, UnstyledButton, cx, useComputedColorScheme } from './kit';
import { MenuBar, type MenuDefinition } from './MenuBar';

interface Props {
	/** Centred in the bar, independently of what sits on either side: the workspace switcher. */
	center?: ReactNode;
	menus: MenuDefinition[];
	commands: CommandMap;
	mac: boolean;
	desktop?: DesktopBridge;
	mobileNavOpened: boolean;
	onToggleMobileNav: () => void;
}

/** Minimise, maximise/restore and close, drawn by the app on Windows and Linux. */
function WindowControls({ desktop, state }: { desktop: DesktopBridge; state: DesktopWindowState }) {
	const restore = state.maximized || state.fullscreen;
	// The app's own icons and buttons, the same size and hover as the layout toggles beside them,
	// rather than the operating system's caption buttons.
	const control = (label: string, onClick: () => void, glyph: ReactNode) => (
		<Tooltip label={label}>
			<ActionIcon
				variant="subtle"
				color="gray"
				size={24}
				className="app-no-drag"
				aria-label={label}
				onClick={onClick}
			>
				{glyph}
			</ActionIcon>
		</Tooltip>
	);
	return (
		<div
			className="mx-1.5 my-auto flex flex-none items-center gap-0.5 rounded-md border border-line p-0.5"
			role="group"
			aria-label="Window controls"
		>
			{control('Minimize', () => desktop.performAction('minimize'), <IconMinus size={15} />)}
			{control(
				restore ? 'Restore' : 'Maximize',
				() =>
					desktop.performAction(
						state.fullscreen ? 'toggle-fullscreen' : 'toggle-maximize',
					),
				restore ? <IconMinimize size={15} /> : <IconMaximize size={15} />,
			)}
			{control('Close', () => desktop.performAction('close'), <IconX size={15} />)}
		</div>
	);
}

/**
 * Integrated title bar. In Electron it is the window's drag region, hosts the application menu
 * on Windows and Linux (macOS keeps its native global menu), and draws its own minimise,
 * maximise and close buttons there; macOS keeps the native traffic lights.
 *
 * The bar is three zones. The outer two share the leftover space equally (`flex: 1 1 0`), which
 * keeps the middle one centred in the window at any width without taking it out of the flow, so
 * it can never overlap the menu, the window controls or the traffic lights, and simply gives up
 * width (and truncates) when the sides need it. A side never shrinks below its content: the menu
 * buttons cannot wrap, so anything narrower would spill over the centre.
 */
export function TitleBar({
	center,
	menus,
	commands,
	mac,
	desktop,
	mobileNavOpened,
	onToggleMobileNav,
}: Props) {
	const colorScheme = useComputedColorScheme();
	const [windowState, setWindowState] = useState<DesktopWindowState>({
		maximized: false,
		zoomLevel: 0,
		fullscreen: false,
	});

	useEffect(() => {
		if (!desktop) return;
		void desktop.getWindowState().then((state) => state && setWindowState(state));
		return desktop.onWindowStateChange(setWindowState);
	}, [desktop]);

	const toggleTheme = commands['view.toggle-theme'];
	const sidebar = commands['view.toggle-sidebar'];
	const sidePanel = commands['view.toggle-side-panel'];
	const results = commands['view.toggle-results'];
	const responseRight = !!commands['view.response-right']?.checked;
	const moveResponse = commands[responseRight ? 'view.response-bottom' : 'view.response-right'];
	const layoutToggles = [
		{
			label: 'Toggle sidebar',
			command: sidebar,
			pressed: !!sidebar?.checked,
			icon: sidebar?.checked ? IconLayoutSidebarLeftCollapse : IconLayoutSidebarLeftExpand,
		},
		{
			label: 'Toggle response position',
			command: moveResponse,
			pressed: undefined,
			icon: responseRight ? IconLayoutColumns : IconLayoutRows,
		},
		{
			label: 'Toggle results panel',
			// Only Database Studio has a results panel of its own.
			command: results && !results.disabled ? results : undefined,
			pressed: !!results?.checked,
			icon: results?.checked ? IconLayoutBottomFilled : IconLayoutBottom,
		},
		{
			label: 'Toggle side panel',
			command: sidePanel,
			pressed: !!sidePanel?.checked,
			icon: sidePanel?.checked ? IconLayoutSidebarRightFilled : IconLayoutSidebarRight,
		},
	];
	const about = commands['help.about'];

	return (
		<div
			className={cx(
				'flex h-full items-stretch gap-0.5 bg-titlebar text-titlebar-fg select-none',
				desktop && 'app-drag-region',
			)}
		>
			{/*
              The bar's inset is a margin on the first thing in the left zone, not padding on the
              zone: a flex item with `flex-basis: 0` cannot be narrower than its own padding, so
              padding would make the left zone wider than the right and push the centre off.
            */}
			<div className="flex min-w-min flex-[1_1_0] items-stretch gap-0.5 *:first:ml-2">
				{desktop && mac && !windowState.fullscreen && <div className="flex-[0_0_64px]" />}
				<ActionIcon
					size="xs"
					variant="subtle"
					onClick={onToggleMobileNav}
					className="app-no-drag self-center md:hidden"
					aria-label={mobileNavOpened ? 'Close navigation' : 'Open navigation'}
				>
					{mobileNavOpened ? <IconX size={16} /> : <IconMenu2 size={16} />}
				</ActionIcon>
				{/* The mark doubles as the way to the About dialog, so it is a real, focusable target. */}
				<Tooltip label={about?.label ?? 'HttpReq'}>
					<UnstyledButton
						className="flex h-7 items-center gap-2 self-center rounded-md px-2 text-inherit transition-colors hover:not-disabled:bg-chrome-hover focus-visible:outline-offset-[-2px]"
						aria-label={about?.label ?? 'HttpReq'}
						onClick={about?.run}
						disabled={!about}
					>
						<AppLogo size={20} />
						{(mac || !desktop) && (
							<span className="text-[13px] font-semibold tracking-[0.01em]">
								HttpReq
							</span>
						)}
					</UnstyledButton>
				</Tooltip>
				{!mac && (
					<MenuBar
						menus={menus}
						commands={commands}
						mac={mac}
						altKeyNavigation={!!desktop}
					/>
				)}
			</div>

			{center && (
				<div className="flex min-w-0 flex-[0_1_auto] items-center justify-center px-2">
					{center}
				</div>
			)}

			<div className="flex min-w-min flex-[1_1_0] items-stretch justify-end gap-0.5">
				<div className="flex items-center">
					{layoutToggles.map(
						({ label, command, pressed, icon: Glyph }) =>
							command && (
								<Tooltip key={label} label={label}>
									<ActionIcon
										variant="subtle"
										color="gray"
										size="md"
										className="max-md:hidden"
										aria-label={label}
										aria-pressed={pressed}
										onClick={command.run}
									>
										<Glyph size={16} />
									</ActionIcon>
								</Tooltip>
							),
					)}
					{toggleTheme && (
						<Tooltip label="Toggle color scheme">
							<ActionIcon
								variant="subtle"
								color="gray"
								size="md"
								aria-label="Toggle color scheme"
								onClick={toggleTheme.run}
							>
								{colorScheme === 'dark' ? (
									<IconSun size={17} />
								) : (
									<IconMoon size={17} />
								)}
							</ActionIcon>
						</Tooltip>
					)}
				</div>
				{desktop && !mac && <WindowControls desktop={desktop} state={windowState} />}
			</div>
		</div>
	);
}
