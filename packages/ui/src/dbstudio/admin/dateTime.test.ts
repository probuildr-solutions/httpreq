/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { describe, expect, it } from 'vitest';
import {
	atOffset,
	civilFromDays,
	daysFromCivil,
	formatOffset,
	formatTemporal,
	inZone,
	offsetForWallTime,
	parseTemporal,
	temporalKind,
	weekday,
} from './dateTime';

const HOUR = 3600;
const wall = (text: string) => parseTemporal(text)!;

describe('temporalKind', () => {
	it('picks a picker for date and date-time columns only', () => {
		expect(temporalKind('date')).toBe('date');
		expect(temporalKind('DATETIME(6)')).toBe('datetime');
		expect(temporalKind('timestamp')).toBe('datetime');
		expect(temporalKind('timestamp(3) without time zone')).toBe('datetime');
		expect(temporalKind('timestamp(3) with time zone')).toBe('datetimetz');
		expect(temporalKind('timestamptz')).toBe('datetimetz');
		for (const other of ['time', 'year', 'interval', 'date[]', 'varchar(10)'])
			expect(temporalKind(other)).toBeNull();
	});
});

describe('reading and writing values', () => {
	it('round-trips what servers send, fraction and offset included', () => {
		for (const [text, kind] of [
			['2024-02-29', 'date'],
			['2026-01-05 09:07:03.000250', 'datetime'],
			['2026-01-05 09:07:03+05:30', 'datetimetz'],
			['2026-01-05 09:07:03.5-08', 'datetimetz'],
		] as const)
			expect(formatTemporal(wall(text), kind)).toBe(text);
	});

	it('refuses impossible dates and values that are not dates', () => {
		for (const text of [
			'2025-02-29',
			'2026-13-01',
			'0000-00-00',
			'infinity',
			'2026-01-05 24:00:00',
			'',
		])
			expect(parseTemporal(text)).toBeNull();
	});

	it('counts days across leap years and before 1970', () => {
		expect(daysFromCivil(1970, 1, 1)).toBe(0);
		expect(civilFromDays(daysFromCivil(2000, 2, 28) + 1)).toEqual({
			year: 2000,
			month: 2,
			day: 29,
		});
		expect(civilFromDays(-1)).toEqual({ year: 1969, month: 12, day: 31 });
		expect(weekday(2026, 12, 12)).toBe(5); // a Saturday, counting from Monday
	});

	it('writes offsets as PostgreSQL does', () => {
		expect(formatOffset(0)).toBe('+00');
		expect(formatOffset(-8 * HOUR)).toBe('-08');
		expect(formatOffset(5 * HOUR + 1800)).toBe('+05:30');
		expect(parseTemporal('2026-01-01 00:00:00Z')!.offset).toBe(0);
	});
});

describe('time zones', () => {
	it('keeps the instant when the offset changes', () => {
		const moved = atOffset(wall('2026-01-01 02:00:00+05:30'), 0);
		expect(formatTemporal(moved, 'datetimetz')).toBe('2025-12-31 20:30:00+00');
	});

	it('follows daylight saving in a named zone', () => {
		expect(offsetForWallTime('America/New_York', wall('2026-01-15 12:00:00'))).toBe(-5 * HOUR);
		expect(offsetForWallTime('America/New_York', wall('2026-07-15 12:00:00'))).toBe(-4 * HOUR);
		const summer = inZone(wall('2026-07-15 12:00:00+00'), 'Europe/London');
		expect(formatTemporal(summer, 'datetimetz')).toBe('2026-07-15 13:00:00+01');
	});

	it('settles the hour that is skipped and the hour that repeats', () => {
		// New York, 2026: clocks jump from 02:00 on 8 March and go back from 02:00 on 1 November.
		expect(offsetForWallTime('America/New_York', wall('2026-03-08 02:30:00'))).toBe(-5 * HOUR);
		expect(offsetForWallTime('America/New_York', wall('2026-11-01 01:30:00'))).toBe(-4 * HOUR);
	});
});
