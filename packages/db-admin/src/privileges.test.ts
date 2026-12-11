/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import { dialectOf } from './dialect';
import { moveTableSql, privilegesOnSql } from './serverAdmin';

describe('privilegesOnSql', () => {
    it('quotes names, and adds the table level only for a table', () => {
        const database = privilegesOnSql(dialectOf('mysql'), { database: "o'brien" });
        expect(database).toContain("'o''brien' LIKE TABLE_SCHEMA");
        expect(database).not.toContain('TABLE_PRIVILEGES');
        expect(privilegesOnSql(dialectOf('mysql'), { database: 'a', table: 't' })).toContain(
            "TABLE_SCHEMA = 'a' AND TABLE_NAME = 't'",
        );
    });
});

describe('moveTableSql', () => {
    it('can rename while moving', () => {
        expect(moveTableSql(dialectOf('mysql'), { database: 'a', name: 't' }, 'b', 'u')).toBe(
            'RENAME TABLE `a`.`t` TO `b`.`u`;',
        );
    });
});
