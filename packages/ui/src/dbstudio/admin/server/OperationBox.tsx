/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { FormEvent, ReactNode } from 'react';
import { Button, UnstyledButton } from '../../../kit';

/**
 * One operation: its fields, and a "Go" of its own that previews the statements. A box without
 * `onGo` is a plain group, such as a list of actions.
 */
export function OperationBox({
    title,
    onGo,
    disabled,
    children,
}: {
    title: string;
    onGo?: () => void;
    disabled?: boolean;
    children: ReactNode;
}) {
    const submit = (event: FormEvent) => {
        event.preventDefault();
        if (!disabled) onGo?.();
    };
    return (
        <section className="hr-db-box hr-db-operation" aria-label={title}>
            <form onSubmit={submit}>
                <div className="px-3.5 pt-3 pb-3.5">
                    <h3 className="hr-db-legend">{title}</h3>
                    <div className="flex flex-col items-start gap-2">{children}</div>
                </div>
                {onGo && (
                    <div className="flex justify-end border-t border-line bg-chrome px-3 py-1.5">
                        <Button type="submit" size="xs" disabled={disabled}>
                            Go
                        </Button>
                    </div>
                )}
            </form>
        </section>
    );
}

/** One action of a list, such as "Analyze table". */
export function OperationLink({
    label,
    description,
    danger,
    onClick,
}: {
    label: string;
    description?: string;
    danger?: boolean;
    onClick: () => void;
}) {
    return (
        <UnstyledButton
            className={`flex w-full items-baseline gap-3 border-b border-line py-1.5 text-left text-xs last:border-b-0 hover:bg-hover ${danger ? 'text-red-500' : ''}`}
            onClick={onClick}
        >
            <span className="w-44 flex-none font-medium">{label}</span>
            {description && <span className="min-w-0 flex-1 text-dimmed">{description}</span>}
        </UnstyledButton>
    );
}
