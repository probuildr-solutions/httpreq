/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { ReactNode } from 'react';
import { cx } from '../../../kit';

/** A boxed group of fields with its title on a tab over the top edge. */
export function DbBox({
    title,
    icon,
    children,
    className,
}: {
    title: string;
    icon?: ReactNode;
    children: ReactNode;
    className?: string;
}) {
    return (
        <section className={cx('hr-db-box', className)} aria-label={title}>
            <h3 className="hr-db-legend">
                {icon}
                {title}
            </h3>
            {children}
        </section>
    );
}
