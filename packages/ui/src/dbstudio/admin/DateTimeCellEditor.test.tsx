/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DateTimeCellEditor, type DateTimeCellEditorProps } from './DateTimeCellEditor';

afterEach(cleanup);

const renderEditor = (props: Partial<DateTimeCellEditorProps> = {}) => {
	const onCommit = vi.fn();
	const onCancel = vi.fn();
	const onClick = vi.fn();
	render(
		<div onClick={onClick} onDoubleClick={onClick}>
			<DateTimeCellEditor
				kind="datetime"
				initial="2026-01-05 09:30:15.25"
				onCommit={onCommit}
				onCancel={onCancel}
				{...props}
			/>
			<p>Elsewhere</p>
		</div>,
	);
	const input = screen.getByRole('textbox', { name: 'Cell value' }) as HTMLInputElement;
	return { input, onCommit, onCancel, onClick };
};

const day = (name: string) => screen.getByRole('button', { name });

describe('DateTimeCellEditor', () => {
	it('picks a day and keeps the time', () => {
		const { input, onCommit, onClick } = renderEditor();
		expect(day('2026-01-05').getAttribute('aria-pressed')).toBe('true');
		fireEvent.click(day('2026-01-20'));
		expect(input.value).toBe('2026-01-20 09:30:15.25');
		fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
		expect(onCommit).toHaveBeenCalledWith('2026-01-20 09:30:15.25');
		// Presses in the panel must not reach the grid cell.
		expect(onClick).not.toHaveBeenCalled();
	});

	it('changes the time with the fields and arrow keys', () => {
		const { input } = renderEditor();
		fireEvent.change(screen.getByRole('textbox', { name: 'Hour' }), {
			target: { value: '17' },
		});
		fireEvent.keyDown(screen.getByRole('textbox', { name: 'Minute' }), { key: 'ArrowUp' });
		expect(input.value).toBe('2026-01-05 17:31:15.25');
	});

	it('shows a date column without a clock or zone', () => {
		const { input } = renderEditor({ kind: 'date', initial: '2026-03-31' });
		expect(screen.queryByRole('textbox', { name: 'Hour' })).toBeNull();
		expect(screen.queryByRole('combobox', { name: 'Time zone' })).toBeNull();
		fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
		fireEvent.click(day('2026-04-15'));
		expect(input.value).toBe('2026-04-15');
	});

	it('keeps the stored offset on a zoned column', () => {
		const { input } = renderEditor({
			kind: 'datetimetz',
			initial: '2026-01-05 09:30:00+05:30',
		});
		expect(screen.getByRole('combobox', { name: 'Time zone' }).textContent).toContain(
			'As stored (UTC+05:30)',
		);
		fireEvent.click(day('2026-01-06'));
		expect(input.value).toBe('2026-01-06 09:30:00+05:30');
	});

	it('saves typed text on Enter, cancels on Escape and moves on with Tab', () => {
		const { input, onCommit, onCancel } = renderEditor();
		fireEvent.change(input, { target: { value: '2027-08-09 01:02:03' } });
		expect(day('2027-08-09').getAttribute('aria-pressed')).toBe('true');
		fireEvent.keyDown(input, { key: 'Enter' });
		expect(onCommit).toHaveBeenLastCalledWith('2027-08-09 01:02:03');
		fireEvent.keyDown(input, { key: 'Tab' });
		expect(onCommit).toHaveBeenLastCalledWith('2027-08-09 01:02:03', 'next');
		fireEvent.keyDown(input, { key: 'Escape' });
		expect(onCancel).toHaveBeenCalled();
	});

	it('saves on a press outside, not on one inside', () => {
		const { onCommit } = renderEditor();
		fireEvent.pointerDown(day('2026-01-07'));
		expect(onCommit).not.toHaveBeenCalled();
		fireEvent.pointerDown(screen.getByText('Elsewhere'));
		expect(onCommit).toHaveBeenCalledWith('2026-01-05 09:30:15.25');
	});
});

describe('choosing a month', () => {
	it('offers all twelve months and a year in place of the days', () => {
		const { input } = renderEditor();
		fireEvent.click(screen.getByRole('button', { name: 'Choose month and year' }));
		expect(screen.queryByRole('button', { name: '2026-01-05' })).toBeNull();
		fireEvent.click(screen.getByRole('button', { name: 'Next year' }));
		fireEvent.click(screen.getByRole('button', { name: 'September' }));
		fireEvent.click(day('2027-09-09'));
		expect(input.value).toBe('2027-09-09 09:30:15.25');
	});
});
