/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { quoteName } from './engines';

export type SqlEngine = 'mysql' | 'postgresql';
export type StatementKind = 'select*' | 'select' | 'insert' | 'update' | 'delete';

/**
 * A starting statement for a table. UPDATE and DELETE match no row until their condition is
 * edited, and the values to fill in are not valid SQL, so pressing Go too early changes nothing.
 */
export const tableStatement = (
    engine: SqlEngine,
    kind: StatementKind,
    target: { schema?: string; table: string },
    columns: readonly string[],
): string => {
    const table = [engine === 'postgresql' ? target.schema : undefined, target.table]
        .filter((part): part is string => !!part)
        .map((part) => quoteName(engine, part))
        .join('.');
    const names = columns.map((column) => quoteName(engine, column));
    const always = engine === 'mysql' ? '1' : 'TRUE';
    const never = engine === 'mysql' ? '0' : 'FALSE';
    const values = names.map((_, i) => `[value-${i + 1}]`);
    switch (kind) {
        case 'select*':
            return `SELECT * FROM ${table} WHERE ${always};`;
        case 'select':
            return `SELECT ${names.join(', ') || '*'} FROM ${table} WHERE ${always};`;
        case 'insert':
            return `INSERT INTO ${table} (${names.join(', ')}) VALUES (${values.join(', ')});`;
        case 'update':
            return `UPDATE ${table} SET ${names.map((name, i) => `${name} = ${values[i]}`).join(', ')} WHERE ${never};`;
        case 'delete':
            return `DELETE FROM ${table} WHERE ${never};`;
    }
};

const KEYWORDS = new Set(
    'add all alter and as asc between by case create cross default delete desc distinct drop else end exists from full group having in inner insert into is join key left like limit not null offset on or order outer primary right select set table then union update values view when where with'.split(
        ' ',
    ),
);
/** Words that start a line of their own. */
const CLAUSES = new Set(
    'from where group having order limit offset union values set inner left right full cross join'.split(
        ' ',
    ),
);
const JOIN_PREFIX = new Set(['inner', 'left', 'right', 'full', 'cross', 'outer']);

/**
 * Upper-cases keywords and puts each clause on its own line. Strings, quoted names and comments
 * are left exactly as written; only letter case and white space between tokens change.
 */
export const formatSql = (sql: string): string => {
    const tokens =
        sql.match(
            /'(?:\\.|''|[^'\\])*'?|"(?:\\.|""|[^"\\])*"?|`(?:``|[^`])*`?|\$(\w*)\$[\s\S]*?\$\1\$|--[^\n]*|#[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|\w+|\s+|[\s\S]/g,
        ) ?? [];
    let out = '';
    let space = '';
    let previous = '';
    for (const token of tokens) {
        if (/^\s+$/.test(token)) {
            space ||= ' ';
            continue;
        }
        const word = token.toLowerCase();
        const clause =
            CLAUSES.has(word) &&
            !(word === 'join' && JOIN_PREFIX.has(previous)) &&
            previous !== 'delete' &&
            // LEFT(...) and RIGHT(...) are functions.
            previous !== 'select';
        if (out && (clause || previous === ';')) space = '\n';
        out += (out ? space : '') + (KEYWORDS.has(word) ? token.toUpperCase() : token);
        // A line comment keeps its line break, or it would swallow what follows.
        space = /^(--|#)/.test(token) ? '\n' : '';
        previous = word;
    }
    return out;
};
