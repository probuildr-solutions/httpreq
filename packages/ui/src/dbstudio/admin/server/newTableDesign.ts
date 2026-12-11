/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { emptyDesign, newColumnId, type TableDesign } from '@httpreq/db-admin';

/**
 * The design a new table starts from: an auto-numbered `id` and then as many blank text columns as
 * were asked for, to be named in the designer.
 */
export function newTableDesign(
    engine: 'mysql' | 'postgresql',
    scope: { database?: string; schema?: string },
    name: string,
    columns: number,
): TableDesign {
    const mysql = engine === 'mysql';
    const design: TableDesign = {
        ...emptyDesign(name),
        database: mysql ? scope.database : undefined,
        schema: mysql ? undefined : scope.schema,
    };
    design.columns = Array.from({ length: columns }, (_, index) =>
        index === 0
            ? {
                  id: newColumnId(),
                  name: 'id',
                  type: mysql ? 'int' : 'integer',
                  nullable: false,
                  autoIncrement: true,
              }
            : {
                  id: newColumnId(),
                  name: '',
                  type: mysql ? 'varchar' : 'character varying',
                  length: '255',
                  nullable: true,
              },
    );
    design.primaryKey = ['id'];
    return design;
}
