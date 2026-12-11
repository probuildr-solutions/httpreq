/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

/** The three switches of the response search, as in a code editor's find box. */
export interface FindOptions {
    matchCase: boolean;
    wholeWord: boolean;
    regex: boolean;
}

export const DEFAULT_FIND_OPTIONS: FindOptions = {
    matchCase: false,
    wholeWord: false,
    regex: false,
};

/**
 * The global pattern a query stands for under these options, or `null` when there is nothing to
 * search for: an empty query, or a regular expression that does not parse.
 */
export function findPattern(query: string, options: FindOptions): RegExp | null {
    if (!query) return null;
    const source = options.regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const flags = options.matchCase ? 'g' : 'gi';
    try {
        // Checked on its own first, so the word guards cannot make a broken pattern parse.
        const pattern = new RegExp(source, flags);
        return options.wholeWord ? new RegExp(`(?<!\\w)(?:${source})(?!\\w)`, flags) : pattern;
    } catch {
        return null;
    }
}
