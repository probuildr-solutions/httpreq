/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import {
    alterDatabaseSql,
    alterTableOptionsSql,
    copyTableSql,
    createDatabaseSql,
    createExtensionSql,
    createSchemaSql,
    createUserSql,
    detectProvider,
    dropDatabaseSql,
    dropSchemaSql,
    dropUserSql,
    grantSql,
    killSessionSql,
    maintenanceOps,
    maintenanceSql,
    moveTableSql,
    mysqlDialect as my,
    postgresDialect as pg,
    readQuery,
    revokeSql,
    serverActions,
    setPasswordSql,
    setVariableSql,
    showGrantsSql,
    versionAtLeast,
    type ServerContext,
} from './index';

describe('databases', () => {
    it('creates a MySQL database with a character set and collation', () => {
        expect(
            createDatabaseSql(my, {
                name: 'shop',
                charset: 'utf8mb4',
                collation: 'utf8mb4_0900_ai_ci',
            }),
        ).toBe('CREATE DATABASE `shop` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;');
    });

    it('creates a PostgreSQL database with owner, template and encoding', () => {
        expect(
            createDatabaseSql(pg, {
                name: 'sh"op',
                owner: 'app',
                template: 'template0',
                encoding: 'UTF8',
                collation: 'en_US.UTF-8',
            }),
        ).toBe(
            `CREATE DATABASE "sh""op" OWNER "app" TEMPLATE "template0" ENCODING 'UTF8' LC_COLLATE 'en_US.UTF-8' LC_CTYPE 'en_US.UTF-8';`,
        );
    });

    it('refuses a collation that could carry code', () => {
        expect(() =>
            createDatabaseSql(my, { name: 'a', collation: 'x; DROP DATABASE b' }),
        ).toThrow();
    });

    it('drops, forcing only on PostgreSQL', () => {
        expect(dropDatabaseSql(my, 'a`b', { force: true })).toBe('DROP DATABASE `a``b`;');
        expect(dropDatabaseSql(pg, 'a', { force: true })).toBe('DROP DATABASE "a" WITH (FORCE);');
    });

    it('alters: MySQL changes defaults but cannot rename; PostgreSQL renames', () => {
        expect(alterDatabaseSql(my, 'a', { charset: 'latin1' })).toEqual([
            'ALTER DATABASE `a` CHARACTER SET latin1;',
        ]);
        expect(() => alterDatabaseSql(my, 'a', { rename: 'b' })).toThrow(/cannot rename/);
        expect(alterDatabaseSql(pg, 'a', { rename: 'b', owner: 'o' })).toEqual([
            'ALTER DATABASE "a" OWNER TO "o";',
            'ALTER DATABASE "a" RENAME TO "b";',
        ]);
    });
});

describe('schemas and extensions', () => {
    it('are PostgreSQL only', () => {
        expect(createSchemaSql(pg, 'sales', 'app')).toBe(
            'CREATE SCHEMA "sales" AUTHORIZATION "app";',
        );
        expect(dropSchemaSql(pg, 'sales', { cascade: true })).toBe('DROP SCHEMA "sales" CASCADE;');
        expect(dropSchemaSql(pg, 'sales')).toBe('DROP SCHEMA "sales" RESTRICT;');
        expect(() => createSchemaSql(my, 'x')).toThrow();
        expect(createExtensionSql(pg, 'pg_trgm', { schema: 'public' })).toBe(
            'CREATE EXTENSION IF NOT EXISTS "pg_trgm" SCHEMA "public";',
        );
        expect(() => createExtensionSql(my, 'x')).toThrow();
    });
});

describe('users and privileges', () => {
    it('hides the password in the preview but not in the statement that runs', () => {
        const mysql = createUserSql(my, { name: "o'neil", host: 'localhost', password: 'p@ss' });
        expect(mysql.sql).toBe(`CREATE USER 'o''neil'@'localhost' IDENTIFIED BY 'p@ss';`);
        expect(mysql.preview).toBe(`CREATE USER 'o''neil'@'localhost' IDENTIFIED BY '********';`);
        expect(mysql.preview).not.toContain('p@ss');
        const role = createUserSql(pg, { name: 'app', password: 'sec', createDb: true });
        expect(role.sql).toBe(`CREATE ROLE "app" WITH LOGIN CREATEDB PASSWORD 'sec';`);
        expect(role.preview).toContain("'********'");
    });

    it('refuses a MySQL password whose backslash would mean different things in different sql_modes', () => {
        expect(() => setPasswordSql(my, { name: 'a' }, 'x\\y')).toThrow(/backslash/);
        const stmt = setPasswordSql(my, { name: 'a' }, "it's");
        expect(stmt.sql).toBe("ALTER USER 'a'@'%' IDENTIFIED BY 'it''s';");
        expect(stmt.preview).toBe("ALTER USER 'a'@'%' IDENTIFIED BY '********';");
        // PostgreSQL strings are standard-conforming, so a backslash is plain there.
        expect(setPasswordSql(pg, { name: 'a' }, 'x\\y').sql).toBe(
            `ALTER ROLE "a" WITH PASSWORD 'x\\y';`,
        );
    });

    it('refuses account names it cannot quote safely', () => {
        expect(() => dropUserSql(my, { name: 'a\\b' })).toThrow();
        expect(() => dropUserSql(my, { name: '' })).toThrow();
        expect(dropUserSql(my, { name: 'a' })).toBe("DROP USER 'a'@'%';");
        expect(dropUserSql(pg, { name: 'a' })).toBe('DROP ROLE "a";');
    });

    it('builds grants and revokes at each level', () => {
        expect(
            grantSql(my, {
                privileges: ['select', 'insert'],
                level: 'database',
                database: 'shop',
                grantee: { name: 'app', host: '%' },
                withGrantOption: true,
            }),
        ).toBe("GRANT SELECT, INSERT ON `shop`.* TO 'app'@'%' WITH GRANT OPTION;");
        expect(
            revokeSql(my, {
                privileges: ['SELECT'],
                level: 'table',
                database: 'shop',
                table: 't',
                grantee: { name: 'app' },
            }),
        ).toBe("REVOKE SELECT ON `shop`.`t` FROM 'app'@'%';");
        expect(
            grantSql(pg, {
                privileges: ['SELECT'],
                level: 'table',
                schema: 'public',
                table: 't',
                grantee: { name: 'app' },
            }),
        ).toBe('GRANT SELECT ON TABLE "public"."t" TO "app";');
        expect(
            grantSql(pg, {
                privileges: ['USAGE'],
                level: 'schema',
                schema: 's',
                grantee: { name: 'app' },
            }),
        ).toBe('GRANT USAGE ON SCHEMA "s" TO "app";');
    });

    it('never interpolates a privilege that is not on the list', () => {
        expect(() =>
            grantSql(my, {
                privileges: ['SELECT ON *.* TO x; --'],
                level: 'global',
                grantee: { name: 'a' },
            }),
        ).toThrow(/Not a privilege/);
        expect(() =>
            grantSql(pg, {
                privileges: ['SUPERUSER'],
                level: 'database',
                database: 'd',
                grantee: { name: 'a' },
            }),
        ).toThrow();
        expect(() =>
            grantSql(pg, { privileges: ['SELECT'], level: 'global', grantee: { name: 'a' } }),
        ).toThrow();
        expect(() =>
            grantSql(my, { privileges: [], level: 'global', grantee: { name: 'a' } }),
        ).toThrow();
    });

    it('shows grants with the right statement', () => {
        expect(showGrantsSql(my, { name: 'a', host: 'h' })).toBe("SHOW GRANTS FOR 'a'@'h'");
        expect(showGrantsSql(pg, { name: "a'b" })).toContain("grantee = 'a''b'");
    });
});

describe('variables and sessions', () => {
    it('sets a variable, reloading on PostgreSQL', () => {
        expect(setVariableSql(my, 'max_connections', '300')).toEqual([
            'SET GLOBAL max_connections = 300;',
        ]);
        expect(setVariableSql(my, 'sql_mode', 'STRICT_ALL_TABLES')).toEqual([
            "SET GLOBAL sql_mode = 'STRICT_ALL_TABLES';",
        ]);
        expect(setVariableSql(pg, 'work_mem', '4MB')).toEqual([
            `ALTER SYSTEM SET work_mem = '4MB';`,
            'SELECT pg_reload_conf();',
        ]);
        expect(() => setVariableSql(my, 'x; DROP', '1')).toThrow();
    });

    it('kills a query or a connection by numeric id only', () => {
        expect(killSessionSql(my, '12')).toBe('KILL QUERY 12;');
        expect(killSessionSql(my, '12', 'connection')).toBe('KILL 12;');
        expect(killSessionSql(pg, '34')).toBe('SELECT pg_cancel_backend(34);');
        expect(killSessionSql(pg, '34', 'connection')).toBe('SELECT pg_terminate_backend(34);');
        expect(() => killSessionSql(my, '1; DROP')).toThrow();
    });
});

describe('table operations', () => {
    it('copies structure and data for each engine', () => {
        expect(
            copyTableSql(
                my,
                { database: 'a', name: 't' },
                { database: 'a', name: 't2' },
                { structure: true, data: true },
            ),
        ).toEqual([
            'CREATE TABLE `a`.`t2` LIKE `a`.`t`;',
            'INSERT INTO `a`.`t2` SELECT * FROM `a`.`t`;',
        ]);
        expect(
            copyTableSql(
                pg,
                { schema: 's', name: 't' },
                { schema: 's', name: 't2' },
                { structure: true, data: false },
            ),
        ).toEqual(['CREATE TABLE "s"."t2" (LIKE "s"."t" INCLUDING ALL);']);
        expect(() =>
            copyTableSql(pg, { name: 't' }, { name: 't' }, { structure: true, data: true }),
        ).toThrow();
        expect(() =>
            copyTableSql(pg, { name: 't' }, { name: 'u' }, { structure: false, data: false }),
        ).toThrow();
    });

    it('moves a table between databases or schemas', () => {
        expect(moveTableSql(my, { database: 'a', name: 't' }, 'b')).toBe(
            'RENAME TABLE `a`.`t` TO `b`.`t`;',
        );
        expect(moveTableSql(pg, { schema: 'a', name: 't' }, 'b')).toBe(
            'ALTER TABLE "a"."t" SET SCHEMA "b";',
        );
    });

    it('changes table options', () => {
        expect(
            alterTableOptionsSql(
                my,
                { database: 'a', name: 't' },
                { engine: 'innodb', collation: 'utf8mb4_bin', comment: "it's", autoIncrement: 100 },
            ),
        ).toEqual([
            "ALTER TABLE `a`.`t` ENGINE = InnoDB COLLATE = utf8mb4_bin AUTO_INCREMENT = 100 COMMENT = 'it''s';",
        ]);
        expect(() => alterTableOptionsSql(my, { name: 't' }, { engine: 'X; DROP' })).toThrow(
            /Unknown storage engine/,
        );
        expect(alterTableOptionsSql(pg, { schema: 's', name: 't' }, { comment: 'x' })).toEqual([
            `COMMENT ON TABLE "s"."t" IS 'x';`,
        ]);
        expect(alterTableOptionsSql(pg, { name: 't' }, { comment: '' })).toEqual([
            'COMMENT ON TABLE "t" IS NULL;',
        ]);
        expect(() => alterTableOptionsSql(pg, { name: 't' }, { engine: 'InnoDB' })).toThrow();
    });

    it('offers each engine only its own maintenance', () => {
        expect(maintenanceOps('mysql').map((m) => m.op)).toContain('optimize');
        expect(maintenanceOps('mysql').map((m) => m.op)).not.toContain('vacuum');
        expect(maintenanceOps('postgresql').map((m) => m.op)).toContain('vacuum-full');
        expect(
            maintenanceSql(my, 'optimize', [
                { database: 'a', name: 't' },
                { database: 'a', name: 'u' },
            ]),
        ).toEqual(['OPTIMIZE TABLE `a`.`t`, `a`.`u`;']);
        expect(
            maintenanceSql(pg, 'vacuum-full', [
                { schema: 's', name: 't' },
                { schema: 's', name: 'u' },
            ]),
        ).toEqual(['VACUUM (FULL) "s"."t";', 'VACUUM (FULL) "s"."u";']);
        expect(() => maintenanceSql(my, 'vacuum', [{ name: 't' }])).toThrow();
        expect(() => maintenanceSql(pg, 'optimize', [{ name: 't' }])).toThrow();
        expect(() => maintenanceSql(pg, 'analyze', [])).toThrow();
    });
});

describe('what the server reports', () => {
    it('has a read query for every screen that applies to an engine, and null otherwise', () => {
        expect(readQuery('mysql', 'databases')).toContain('information_schema.SCHEMATA');
        expect(readQuery('postgresql', 'databases')).toContain('pg_database');
        expect(readQuery('mysql', 'extensions')).toBeNull();
        expect(readQuery('postgresql', 'engines')).toBeNull();
        expect(readQuery('mysql', 'tableStatus')).toBeNull();
        expect(readQuery('mysql', 'tableStatus', { database: "o'x" })).toContain("'o''x'");
        expect(readQuery('postgresql', 'sequences', { schema: 'public' })).toContain(
            "schemaname = 'public'",
        );
    });

    it('compares versions', () => {
        expect(versionAtLeast('8.0.35-log', '8.0.0')).toBe(true);
        expect(versionAtLeast('5.7.44', '8.0.0')).toBe(false);
        expect(versionAtLeast('16.2 (Debian)', '13')).toBe(true);
    });

    it('recognizes managed services without trusting a name alone', () => {
        expect(detectProvider({ host: 'db.abc.us-east-1.rds.amazonaws.com' })).toBe('aws-rds');
        expect(detectProvider({ host: 'x.cluster-abc.us-east-1.rds.amazonaws.com' })).toBe(
            'aws-aurora',
        );
        expect(detectProvider({ aurora: true })).toBe('aws-aurora');
        expect(detectProvider({ host: 'x.postgres.database.azure.com' })).toBe('azure');
        expect(detectProvider({ cloudSqlMarker: true })).toBe('google-cloud-sql');
        expect(detectProvider({ host: 'localhost', directory: '/usr' })).toBe('self-managed');
    });

    it('explains what is unavailable', () => {
        const base: ServerContext = {
            engine: 'mysql',
            product: 'MySQL',
            version: '8.0.35',
            provider: 'self-managed',
        };
        const mysql = serverActions(base);
        expect(mysql.engines.available).toBe(true);
        expect(mysql.extensions.available).toBe(false);
        expect(mysql.extensions.reason).toMatch(/PostgreSQL/);
        const rds = serverActions({
            ...base,
            engine: 'postgresql',
            product: 'PostgreSQL',
            provider: 'aws-rds',
        });
        expect(rds.setVariables.available).toBe(false);
        expect(rds.setVariables.reason).toMatch(/Amazon RDS/);
        expect(rds.extensions.available).toBe(true);
        const limited = serverActions({
            ...base,
            permissions: { read: true, write: true, schema: false },
        });
        expect(limited.createDatabase.available).toBe(false);
        expect(limited.createDatabase.reason).toMatch(/not allowed/);
    });
});
