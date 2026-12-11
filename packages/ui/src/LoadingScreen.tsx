/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { AppLogo } from './AppLogo';
import { Z_LAYERS } from './zLayers';

/**
 * The full-window loader: the app mark inside a turning ring. `apps/web/index.html` draws the same
 * picture before any script has run, so keep the two alike.
 */
export function LoadingScreen({ label = 'Loading workspace…' }: { label?: string }) {
    return (
        <div
            role="status"
            className="fixed inset-0 flex flex-col items-center justify-center gap-5 bg-surface text-fg"
            style={{ zIndex: Z_LAYERS.loading }}
        >
            <div className="relative grid size-24 place-items-center">
                <span
                    className="absolute inset-0 animate-spin rounded-full border-2 border-line border-t-accent motion-reduce:animate-none"
                    aria-hidden
                />
                <AppLogo size={44} />
            </div>
            <div className="flex flex-col items-center gap-1">
                <span className="text-base font-semibold" aria-hidden>
                    HttpReq
                </span>
                <span className="text-xs text-dimmed">{label}</span>
            </div>
        </div>
    );
}
