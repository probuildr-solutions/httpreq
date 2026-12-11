/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { IconChevronDown, IconChevronUp } from './icons';
import type { KeyboardEvent, ReactNode, Ref } from 'react';
import { findPattern, type FindOptions } from './findPattern';
import { ActionIcon, CloseButton, Text, TextInput, Tooltip, cx } from './kit';

interface Props {
    query: string;
    onQueryChange: (query: string) => void;
    options: FindOptions;
    onOptionsChange: (options: FindOptions) => void;
    /** Number of matches in the displayed response. */
    count: number;
    /** Zero-based index of the highlighted match. */
    current: number;
    onStep: (direction: 1 | -1) => void;
    /** Empties the box. */
    onClear: () => void;
    inputRef?: Ref<HTMLInputElement>;
    className?: string;
}

const SWITCHES: {
    key: keyof FindOptions;
    label: string;
    /** The letter that toggles it together with Alt. */
    shortcut: string;
    glyph: ReactNode;
}[] = [
    { key: 'matchCase', label: 'Match case', shortcut: 'c', glyph: 'Aa' },
    {
        key: 'wholeWord',
        label: 'Match whole word',
        shortcut: 'w',
        glyph: <span className="underline underline-offset-2">ab</span>,
    },
    { key: 'regex', label: 'Use regular expression', shortcut: 'r', glyph: '.*' },
];

/**
 * The find box in the response panel's heading: it searches whatever the body view shows (text,
 * JSON, XML, HTML, or the events of a stream). Enter and Shift+Enter step through the matches,
 * Alt+C, Alt+W and Alt+R flip the switches, and Esc empties it. The count and the arrows appear
 * once there is something to search for.
 */
export function ResponseSearch({
    query,
    onQueryChange,
    options,
    onOptionsChange,
    count,
    current,
    onStep,
    onClear,
    inputRef,
    className,
}: Props) {
    const toggle = (key: keyof FindOptions) =>
        onOptionsChange({ ...options, [key]: !options[key] });
    const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        const shortcut = event.altKey
            ? SWITCHES.find((item) => event.code === `Key${item.shortcut.toUpperCase()}`)
            : undefined;
        if (shortcut) {
            event.preventDefault();
            toggle(shortcut.key);
        } else if (event.key === 'Enter') {
            event.preventDefault();
            onStep(event.shiftKey ? -1 : 1);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            onClear();
        }
    };
    const invalid = !!query && !findPattern(query, options);
    const status = invalid
        ? 'Bad pattern'
        : count === 0
          ? 'No results'
          : `${current + 1} of ${count}`;

    return (
        // Where the heading is too narrow to hold it beside the tabs, it takes a row of its own.
        <div
            className={cx(
                'flex min-w-0 flex-[0_1_420px] items-center justify-end gap-0.5',
                '@max-[620px]/workbench-pane:order-last @max-[620px]/workbench-pane:basis-full @max-[620px]/workbench-pane:justify-start @max-[620px]/workbench-pane:bg-surface @max-[620px]/workbench-pane:py-1 @max-[620px]/workbench-pane:pl-2 @max-[620px]/workbench-pane:shadow-[0_-1px_0_var(--color-line)]',
                className,
            )}
            role="search"
        >
            <TextInput
                ref={inputRef}
                size="xs"
                // The compact box of an editor's filter field: 24px tall with the switches inside.
                className="mr-1 max-w-[260px] min-w-[130px] flex-1 @max-[620px]/workbench-pane:max-w-none [&>div]:h-6 [&>div]:min-h-0 [&>div]:rounded-xs [&>div]:border [&>div]:border-line [&>div]:bg-field [&>div:focus-within]:border-sash [&>div]:pr-0.5 [&>div]:pl-1.5 [&>div]:text-xs"
                aria-label="Search in response"
                aria-invalid={invalid || undefined}
                placeholder="Search"
                value={query}
                onChange={(event) => onQueryChange(event.currentTarget.value)}
                onKeyDown={onKeyDown}
                rightSection={
                    <span className="flex items-center gap-px">
                        {SWITCHES.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                aria-label={item.label}
                                aria-pressed={options[item.key]}
                                title={`${item.label} (Alt+${item.shortcut.toUpperCase()})`}
                                onClick={() => toggle(item.key)}
                                className="grid h-[18px] w-5 place-items-center rounded-xs border border-transparent text-[11px] text-dimmed hover:bg-hover hover:text-fg aria-pressed:border-sash aria-pressed:bg-sash/20 aria-pressed:text-fg"
                            >
                                {item.glyph}
                            </button>
                        ))}
                    </span>
                }
            />
            {query && (
                <>
                    <Text
                        size="xs"
                        className={cx(
                            'min-w-14 flex-none whitespace-nowrap tabular-nums',
                            invalid ? 'text-red-6' : 'text-dimmed',
                        )}
                        aria-live="polite"
                    >
                        {status}
                    </Text>
                    <Tooltip label="Previous match (Shift+Enter)">
                        <ActionIcon
                            size="sm"
                            aria-label="Previous match"
                            disabled={count === 0}
                            onClick={() => onStep(-1)}
                        >
                            <IconChevronUp size={15} />
                        </ActionIcon>
                    </Tooltip>
                    <Tooltip label="Next match (Enter)">
                        <ActionIcon
                            size="sm"
                            aria-label="Next match"
                            disabled={count === 0}
                            onClick={() => onStep(1)}
                        >
                            <IconChevronDown size={15} />
                        </ActionIcon>
                    </Tooltip>
                    <CloseButton aria-label="Clear search" onClick={onClear} />
                </>
            )}
        </div>
    );
}
