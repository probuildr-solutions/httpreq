/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from './kit';

const KEYBOARD_STEP = 16;

interface Props {
    label: string;
    /** The panel edge the handle sits on: its right edge grows it rightwards, its left, leftwards. */
    edge: 'left' | 'right';
    width: number;
    min: number;
    max: number;
    defaultWidth: number;
    /** The CSS variable that carries the width while the user drags. */
    cssVariable: string;
    clamp: (width: number) => number;
    onCommit: (width: number) => void;
}

/**
 * The drag handle of a side panel. While dragging, only a CSS variable changes, so nothing
 * re-renders; the width is committed to preferences once, on release.
 */
export function ColumnResizeHandle({
    label,
    edge,
    width,
    min,
    max,
    defaultWidth,
    cssVariable,
    clamp,
    onCommit,
}: Props) {
    const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null);
    const direction = edge === 'right' ? 1 : -1;

    const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = 'true';
        drag.current = { startX: event.clientX, startWidth: width, width };
        document.body.dataset.resizing = 'col';
    };
    const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
        if (!drag.current) return;
        const next = clamp(
            drag.current.startWidth + direction * (event.clientX - drag.current.startX),
        );
        drag.current.width = next;
        document.documentElement.style.setProperty(cssVariable, `${next}px`);
    };
    const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
        if (!drag.current) return;
        delete event.currentTarget.dataset.dragging;
        onCommit(drag.current.width);
        drag.current = null;
        delete document.body.dataset.resizing;
        // Let the shell pick up the committed width before removing the temporary override.
        requestAnimationFrame(() => document.documentElement.style.removeProperty(cssVariable));
    };
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            const step = event.key === 'ArrowRight' ? KEYBOARD_STEP : -KEYBOARD_STEP;
            onCommit(width + direction * step);
        }
    };

    return (
        <div
            role="separator"
            aria-orientation="vertical"
            aria-label={label}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={width}
            tabIndex={0}
            // Fills the gap beside the panel. Hidden where the panel is a slide-over and cannot be
            // resized.
            className={cx(
                'hr-sash absolute inset-y-0 z-[5] w-1 cursor-col-resize touch-none outline-none max-md:hidden',
                edge === 'right' ? '-right-[5px]' : '-left-[5px]',
            )}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={onKeyDown}
            onDoubleClick={() => onCommit(defaultWidth)}
        />
    );
}
