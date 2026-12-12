/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

export function Count({ value }: { value: number }) {
	return value > 0 ? (
		<span
			className="ml-1 inline-grid h-[17px] min-w-[17px] place-items-center rounded-[9px] bg-primary-soft px-[5px] text-[10.5px] leading-none font-semibold text-primary-text"
			aria-label={`${value} enabled`}
		>
			{value}
		</span>
	) : null;
}
