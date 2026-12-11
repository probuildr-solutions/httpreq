/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
    alterTableOptionsSql,
    copyTableSql,
    createDatabaseSql,
    createExtensionSql,
    createSchemaSql,
    createUserSql,
    dropDatabaseSql,
    dropSchemaSql,
    dropUserSql,
    grantSql,
    maintenanceSql,
    postgresDialect,
    readQuery,
    revokeSql,
    showGrantsSql,
    type ReadQuery,
} from '@httpreq/db-admin';
import { isRelationalSession, type RelationalSession, type ResultEvent } from '@httpreq/db-core';
import { postgresProvider } from '@httpreq/postgres-engine';

/**
 * The administration statements against a real PostgreSQL server. No PostgreSQL ships with this
 * repository, so the suite runs only when `HTTPREQ_TEST_PG` names a server whose account may create
 * databases and roles, as `host:port:user:password:database` (for example
 * `127.0.0.1:5432:postgres:secret:postgres`). Everything it creates is dropped again.
 */
const target = process.env.HTTPREQ_TEST_PG?.split(':');
let session: RelationalSession | undefined;

const run = async (sql: string) => {
    const events: ResultEvent[] = [];
    for await (const event of session!.execute(sql)) events.push(event);
    return events;
};
const rowsOf = async (sql: string) =>
    (await run(sql)).flatMap((e) => (e.kind === 'rows' ? e.rows : []));

beforeAll(async () => {
    if (!target || target.length < 5) return;
    const [host, port, username, password, database] = target as [
        string,
        string,
        string,
        string,
        string,
    ];
    const connected = await postgresProvider
        .createConnector({
            engine: 'postgresql',
            host,
            port: Number(port),
            username,
            password,
            database,
            tls: { mode: 'prefer' },
            connectTimeoutMs: 10_000,
            queryTimeoutMs: 0,
            options: {},
        })
        .connect();
    if (!isRelationalSession(connected)) throw new Error('not relational');
    session = connected;
}, 60_000);
afterAll(async () => {
    await session?.close();
});

const live = (name: string, body: () => Promise<void>) =>
    it(
        name,
        async (context) => {
            if (!session) return context.skip();
            await body();
        },
        60_000,
    );

const d = postgresDialect;

describe('server administration against PostgreSQL', () => {
    live('every read query the administration screens use runs and answers', async () => {
        const queries: ReadQuery[] = [
            'databases',
            'users',
            'roleMembers',
            'variables',
            'status',
            'charsets',
            'collations',
            'extensions',
            'availableExtensions',
            'sequences',
            'schemas',
            'probe',
        ];
        for (const query of queries) {
            const events = await run(readQuery('postgresql', query)!);
            expect(
                events.some((e) => e.kind === 'columns'),
                query,
            ).toBe(true);
        }
        const tables = await run(readQuery('postgresql', 'tableStatus', { schema: 'public' })!);
        expect(tables.some((e) => e.kind === 'columns')).toBe(true);
    });

    live('creates and drops a schema and a database', async () => {
        await run('DROP SCHEMA IF EXISTS adm_schema CASCADE');
        await run(createSchemaSql(d, 'adm_schema'));
        expect(
            (await rowsOf("SELECT 1 FROM pg_namespace WHERE nspname = 'adm_schema'")).length,
        ).toBe(1);
        await run(dropSchemaSql(d, 'adm_schema'));
        await run('DROP DATABASE IF EXISTS adm_db');
        await run(
            createDatabaseSql(d, { name: 'adm_db', encoding: 'UTF8', template: 'template0' }),
        );
        expect((await rowsOf("SELECT 1 FROM pg_database WHERE datname = 'adm_db'")).length).toBe(1);
        await run(dropDatabaseSql(d, 'adm_db'));
    });

    live('creates a role, grants and revokes on a table, and drops it', async () => {
        await run('DROP TABLE IF EXISTS adm_t');
        await run('DROP ROLE IF EXISTS adm_role');
        await run('CREATE TABLE adm_t (id int PRIMARY KEY)');
        await run(createUserSql(d, { name: 'adm_role', password: "p'a\\ss", login: true }).sql);
        const scope = {
            level: 'table',
            schema: 'public',
            table: 'adm_t',
            grantee: { name: 'adm_role' },
        } as const;
        await run(grantSql(d, { ...scope, privileges: ['SELECT', 'INSERT'] }));
        const granted = (await rowsOf(showGrantsSql(d, { name: 'adm_role' }))).map((r) => r[2]);
        expect(granted).toEqual(expect.arrayContaining(['SELECT', 'INSERT']));
        await run(revokeSql(d, { ...scope, privileges: ['INSERT'] }));
        const after = (await rowsOf(showGrantsSql(d, { name: 'adm_role' }))).map((r) => r[2]);
        expect(after).not.toContain('INSERT');
        await run('DROP TABLE adm_t');
        await run(dropUserSql(d, { name: 'adm_role' }));
    });

    live('copies, comments and maintains a table', async () => {
        await run('DROP TABLE IF EXISTS adm_src');
        await run('DROP TABLE IF EXISTS adm_copy');
        await run('CREATE TABLE adm_src (id serial PRIMARY KEY, v text)');
        await run("INSERT INTO adm_src (v) VALUES ('a'), ('b')");
        const src = { schema: 'public', name: 'adm_src' };
        for (const sql of copyTableSql(
            d,
            src,
            { schema: 'public', name: 'adm_copy' },
            { structure: true, data: true },
        ))
            await run(sql);
        expect(await rowsOf('SELECT count(*) FROM adm_copy')).toEqual([[2n]]);
        for (const sql of alterTableOptionsSql(d, src, { comment: 'adm' })) await run(sql);
        expect((await rowsOf("SELECT obj_description('public.adm_src'::regclass)"))[0]![0]).toBe(
            'adm',
        );
        for (const op of ['analyze', 'vacuum', 'vacuum-analyze', 'reindex'] as const)
            for (const sql of maintenanceSql(d, op, [src])) await run(sql);
        await run('DROP TABLE adm_src');
        await run('DROP TABLE adm_copy');
    });

    live('installs and drops an extension when the server offers one', async () => {
        const available = await rowsOf(
            "SELECT 1 FROM pg_available_extensions WHERE name = 'pg_trgm'",
        );
        if (available.length === 0) return;
        await run(createExtensionSql(d, 'pg_trgm'));
        expect((await rowsOf("SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm'")).length).toBe(
            1,
        );
        await run('DROP EXTENSION pg_trgm');
    });
});
