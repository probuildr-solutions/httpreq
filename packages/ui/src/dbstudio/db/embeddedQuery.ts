/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { newQueryTabId, redactForHistory, useHistory, useQueries } from './queryStore';

/**
 * A query that lives inside a database or table screen rather than in the tab strip. It runs and
 * shows results exactly as a query tab does.
 */
export const createEmbeddedQuery = (input: {
    profileId: string;
    database?: string;
    schema?: string;
    title: string;
    text: string;
}): string => {
    const id = newQueryTabId();
    useQueries.setState((state) => ({
        tabs: {
            ...state.tabs,
            [id]: {
                id,
                title: input.title,
                profileId: input.profileId,
                database: input.database ?? null,
                schema: input.schema ?? null,
                text: input.text,
                savedText: input.text,
                source: null,
                runs: [],
                activeRun: null,
                log: [],
                bottom: 'results',
                explain: null,
                explainError: null,
                inTransaction: false,
                script: null,
                scriptId: null,
                running: false,
            },
        },
    }));
    return id;
};

const key = (scope: string) => `httpreq.dbstudio.autosql:${scope}`;

/**
 * Keeps what was last typed in a SQL box. Nothing is kept while history is off, nor a statement
 * that history would redact (one that carries a password).
 */
export const autoSaveSql = (scope: string, text: string) => {
    if (!useHistory.getState().enabled || !text.trim() || redactForHistory(text) !== text) return;
    try {
        localStorage.setItem(key(scope), text.slice(0, 100_000));
    } catch {
        // Storage is full or unavailable.
    }
};

export const autoSavedSql = (scope: string): string | null => {
    try {
        return localStorage.getItem(key(scope));
    } catch {
        return null;
    }
};
