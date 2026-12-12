/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

/**
 * Dates and times as databases write them (`2026-01-05 10:30:00.25+05:30`), and the arithmetic the
 * picker needs. A value is a wall-clock reading plus, for zoned columns, its distance from UTC.
 * Nothing here goes through `new Date(text)`, which would read a value in this computer's zone and
 * quietly move it.
 */

export type TemporalKind = 'date' | 'datetime' | 'datetimetz';

export interface CivilTime {
	year: number;
	/** 1 to 12. */
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
}

export interface TemporalValue extends CivilTime {
	/** Fractional seconds with their dot (`.250`), kept exactly as written; empty when none. */
	fraction: string;
	/** Seconds east of UTC, or null when the text names no zone. */
	offset: number | null;
}

/** Which picker a column type gets; null for every other type, `time` and `year` included. */
export const temporalKind = (type: string): TemporalKind | null => {
	const name = type
		.toLowerCase()
		.replace(/\(\s*\d+\s*\)/, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (name === 'date') return 'date';
	if (name === 'timestamptz' || name === 'timestamp with time zone') return 'datetimetz';
	if (name === 'datetime' || name === 'timestamp' || name === 'timestamp without time zone')
		return 'datetime';
	return null;
};

export const isLeapYear = (year: number): boolean =>
	year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

export const daysInMonth = (year: number, month: number): number =>
	month === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31;

/** Days since 1970-01-01 in the proleptic Gregorian calendar. */
export const daysFromCivil = (year: number, month: number, day: number): number => {
	const y = month <= 2 ? year - 1 : year;
	const era = Math.floor(y / 400);
	const yearOfEra = y - era * 400;
	const dayOfYear = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
	const dayOfEra =
		yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear;
	return era * 146097 + dayOfEra - 719468;
};

export const civilFromDays = (days: number): { year: number; month: number; day: number } => {
	const z = days + 719468;
	const era = Math.floor(z / 146097);
	const dayOfEra = z - era * 146097;
	const yearOfEra = Math.floor(
		(dayOfEra -
			Math.floor(dayOfEra / 1460) +
			Math.floor(dayOfEra / 36524) -
			Math.floor(dayOfEra / 146096)) /
			365,
	);
	const dayOfYear =
		dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
	const shifted = Math.floor((5 * dayOfYear + 2) / 153);
	const month = shifted < 10 ? shifted + 3 : shifted - 9;
	return {
		year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0),
		month,
		day: dayOfYear - Math.floor((153 * shifted + 2) / 5) + 1,
	};
};

/** 0 for Monday to 6 for Sunday. */
export const weekday = (year: number, month: number, day: number): number =>
	(((daysFromCivil(year, month, day) + 3) % 7) + 7) % 7;

/** The wall-clock reading as a count of seconds, as if it were UTC. */
export const civilSeconds = (time: CivilTime): number =>
	daysFromCivil(time.year, time.month, time.day) * 86400 +
	time.hour * 3600 +
	time.minute * 60 +
	time.second;

export const civilFromSeconds = (seconds: number): CivilTime => {
	const days = Math.floor(seconds / 86400);
	const rest = seconds - days * 86400;
	return {
		...civilFromDays(days),
		hour: Math.floor(rest / 3600),
		minute: Math.floor(rest / 60) % 60,
		second: rest % 60,
	};
};

const PATTERN =
	/^(\d{4})-(\d{1,2})-(\d{1,2})(?:(?:[ T])(\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?\s*(Z|[+-]\d{2}(?::?\d{2}(?::?\d{2})?)?)?)?$/i;

const parseOffset = (text: string): number | null => {
	if (text.toUpperCase() === 'Z') return 0;
	const digits = text.slice(1).replace(/:/g, '');
	const hours = Number(digits.slice(0, 2));
	const minutes = Number(digits.slice(2, 4) || 0);
	const seconds = Number(digits.slice(4, 6) || 0);
	if (hours > 18 || minutes > 59 || seconds > 59) return null;
	return (text[0] === '-' ? -1 : 1) * (hours * 3600 + minutes * 60 + seconds);
};

/** Reads a date or date-time; null for anything else, including impossible dates and `infinity`. */
export const parseTemporal = (text: string): TemporalValue | null => {
	const match = PATTERN.exec(text.trim());
	if (!match) return null;
	const [, y, mo, d, h = '0', mi = '0', s = '0', fraction = '', zone] = match;
	const value = {
		year: Number(y),
		month: Number(mo),
		day: Number(d),
		hour: Number(h),
		minute: Number(mi),
		second: Number(s),
		fraction,
		offset: zone ? parseOffset(zone) : null,
	};
	if (zone && value.offset === null) return null;
	const valid =
		value.year >= 1 &&
		value.month >= 1 &&
		value.month <= 12 &&
		value.day >= 1 &&
		value.day <= daysInMonth(value.year, value.month) &&
		value.hour <= 23 &&
		value.minute <= 59 &&
		value.second <= 59;
	return valid ? value : null;
};

const pad = (value: number, width = 2): string => String(value).padStart(width, '0');

/** `+05:30`, `-08`, as PostgreSQL writes offsets. */
export const formatOffset = (offset: number): string => {
	const size = Math.abs(offset);
	const hours = Math.floor(size / 3600);
	const minutes = Math.floor(size / 60) % 60;
	const seconds = size % 60;
	return (
		(offset < 0 ? '-' : '+') +
		pad(hours) +
		(minutes || seconds ? `:${pad(minutes)}` : '') +
		(seconds ? `:${pad(seconds)}` : '')
	);
};

export const formatDate = (time: Pick<CivilTime, 'year' | 'month' | 'day'>): string =>
	`${pad(time.year, 4)}-${pad(time.month)}-${pad(time.day)}`;

/** The value as the column takes it. Only a zoned column keeps the offset. */
export const formatTemporal = (value: TemporalValue, kind: TemporalKind): string => {
	if (kind === 'date') return formatDate(value);
	const clock = `${pad(value.hour)}:${pad(value.minute)}:${pad(value.second)}${value.fraction}`;
	const zone = kind === 'datetimetz' && value.offset !== null ? formatOffset(value.offset) : '';
	return `${formatDate(value)} ${clock}${zone}`;
};

/* ---------- Time zones ---------- */

/** This computer's IANA zone name. */
export const localZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Every zone name this runtime knows. */
export const zoneNames = (): string[] => Intl.supportedValuesOf('timeZone');

const formatters = new Map<string, Intl.DateTimeFormat>();
const formatterFor = (zone: string): Intl.DateTimeFormat => {
	let formatter = formatters.get(zone);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat('en-US', {
			timeZone: zone,
			hourCycle: 'h23',
			year: 'numeric',
			month: 'numeric',
			day: 'numeric',
			hour: 'numeric',
			minute: 'numeric',
			second: 'numeric',
		});
		formatters.set(zone, formatter);
	}
	return formatter;
};

/** How far `zone` is from UTC at an instant given in seconds since 1970. */
export const offsetAtInstant = (zone: string, instant: number): number => {
	const parts: Record<string, number> = {};
	for (const part of formatterFor(zone).formatToParts(instant * 1000))
		parts[part.type] = Number(part.value);
	const wall = civilSeconds({
		year: parts.year!,
		month: parts.month!,
		day: parts.day!,
		hour: parts.hour! % 24,
		minute: parts.minute!,
		second: parts.second!,
	});
	return wall - instant;
};

/**
 * The offset that applies to a wall-clock reading in a zone. A reading that happens twice (clocks
 * going back) takes the earlier one; a reading that never happens (clocks going forward) takes the
 * offset from before the jump, which the database then reads as the time just after it.
 */
export const offsetForWallTime = (zone: string, time: CivilTime): number => {
	const wall = civilSeconds(time);
	// The offsets a day either side cover both sides of any clock change near the reading.
	const before = offsetAtInstant(zone, wall - 86400);
	const after = offsetAtInstant(zone, wall + 86400);
	for (const offset of [before, after]) {
		if (offsetAtInstant(zone, wall - offset) === offset) return offset;
	}
	return before;
};

/** The same instant, read on a clock that is `offset` seconds east of UTC. */
export const atOffset = (value: TemporalValue, offset: number): TemporalValue => ({
	...value,
	...civilFromSeconds(civilSeconds(value) - (value.offset ?? offset) + offset),
	offset,
});

/** The same instant, read on the clocks of `zone`. */
export const inZone = (value: TemporalValue, zone: string): TemporalValue => {
	const known = value.offset ?? offsetForWallTime(zone, value);
	const instant = civilSeconds(value) - known;
	return atOffset({ ...value, offset: known }, offsetAtInstant(zone, instant));
};

/** This computer's clock right now, with its offset. */
export const nowValue = (at: Date = new Date()): TemporalValue => ({
	year: at.getFullYear(),
	month: at.getMonth() + 1,
	day: at.getDate(),
	hour: at.getHours(),
	minute: at.getMinutes(),
	second: at.getSeconds(),
	fraction: '',
	offset: -at.getTimezoneOffset() * 60,
});
