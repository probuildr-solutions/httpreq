/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import {
	Combobox,
	ComboboxInput,
	ComboboxOption,
	ComboboxOptions,
	Listbox,
	ListboxButton,
	ListboxOption,
	ListboxOptions,
	Popover,
	PopoverButton,
	PopoverPanel,
} from '@headlessui/react';
import {
	Fragment,
	forwardRef,
	useId,
	useMemo,
	useRef,
	useState,
	type ComponentPropsWithoutRef,
	type ReactNode,
} from 'react';
import { IconCheck, IconChevronDown, IconX } from '../icons';
import { cx } from './cx';
import { controlSize, inputFrame, type FieldSize } from './fieldStyles';
import { InputWrapper } from './fields';

/** One choice in a list: the stored value and the text shown for it. */
export interface SelectOption {
	value: string;
	label: string;
	disabled?: boolean;
	/** Heading the option is listed under; options of one group must be next to each other. */
	group?: string;
}

/** Options may be given as plain strings when value and label are the same. */
export type SelectData = Array<string | SelectOption>;

const normalize = (data: SelectData): SelectOption[] =>
	data.map((entry) => (typeof entry === 'string' ? { value: entry, label: entry } : entry));

/*
 * The dropdowns are Headless UI's: `Listbox` for a plain list, `Combobox` in a `Popover` for a
 * searchable one, and `Combobox` for suggestions. Their popups are never modal, so a list opened
 * inside a dialog leaves the dialog to manage focus.
 */
const ANCHOR = { to: 'bottom start', gap: 4, padding: 6 } as const;

const PANEL =
	'z-[1000] rounded-sm border border-line bg-surface shadow-popup outline-none [--anchor-max-height:280px]';

/** At least as wide as the control it hangs from. */
const popupWidth = (anchor: '--button-width' | '--input-width', menuWidth?: number) => ({
	minWidth: menuWidth ? `max(var(${anchor}), ${menuWidth}px)` : `var(${anchor})`,
});

/** One row of a list; Headless UI marks it with the data attributes styled here. */
const rowClass = (indent?: boolean) =>
	cx(
		'flex cursor-pointer items-center gap-2 rounded-xs py-1.5 pr-2.5 text-sm',
		indent ? 'pl-6' : 'pl-2.5',
		'data-[focus]:bg-hover data-[selected]:bg-primary-soft data-[selected]:text-primary-text',
		'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
	);

interface ComboboxFieldProps {
	label?: ReactNode;
	description?: ReactNode;
	error?: ReactNode;
	size?: FieldSize;
	variant?: 'default' | 'unstyled';
	/** Classes for the control itself; `className` styles the labelled wrapper. */
	inputClassName?: string;
	/** Minimum width of the popup in pixels. */
	menuWidth?: number;
}

export interface SelectProps
	extends
		ComboboxFieldProps,
		Omit<ComponentPropsWithoutRef<'button'>, 'value' | 'onChange' | 'size'> {
	data: SelectData;
	value: string | null;
	onChange: (value: string | null) => void;
	placeholder?: string;
	/** Shows a button that clears the selection. */
	clearable?: boolean;
	withCheckIcon?: boolean;
	/** Puts a search box at the top of the list that narrows the options as you type. */
	searchable?: boolean;
	renderOption?: (option: SelectOption) => ReactNode;
	/** Inline style for the trigger, used to colour it by its value. */
	triggerStyle?: ComponentPropsWithoutRef<'button'>['style'];
}

/** The rows of a list, with a heading where a new group starts. */
function Rows({
	options,
	render,
}: {
	options: SelectOption[];
	render: (option: SelectOption) => ReactNode;
}) {
	return options.map((option, index) => (
		<Fragment key={option.value}>
			{option.group && option.group !== options[index - 1]?.group && (
				<div role="presentation" className="px-2.5 pt-1.5 pb-0.5 text-sm font-semibold">
					{option.group}
				</div>
			)}
			{render(option)}
		</Fragment>
	));
}

/** A drop-down list for choosing one value from a fixed set. Arrow keys move; Enter picks. */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
	{
		data,
		value,
		onChange,
		placeholder,
		clearable,
		withCheckIcon = true,
		searchable,
		renderOption,
		label,
		description,
		error,
		size = 'sm',
		variant = 'default',
		inputClassName,
		menuWidth,
		triggerStyle,
		className,
		disabled,
		id,
		...props
	},
	ref,
) {
	const all = useMemo(() => normalize(data), [data]);
	const selected = all.find((option) => option.value === value);
	const [query, setQuery] = useState('');
	// What is listed: everything, or what the search box matches.
	const options = useMemo(() => {
		const needle = query.trim().toLowerCase();
		return needle
			? all.filter(
					(option) =>
						option.label.toLowerCase().includes(needle) ||
						option.group?.toLowerCase().includes(needle),
				)
			: all;
	}, [all, query]);
	const generated = useId();
	const buttonId = id ?? generated;
	const clear = clearable && !!selected && !disabled;

	const trigger = {
		...props,
		ref,
		id: buttonId,
		role: 'combobox',
		'aria-haspopup': 'listbox' as const,
		'aria-invalid': error ? true : undefined,
		disabled,
		style: triggerStyle,
		className: cx(
			'flex w-full items-center gap-1.5 text-left outline-none',
			controlSize(size, variant),
			inputFrame(variant, !!error, size),
			'focus-visible:border-primary',
			disabled && 'opacity-60',
			inputClassName,
		),
	};
	const face = (
		<>
			<span className={cx('min-w-0 flex-1 truncate', !selected && 'text-placeholder')}>
				{selected ? selected.label : placeholder}
			</span>
			{clear ? (
				// Room for the clear button, which sits over the trigger rather than inside it.
				<span aria-hidden className="w-3.5 shrink-0" />
			) : (
				<IconChevronDown
					size={size === 'toolbar' ? 13 : 14}
					aria-hidden
					className="shrink-0 text-dimmed"
				/>
			)}
		</>
	);
	const content = (option: SelectOption) => (
		<>
			<span className="min-w-0 flex-1 truncate">
				{renderOption ? renderOption(option) : option.label}
			</span>
			{withCheckIcon && option.value === value && (
				<IconCheck size={14} aria-hidden className="shrink-0" />
			)}
		</>
	);
	const clearButton = clear && (
		<button
			type="button"
			aria-label="Clear"
			className="absolute top-1/2 right-2 flex -translate-y-1/2 text-dimmed hover:text-fg"
			onClick={() => onChange(null)}
		>
			<IconX size={13} aria-hidden />
		</button>
	);

	return (
		<InputWrapper
			label={label}
			description={description}
			error={error}
			labelProps={{ htmlFor: buttonId }}
			className={className}
		>
			{searchable ? (
				<Popover className="relative flex">
					<PopoverButton {...trigger}>{face}</PopoverButton>
					{clearButton}
					<PopoverPanel
						anchor={ANCHOR}
						focus
						style={popupWidth('--button-width', menuWidth)}
						className={cx(PANEL, 'flex flex-col overflow-hidden!')}
					>
						{({ close }) => (
							<Combobox
								immediate
								value={selected ?? null}
								by="value"
								onChange={(option: SelectOption | null) => {
									if (!option) return;
									onChange(option.value);
									close();
								}}
							>
								<div className="border-b border-line p-1.5">
									<ComboboxInput
										autoFocus
										aria-label="Search"
										placeholder="Search"
										autoComplete="off"
										spellCheck={false}
										value={query}
										onChange={(event) => setQuery(event.target.value)}
										onKeyDown={(event) => {
											// One press closes the whole popup, not just the list in it.
											if (event.key !== 'Escape') return;
											event.preventDefault();
											event.stopPropagation();
											close();
										}}
										onBlur={() => setQuery('')}
										className="h-6 w-full rounded-xs border border-line bg-field px-2 text-xs outline-none placeholder:text-placeholder focus:border-primary"
									/>
								</div>
								<ComboboxOptions static className="min-h-0 overflow-y-auto p-1">
									{options.length === 0 && (
										<div className="px-2.5 py-2 text-xs text-dimmed">
											Nothing matches.
										</div>
									)}
									<Rows
										options={options}
										render={(option) => (
											<ComboboxOption
												value={option}
												disabled={option.disabled}
												className={rowClass(!!option.group)}
											>
												{content(option)}
											</ComboboxOption>
										)}
									/>
								</ComboboxOptions>
							</Combobox>
						)}
					</PopoverPanel>
				</Popover>
			) : (
				<Listbox value={value} onChange={onChange} disabled={disabled}>
					<div className="relative flex">
						<ListboxButton {...trigger}>{face}</ListboxButton>
						{clearButton}
					</div>
					<ListboxOptions
						anchor={ANCHOR}
						modal={false}
						style={popupWidth('--button-width', menuWidth)}
						className={cx(PANEL, 'overflow-y-auto p-1')}
					>
						<Rows
							options={options}
							render={(option) => (
								<ListboxOption
									value={option.value}
									disabled={option.disabled}
									className={rowClass(!!option.group)}
								>
									{content(option)}
								</ListboxOption>
							)}
						/>
					</ListboxOptions>
				</Listbox>
			)}
		</InputWrapper>
	);
});

export interface AutocompleteProps
	extends
		ComboboxFieldProps,
		Omit<ComponentPropsWithoutRef<'input'>, 'value' | 'onChange' | 'size'> {
	data: string[];
	value: string;
	onChange: (value: string) => void;
	/** At most this many suggestions are shown. */
	limit?: number;
}

/** A text field that suggests values from a list as the user types, but accepts anything. */
export const Autocomplete = forwardRef<HTMLInputElement, AutocompleteProps>(function Autocomplete(
	{
		data,
		value,
		onChange,
		limit = 8,
		label,
		description,
		error,
		size = 'sm',
		variant = 'default',
		inputClassName,
		menuWidth,
		className,
		...props
	},
	ref,
) {
	const suggestions = useMemo(() => {
		const needle = value.trim().toLowerCase();
		return data
			.filter((entry) => entry.toLowerCase().includes(needle) && entry !== value)
			.slice(0, limit);
	}, [data, value, limit]);

	return (
		<InputWrapper label={label} description={description} error={error} className={className}>
			<Combobox
				immediate
				value={value}
				onChange={(next: string | null) => next !== null && onChange(next)}
			>
				{/* The frame is the input itself, so the list lines up with the whole field. */}
				<ComboboxInput
					ref={ref}
					autoComplete="off"
					{...props}
					value={value}
					onChange={(event) => onChange(event.currentTarget.value)}
					className={cx(
						'w-full min-w-0 outline-none',
						controlSize(size, variant),
						inputFrame(variant, !!error),
						inputClassName,
					)}
				/>
				{suggestions.length > 0 && (
					<ComboboxOptions
						anchor={ANCHOR}
						modal={false}
						style={popupWidth('--input-width', menuWidth)}
						className={cx(PANEL, 'overflow-y-auto p-1')}
					>
						{suggestions.map((entry) => (
							<ComboboxOption key={entry} value={entry} className={rowClass()}>
								<span className="min-w-0 flex-1 truncate">{entry}</span>
							</ComboboxOption>
						))}
					</ComboboxOptions>
				)}
			</Combobox>
		</InputWrapper>
	);
});

/** A text field that turns each confirmed entry into a removable chip. */
export function TagsInput({
	value,
	onChange,
	placeholder,
	label,
	description,
	error,
	size = 'sm',
	className,
}: ComboboxFieldProps & {
	value: string[];
	onChange: (value: string[]) => void;
	placeholder?: string;
	className?: string;
}) {
	const [draft, setDraft] = useState('');
	const input = useRef<HTMLInputElement>(null);

	const commit = () => {
		const next = draft.trim();
		setDraft('');
		if (next && !value.includes(next)) onChange([...value, next]);
	};

	return (
		<InputWrapper label={label} description={description} error={error} className={className}>
			<div
				onClick={() => input.current?.focus()}
				className={cx(
					'flex flex-wrap items-center gap-1 py-1',
					controlSize(size, 'default'),
					inputFrame('default', !!error),
				)}
			>
				{value.map((tag) => (
					<span
						key={tag}
						className="inline-flex items-center gap-1 rounded-xs bg-neutral-soft px-1.5 text-xs"
					>
						{tag}
						<button
							type="button"
							aria-label={`Remove ${tag}`}
							className="flex text-dimmed hover:text-fg"
							onClick={() => onChange(value.filter((entry) => entry !== tag))}
						>
							<IconX size={11} aria-hidden />
						</button>
					</span>
				))}
				<input
					ref={input}
					value={draft}
					placeholder={value.length ? undefined : placeholder}
					onChange={(event) => setDraft(event.currentTarget.value)}
					onBlur={commit}
					onKeyDown={(event) => {
						if (event.key === 'Enter' || event.key === ',') {
							event.preventDefault();
							commit();
						} else if (event.key === 'Backspace' && !draft && value.length) {
							onChange(value.slice(0, -1));
						}
					}}
					className="min-w-24 flex-1 border-0 bg-transparent px-1 text-inherit outline-none"
				/>
			</div>
		</InputWrapper>
	);
}
