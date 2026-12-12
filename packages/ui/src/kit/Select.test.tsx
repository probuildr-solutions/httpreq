/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppModal } from '../AppModal';
import { Autocomplete, Select } from './Select';

afterEach(cleanup);

function Field({ label }: { label: string }) {
	const [value, setValue] = useState<string | null>('one');
	return <Select label={label} value={value} onChange={setValue} data={['one', 'two']} />;
}

/** A full pointer press, as a mouse makes it. */
const press = (element: Element) => {
	fireEvent.pointerDown(element, { pointerType: 'mouse', button: 0 });
	fireEvent.mouseDown(element, { button: 0 });
	fireEvent.pointerUp(element, { pointerType: 'mouse', button: 0 });
	fireEvent.mouseUp(element, { button: 0 });
	fireEvent.click(element, { button: 0 });
};

const renderInModal = () =>
	render(
		<AppModal opened onClose={() => undefined} title="Dialog">
			<Field label="First" />
			<Field label="Second" />
			<p>Elsewhere</p>
		</AppModal>,
	);

const trigger = (name: string) => screen.getByRole('combobox', { name });

describe('Select inside a dialog', () => {
	it('closes when the selected option is pressed again', async () => {
		renderInModal();
		press(trigger('First'));
		press(await screen.findByRole('option', { name: 'one' }));
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
	});

	it('closes when its own field is pressed again', async () => {
		renderInModal();
		press(trigger('First'));
		await screen.findByRole('listbox');
		press(trigger('First'));
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
	});

	it('closes when something else in the dialog is pressed', async () => {
		renderInModal();
		press(trigger('First'));
		await screen.findByRole('listbox');
		press(screen.getByText('Elsewhere'));
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
	});

	it('leaves only one list open at a time', async () => {
		renderInModal();
		press(trigger('First'));
		await screen.findByRole('listbox');
		press(trigger('Second'));
		await waitFor(() => expect(screen.getAllByRole('listbox')).toHaveLength(1));
	});

	it('puts the cursor in the search box of a searchable list', async () => {
		render(
			<Select
				label="Zone"
				searchable
				value={null}
				onChange={() => undefined}
				data={['one']}
			/>,
		);
		press(trigger('Zone'));
		const box = await screen.findByRole('combobox', { name: 'Search' });
		await waitFor(() => expect(document.activeElement).toBe(box));
	});

	it('closes on Tab', async () => {
		renderInModal();
		press(trigger('First'));
		await screen.findByRole('listbox');
		fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Tab' });
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
	});

	it('closes only the list on Escape, not the dialog', async () => {
		const onClose = vi.fn();
		render(
			<AppModal opened onClose={onClose} title="Dialog">
				<Field label="First" />
			</AppModal>,
		);
		press(trigger('First'));
		fireEvent.keyDown(await screen.findByRole('listbox'), { key: 'Escape' });
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
		expect(onClose).not.toHaveBeenCalled();
	});

	it('picks from a searchable list without closing the dialog', async () => {
		const onClose = vi.fn();
		const onChange = vi.fn();
		render(
			<AppModal opened onClose={onClose} title="Dialog">
				<Select
					label="Zone"
					searchable
					value={null}
					onChange={onChange}
					data={['Europe/London', 'Asia/Tokyo']}
				/>
			</AppModal>,
		);
		press(trigger('Zone'));
		const box = await screen.findByRole('combobox', { name: 'Search' });
		fireEvent.change(box, { target: { value: 'tok' } });
		expect(screen.queryByRole('option', { name: 'Europe/London' })).toBeNull();
		press(screen.getByRole('option', { name: 'Asia/Tokyo' }));
		await waitFor(() => expect(onChange).toHaveBeenCalledWith('Asia/Tokyo'));
		await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
		expect(onClose).not.toHaveBeenCalled();
	});

	it('clears a clearable field without opening it', () => {
		const onChange = vi.fn();
		render(
			<Select aria-label="Choice" clearable value="one" onChange={onChange} data={['one']} />,
		);
		press(screen.getByRole('button', { name: 'Clear' }));
		expect(onChange).toHaveBeenCalledWith(null);
		expect(screen.queryByRole('listbox')).toBeNull();
	});
});

describe('Autocomplete', () => {
	function Header() {
		const [value, setValue] = useState('');
		return (
			<Autocomplete
				aria-label="Header"
				value={value}
				onChange={setValue}
				data={['Accept', 'Authorization']}
			/>
		);
	}

	it('suggests as you type, accepts a suggestion and anything else', async () => {
		render(<Header />);
		const input = screen.getByRole('combobox', { name: 'Header' }) as HTMLInputElement;
		fireEvent.focus(input);
		fireEvent.change(input, { target: { value: 'auth' } });
		press(await screen.findByRole('option', { name: 'Authorization' }));
		await waitFor(() => expect(input.value).toBe('Authorization'));
		fireEvent.change(input, { target: { value: 'X-Custom' } });
		expect(input.value).toBe('X-Custom');
		expect(screen.queryByRole('option')).toBeNull();
	});
});
