/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import {
	useEffect,
	useMemo,
	useRef,
	useState,
	type KeyboardEvent,
	type SyntheticEvent,
} from 'react';
import { FloatingPortal, autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import { IconChevronDown, IconChevronLeft, IconChevronRight } from '../../icons';
import { ActionIcon, Button, Select, Text, cx } from '../../kit';
import {
	atOffset,
	civilFromDays,
	daysFromCivil,
	daysInMonth,
	formatDate,
	formatOffset,
	formatTemporal,
	inZone,
	localZone,
	nowValue,
	offsetForWallTime,
	parseTemporal,
	weekday,
	zoneNames,
	type TemporalKind,
	type TemporalValue,
} from './dateTime';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December',
];
/** The zone choice that keeps the offset the value already has. */
const FIXED = 'fixed';

export interface DateTimeCellEditorProps {
	kind: TemporalKind;
	initial: string;
	/** Stages the text; false when it was refused, so the editor stays open. */
	onCommit: (text: string, then?: 'next') => void;
	onCancel: () => void;
}

/** Events from the panel reach the grid through React's tree, and would select or re-edit. */
const keepInside = (event: SyntheticEvent) => event.stopPropagation();

/**
 * The editor of a date or date-time cell: the value as text, which can still be typed, with a
 * calendar, clock and (for zoned columns) time zone below it.
 */
export function DateTimeCellEditor({ kind, initial, onCommit, onCancel }: DateTimeCellEditorProps) {
	const [text, setText] = useState(initial);
	const value = parseTemporal(text);
	const today = useMemo(() => nowValue(), []);
	const [view, setView] = useState(() => ({
		year: (value ?? today).year,
		month: (value ?? today).month,
	}));
	const [zone, setZone] = useState(FIXED);
	const [choosingMonth, setChoosingMonth] = useState(false);
	// The offset the cell started with, which "as stored" goes back to.
	const [storedOffset] = useState(() => parseTemporal(initial)?.offset ?? null);
	const zones = useMemo(() => {
		if (kind !== 'datetimetz') return [];
		const local = localZone();
		return [
			{ value: local, label: `Local (${local})` },
			...(local === 'UTC' ? [] : [{ value: 'UTC', label: 'UTC' }]),
			...zoneNames()
				.filter((name) => name !== local && name !== 'UTC')
				.map((name) => ({ value: name, label: name })),
		];
	}, [kind]);

	const floating = useFloating({
		transform: false,
		placement: 'bottom-start',
		whileElementsMounted: autoUpdate,
		middleware: [offset(4), flip({ padding: 6 }), shift({ padding: 6 })],
	});

	// A press outside the cell and its panel saves, as leaving a plain cell does. The capture
	// handler below runs first for presses inside, including those in the zone list's portal.
	const inside = useRef(false);
	const commit = useRef(() => onCommit(text));
	commit.current = () => onCommit(text);
	useEffect(() => {
		const onPointerDown = () => {
			if (!inside.current) commit.current();
			inside.current = false;
		};
		document.addEventListener('pointerdown', onPointerDown);
		return () => document.removeEventListener('pointerdown', onPointerDown);
	}, []);

	/** Writes a value back as text, giving a zoned one the offset its zone has at that time. */
	const write = (next: TemporalValue) => {
		const offsetNow =
			kind !== 'datetimetz'
				? null
				: zone === FIXED
					? (next.offset ?? offsetForWallTime(localZone(), next))
					: offsetForWallTime(zone, next);
		setText(formatTemporal({ ...next, offset: offsetNow }, kind));
		setView({ year: next.year, month: next.month });
	};
	const base: TemporalValue = value ?? {
		...today,
		hour: 0,
		minute: 0,
		second: 0,
		offset: null,
	};

	const chooseZone = (next: string) => {
		setZone(next);
		if (!value) return;
		const moved =
			next !== FIXED
				? inZone(value, next)
				: storedOffset !== null
					? atOffset(value, storedOffset)
					: value;
		setText(formatTemporal(moved, kind));
		setView({ year: moved.year, month: moved.month });
	};

	const now = () => {
		const local = nowValue();
		const moved = kind !== 'datetimetz' || zone === FIXED ? local : inZone(local, zone);
		setText(formatTemporal(moved, kind));
		setView({ year: moved.year, month: moved.month });
	};

	const turn = (months: number) =>
		setView(({ year, month }) => {
			const index = Math.min(9999 * 12 + 11, Math.max(12, year * 12 + month - 1 + months));
			return { year: Math.floor(index / 12), month: (index % 12) + 1 };
		});

	const days = useMemo(() => {
		const first = daysFromCivil(view.year, view.month, 1) - weekday(view.year, view.month, 1);
		// Six weeks always, so the panel does not change height between months.
		return Array.from({ length: 42 }, (_, index) => civilFromDays(first + index));
	}, [view]);

	const onKeyDown = (event: KeyboardEvent) => {
		event.stopPropagation();
		// An open zone list has already used the key.
		if (event.defaultPrevented) return;
		const target = event.target as HTMLInputElement;
		const typing = target.tagName === 'INPUT' && target.type === 'text';
		if (event.key === 'Escape') {
			event.preventDefault();
			onCancel();
		} else if (event.key === 'Enter' && typing && target.getAttribute('role') !== 'combobox') {
			event.preventDefault();
			onCommit(text);
		}
	};

	const timeField = (label: string, field: 'hour' | 'minute' | 'second', max: number) => (
		<input
			type="text"
			inputMode="numeric"
			aria-label={label}
			title={label}
			className="h-7 w-10 rounded-xs border border-line bg-field text-center text-xs tabular-nums outline-none focus:border-primary"
			value={value ? String(value[field]).padStart(2, '0') : ''}
			placeholder="--"
			onFocus={(event) => event.currentTarget.select()}
			onChange={(event) => {
				// Typing over a two-digit field keeps the last two digits typed.
				const typed = Number(event.target.value.replace(/\D/g, '').slice(-2));
				write({ ...base, [field]: typed <= max ? typed : typed % 10 });
			}}
			onKeyDown={(event) => {
				if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
				event.preventDefault();
				const step = event.key === 'ArrowUp' ? 1 : -1;
				write({ ...base, [field]: (base[field] + step + max + 1) % (max + 1) });
			}}
		/>
	);

	return (
		<div
			className="h-full w-full min-w-0"
			onPointerDownCapture={() => (inside.current = true)}
			onClick={keepInside}
			onDoubleClick={keepInside}
			onContextMenu={keepInside}
			onKeyDown={onKeyDown}
		>
			<input
				ref={floating.refs.setReference}
				autoFocus
				type="text"
				aria-label="Cell value"
				aria-invalid={text !== '' && !value ? true : undefined}
				className="h-full w-full min-w-0 border-2 border-primary bg-surface px-1.5 text-xs outline-none aria-invalid:border-danger"
				placeholder={kind === 'date' ? 'YYYY-MM-DD' : 'YYYY-MM-DD HH:MM:SS'}
				value={text}
				onChange={(event) => {
					setText(event.target.value);
					const typed = parseTemporal(event.target.value);
					if (typed) setView({ year: typed.year, month: typed.month });
				}}
				onKeyDown={(event) => {
					if (event.key !== 'Tab') return;
					event.preventDefault();
					onCommit(text, 'next');
				}}
			/>
			<FloatingPortal>
				<div
					ref={floating.refs.setFloating}
					style={floating.floatingStyles}
					role="dialog"
					aria-label={kind === 'date' ? 'Choose a date' : 'Choose a date and time'}
					className="z-[150] w-64 animate-pop rounded-sm border border-line bg-surface p-2 text-xs whitespace-normal not-italic shadow-popup"
				>
					<div className="mb-2 flex h-7 items-center gap-1">
						<ActionIcon
							size={28}
							aria-label={choosingMonth ? 'Previous year' : 'Previous month'}
							onClick={() => turn(choosingMonth ? -12 : -1)}
						>
							<IconChevronLeft size={14} />
						</ActionIcon>
						<button
							type="button"
							aria-label="Choose month and year"
							aria-expanded={choosingMonth}
							className="flex h-7 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xs text-sm font-semibold outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-primary"
							onClick={() => setChoosingMonth((open) => !open)}
						>
							{MONTHS[view.month - 1]} {view.year}
							<IconChevronDown
								size={13}
								aria-hidden
								className={cx('text-dimmed', choosingMonth && 'rotate-180')}
							/>
						</button>
						<ActionIcon
							size={28}
							aria-label={choosingMonth ? 'Next year' : 'Next month'}
							onClick={() => turn(choosingMonth ? 12 : 1)}
						>
							<IconChevronRight size={14} />
						</ActionIcon>
					</div>

					{choosingMonth ? (
						// As tall as the days, so the panel does not jump.
						<div className="flex h-[188px] flex-col gap-2">
							<label className="flex items-center justify-center gap-2 text-dimmed">
								Year
								<input
									type="text"
									inputMode="numeric"
									maxLength={4}
									className="h-7 w-16 rounded-xs border border-line bg-field text-center text-fg tabular-nums outline-none focus:border-primary"
									value={view.year || ''}
									onChange={(event) => {
										const year = Number(event.target.value.replace(/\D/g, ''));
										setView((v) => ({ ...v, year }));
									}}
								/>
							</label>
							<div className="grid flex-1 grid-cols-3 gap-1">
								{MONTHS.map((name, index) => (
									<button
										key={name}
										type="button"
										aria-pressed={view.month === index + 1}
										className="rounded-xs outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-primary aria-pressed:bg-primary aria-pressed:text-primary-fg"
										onClick={() => {
											setView((v) => ({
												year: Math.max(1, v.year),
												month: index + 1,
											}));
											setChoosingMonth(false);
										}}
									>
										{name}
									</button>
								))}
							</div>
						</div>
					) : (
						<div className="grid grid-cols-7 text-center">
							{WEEKDAYS.map((name) => (
								<span key={name} className="py-0.5 text-[11px] text-dimmed">
									{name}
								</span>
							))}
							{days.map((day) => {
								const name = formatDate(day);
								const chosen = !!value && formatDate(value) === name;
								return (
									<button
										key={name}
										type="button"
										aria-label={name}
										aria-pressed={chosen}
										aria-current={
											formatDate(today) === name ? 'date' : undefined
										}
										disabled={day.year < 1 || day.year > 9999}
										className={cx(
											'h-7 rounded-xs tabular-nums outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-primary aria-[current=date]:font-bold aria-[current=date]:text-primary-text',
											day.month !== view.month && 'text-dimmed opacity-60',
											chosen &&
												'bg-primary text-primary-fg hover:bg-primary aria-[current=date]:text-primary-fg',
										)}
										onClick={() =>
											write({
												...base,
												year: day.year,
												month: day.month,
												day: Math.min(
													day.day,
													daysInMonth(day.year, day.month),
												),
											})
										}
									>
										{day.day}
									</button>
								);
							})}
						</div>
					)}

					{kind !== 'date' && (
						<div className="mt-2 flex items-center gap-1 border-t border-line pt-2">
							<span className="mr-auto text-dimmed">Time</span>
							{timeField('Hour', 'hour', 23)}:{timeField('Minute', 'minute', 59)}:
							{timeField('Second', 'second', 59)}
						</div>
					)}

					{kind === 'datetimetz' && (
						<div className="mt-2">
							<Select
								size="xs"
								label="Time zone"
								searchable
								data={[
									{
										value: FIXED,
										label:
											storedOffset === null
												? 'Local offset'
												: `As stored (UTC${formatOffset(storedOffset)})`,
									},
									...zones,
								]}
								value={zone}
								onChange={(next) => next && chooseZone(next)}
							/>
							<Text size="xs" className="mt-1 text-dimmed">
								Changing the zone keeps the same moment.
							</Text>
						</div>
					)}

					<div className="mt-2 flex items-center gap-1 border-t border-line pt-2">
						<Button size="xs" variant="light" onClick={now}>
							{kind === 'date' ? 'Today' : 'Now'}
						</Button>
						<span className="ml-auto" />
						<Button size="xs" variant="subtle" onClick={onCancel}>
							Cancel
						</Button>
						<Button size="xs" onClick={() => onCommit(text)}>
							Apply
						</Button>
					</div>
				</div>
			</FloatingPortal>
		</div>
	);
}
