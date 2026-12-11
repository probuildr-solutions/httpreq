/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import { formatSql, tableStatement } from './sqlText';

describe('formatSql', () => {
    it('upper-cases keywords and breaks before clauses', () => {
        expect(formatSql('select a, b from t left join u on u.id=t.id where a = 1;')).toBe(
            'SELECT a, b\nFROM t\nLEFT JOIN u ON u.id=t.id\nWHERE a = 1;',
        );
    });

    it('leaves strings, quoted names and comments as written', () => {
        const sql = "select 'from  where', `order` from t -- select this\nwhere x = 1";
        expect(formatSql(sql)).toBe(
            "SELECT 'from  where', `order`\nFROM t -- select this\nWHERE x = 1",
        );
    });
});

describe('tableStatement', () => {
    it('quotes names for the engine and changes no row as written', () => {
        expect(tableStatement('mysql', 'delete', { table: 'teste' }, ['id'])).toBe(
            'DELETE FROM `teste` WHERE 0;',
        );
        expect(
            tableStatement('postgresql', 'update', { schema: 'public', table: 't' }, ['id']),
        ).toBe('UPDATE "public"."t" SET "id" = [value-1] WHERE FALSE;');
    });
});
