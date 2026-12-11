/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import type { ObjectName, SqlDialect } from './dialect';

/**
 * Server, database and table administration for MySQL/MariaDB and PostgreSQL: the queries that
 * read what the administration screens show, and the statements those screens preview and run.
 * Like the rest of this package nothing here talks to a server; every function takes a dialect or
 * an engine and returns text, so the output is unit tested and the UI never writes SQL itself.
 *
 * Words that cannot be quoted (privilege names, maintenance operations, engines) are checked
 * against allow-lists instead of being interpolated, and names go through the dialect's quoting.
 */

/* ---------- Server context and what it allows ---------- */

export type CloudProvider =
    'aws-rds' | 'aws-aurora' | 'azure' | 'google-cloud-sql' | 'self-managed';

export const CLOUD_LABEL: Record<CloudProvider, string> = {
    'aws-rds': 'Amazon RDS',
    'aws-aurora': 'Amazon Aurora',
    azure: 'Azure Database',
    'google-cloud-sql': 'Google Cloud SQL',
    'self-managed': 'Self-managed',
};

/** Values read from the server that give a managed service away. All optional. */
export interface ProviderProbe {
    host?: string;
    /** `@@basedir` (MySQL) or `data_directory` (PostgreSQL). */
    directory?: string;
    /** `@@version_comment`, or PostgreSQL's `version()` text. */
    versionText?: string;
    /** `@@aurora_version` or `aurora_version()` answered. */
    aurora?: boolean;
    /** `rds.extensions` setting or the `rds_superuser` role exists. */
    rdsMarker?: boolean;
    /** `azure.extensions` setting exists. */
    azureMarker?: boolean;
    /** `cloudsql.*` settings or the `cloudsqlsuperuser` role exists. */
    cloudSqlMarker?: boolean;
}

/** Best guess of where the server runs, from what it reports. Never an authorization decision. */
export const detectProvider = (probe: ProviderProbe): CloudProvider => {
    const host = (probe.host ?? '').toLowerCase();
    const text = `${probe.directory ?? ''} ${probe.versionText ?? ''}`.toLowerCase();
    if (probe.aurora || host.includes('.cluster-') || text.includes('aurora')) return 'aws-aurora';
    if (probe.rdsMarker || host.endsWith('.rds.amazonaws.com') || text.includes('rdsdbbin'))
        return 'aws-rds';
    if (
        probe.azureMarker ||
        host.endsWith('.mysql.database.azure.com') ||
        host.endsWith('.postgres.database.azure.com')
    )
        return 'azure';
    if (probe.cloudSqlMarker || text.includes('cloudsql')) return 'google-cloud-sql';
    return 'self-managed';
};

export interface ServerContext {
    engine: 'mysql' | 'postgresql';
    /** `MySQL`, `MariaDB`, `PostgreSQL`. */
    product: string;
    version: string;
    provider: CloudProvider;
    permissions?: { read: boolean; write: boolean; schema: boolean; grants?: string[] };
}

/** The numeric parts of a version string (`8.0.35-log` gives `[8, 0, 35]`). */
export const versionParts = (version: string): number[] => {
    const match = /(\d+)(?:\.(\d+))?(?:\.(\d+))?/.exec(version);
    return match ? [match[1], match[2] ?? '0', match[3] ?? '0'].map(Number) : [0, 0, 0];
};

/** True when `version` is at least `minimum` (both `major.minor.patch` text). */
export const versionAtLeast = (version: string, minimum: string): boolean => {
    const a = versionParts(version);
    const b = versionParts(minimum);
    for (let i = 0; i < 3; i++) {
        if (a[i]! !== b[i]!) return a[i]! > b[i]!;
    }
    return true;
};

export const isMariaDb = (product: string): boolean => /maria/i.test(product);

export interface AdminAvailability {
    available: boolean;
    /** Why it is unavailable, in words fit for a tooltip; absent when available. */
    reason?: string;
}

export type ServerAction =
    | 'databases'
    | 'createDatabase'
    | 'dropDatabase'
    | 'alterDatabase'
    | 'users'
    | 'manageUsers'
    | 'privileges'
    | 'status'
    | 'variables'
    | 'setVariables'
    | 'processes'
    | 'killProcess'
    | 'engines'
    | 'charsets'
    | 'extensions'
    | 'sequences'
    | 'schemas'
    | 'maintenance';

const YES: AdminAvailability = { available: true };
const NO = (reason: string): AdminAvailability => ({ available: false, reason });

/**
 * Which server-level actions to offer, with a reason for each one that is missing. It reflects the
 * engine, the version, the managed service and what the account is known to be allowed to do; it
 * can only hide what is certainly wrong, because a grant the probe could not read may still allow
 * the action, and the server has the last word.
 */
export const serverActions = (ctx: ServerContext): Record<ServerAction, AdminAvailability> => {
    const mysql = ctx.engine === 'mysql';
    const managed = ctx.provider !== 'self-managed';
    const where = CLOUD_LABEL[ctx.provider];
    const canSchema = ctx.permissions ? ctx.permissions.schema : true;
    const noSchema = canSchema ? YES : NO('This account is not allowed to change schema.');
    const notPostgres = (what: string) => NO(`${what} exist only in PostgreSQL.`);
    const notMysql = (what: string) => NO(`${what} exist only in MySQL and MariaDB.`);
    return {
        databases: YES,
        createDatabase: noSchema,
        dropDatabase: noSchema,
        alterDatabase: noSchema,
        users: YES,
        manageUsers: managed
            ? {
                  available: true,
                  reason: `${where} limits account management to what its admin role may do.`,
              }
            : YES,
        privileges: YES,
        status: YES,
        variables: YES,
        setVariables: managed
            ? NO(`${where} changes server settings through its parameter groups, not SQL.`)
            : YES,
        processes: YES,
        killProcess: YES,
        engines: mysql ? YES : notMysql('Storage engines'),
        charsets: mysql ? YES : NO('PostgreSQL sets the encoding per database; see Databases.'),
        extensions: mysql ? notPostgres('Extensions') : YES,
        sequences: mysql ? notPostgres('Sequences') : YES,
        schemas: mysql ? NO('MySQL calls a schema a database; see Databases.') : YES,
        maintenance: YES,
    };
};

/* ---------- Names and values ---------- */

// eslint-disable-next-line no-control-regex -- control characters are exactly what this refuses
const CONTROL = /[\u0000-\u001f\u007f]/;

const requireName = (value: string, what: string): string => {
    if (!value.trim()) throw new Error(`${what} cannot be empty.`);
    if (CONTROL.test(value)) throw new Error(`${what} cannot contain control characters.`);
    return value;
};

const sqlString = (value: string): string => `'${value.replace(/'/g, "''")}'`;

/** `'user'@'host'`. A backslash is refused because its meaning depends on the sql_mode. */
export const mysqlAccount = (user: string, host: string): string => {
    requireName(user, 'The user name');
    requireName(host || '%', 'The host');
    if (user.includes('\\') || host.includes('\\'))
        throw new Error('A user or host name cannot contain a backslash.');
    return `${sqlString(user)}@${sqlString(host || '%')}`;
};

/**
 * A password as a plain string literal. `IDENTIFIED BY` takes only a literal, and in MySQL a
 * backslash in one is an escape or an ordinary character depending on the sql_mode, which cannot be
 * known here, so such a password is refused instead of being written two ways.
 */
const secret = (dialect: SqlDialect, value: string): string => {
    if (value.includes('\u0000')) throw new Error('A password cannot contain a NUL character.');
    if (dialect.id === 'mysql' && value.includes('\\'))
        throw new Error(
            'A MySQL password cannot contain a backslash here: how the server reads one depends on its sql_mode. Choose another password.',
        );
    return dialect.literal({ kind: 'text', value });
};

/** A statement with the text a person sees (secrets hidden) next to the text that runs. */
export interface SensitiveStatement {
    sql: string;
    preview: string;
}

/* ---------- Reading: the queries behind the screens ---------- */

export type ReadQuery =
    | 'databases'
    | 'users'
    | 'variables'
    | 'status'
    | 'engines'
    | 'charsets'
    | 'collations'
    | 'extensions'
    | 'availableExtensions'
    | 'sequences'
    | 'schemas'
    | 'tableStatus'
    | 'roleMembers'
    | 'probe';

/**
 * The `SELECT`/`SHOW` that produces a screen's rows. Column names are fixed (lower case) so the
 * screen can read them by name on both engines. Reading never changes anything.
 */
export const readQuery = (
    engine: 'mysql' | 'postgresql',
    query: ReadQuery,
    scope: { database?: string; schema?: string } = {},
): string | null => {
    if (engine === 'mysql') {
        switch (query) {
            case 'databases':
                return (
                    'SELECT s.SCHEMA_NAME AS name, s.DEFAULT_CHARACTER_SET_NAME AS charset, ' +
                    's.DEFAULT_COLLATION_NAME AS collation, COUNT(t.TABLE_NAME) AS tables, ' +
                    'COALESCE(SUM(t.DATA_LENGTH + t.INDEX_LENGTH), 0) AS bytes ' +
                    'FROM information_schema.SCHEMATA s ' +
                    'LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME ' +
                    'GROUP BY s.SCHEMA_NAME, s.DEFAULT_CHARACTER_SET_NAME, s.DEFAULT_COLLATION_NAME ' +
                    'ORDER BY s.SCHEMA_NAME'
                );
            case 'users':
                return 'SELECT User AS user, Host AS host, plugin FROM mysql.user ORDER BY User, Host';
            case 'variables':
                return 'SHOW GLOBAL VARIABLES';
            case 'status':
                return 'SHOW GLOBAL STATUS';
            case 'engines':
                return 'SHOW ENGINES';
            case 'charsets':
                return (
                    'SELECT CHARACTER_SET_NAME AS name, DEFAULT_COLLATE_NAME AS default_collation, ' +
                    'DESCRIPTION AS description, MAXLEN AS maxlen ' +
                    'FROM information_schema.CHARACTER_SETS ORDER BY CHARACTER_SET_NAME'
                );
            case 'collations':
                return (
                    'SELECT COLLATION_NAME AS name, CHARACTER_SET_NAME AS charset, ' +
                    "IS_DEFAULT = 'Yes' AS is_default " +
                    'FROM information_schema.COLLATIONS ORDER BY CHARACTER_SET_NAME, COLLATION_NAME'
                );
            case 'tableStatus':
                return scope.database
                    ? 'SELECT TABLE_NAME AS name, TABLE_TYPE AS type, ENGINE AS engine, ' +
                          'TABLE_COLLATION AS collation, TABLE_ROWS AS `rows`,' +
                          'DATA_LENGTH AS data_bytes, INDEX_LENGTH AS index_bytes, ' +
                          'AUTO_INCREMENT AS auto_increment, TABLE_COMMENT AS comment ' +
                          `FROM information_schema.TABLES WHERE TABLE_SCHEMA = ${sqlString(scope.database)} ` +
                          'ORDER BY TABLE_NAME'
                    : null;
            case 'probe':
                return 'SELECT @@basedir AS directory, @@version_comment AS version_text';
            default:
                return null;
        }
    }
    switch (query) {
        case 'databases':
            return (
                'SELECT d.datname AS name, pg_encoding_to_char(d.encoding) AS encoding, ' +
                'd.datcollate AS collation, pg_get_userbyid(d.datdba) AS owner, ' +
                "CASE WHEN has_database_privilege(d.datname, 'CONNECT') " +
                'THEN pg_database_size(d.datname) END AS bytes ' +
                'FROM pg_database d WHERE NOT d.datistemplate ORDER BY d.datname'
            );
        case 'users':
            return (
                'SELECT rolname AS name, rolsuper AS superuser, rolcreatedb AS createdb, ' +
                'rolcreaterole AS createrole, rolcanlogin AS login, rolreplication AS replication, ' +
                'rolconnlimit AS connection_limit, rolvaliduntil AS valid_until ' +
                'FROM pg_roles ORDER BY rolname'
            );
        case 'roleMembers':
            return (
                'SELECT r.rolname AS role, m.rolname AS member ' +
                'FROM pg_auth_members a JOIN pg_roles r ON r.oid = a.roleid ' +
                'JOIN pg_roles m ON m.oid = a.member ORDER BY r.rolname, m.rolname'
            );
        case 'variables':
            return (
                'SELECT name, setting AS value, unit, category, short_desc AS description, ' +
                'context, source FROM pg_settings ORDER BY name'
            );
        case 'status':
            return (
                'SELECT datname AS database, numbackends AS connections, xact_commit AS commits, ' +
                'xact_rollback AS rollbacks, blks_read, blks_hit, tup_returned, tup_fetched, ' +
                'tup_inserted, tup_updated, tup_deleted, deadlocks, temp_files, temp_bytes ' +
                'FROM pg_stat_database WHERE datname IS NOT NULL ORDER BY datname'
            );
        case 'charsets':
            return (
                'SELECT DISTINCT pg_encoding_to_char(conforencoding) AS name ' +
                'FROM pg_conversion ORDER BY 1'
            );
        case 'collations':
            return (
                'SELECT collname AS name, pg_encoding_to_char(collencoding) AS encoding ' +
                'FROM pg_collation ORDER BY collname'
            );
        case 'extensions':
            return (
                'SELECT e.extname AS name, e.extversion AS version, n.nspname AS schema, ' +
                'c.description FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace ' +
                "LEFT JOIN pg_description c ON c.objoid = e.oid AND c.classoid = 'pg_extension'::regclass " +
                'ORDER BY e.extname'
            );
        case 'availableExtensions':
            return (
                'SELECT name, default_version, installed_version, comment AS description ' +
                'FROM pg_available_extensions ORDER BY name'
            );
        case 'sequences':
            return (
                'SELECT schemaname AS schema, sequencename AS name, data_type, start_value, ' +
                'increment_by, min_value, max_value, cycle, last_value FROM pg_sequences ' +
                (scope.schema ? `WHERE schemaname = ${sqlString(scope.schema)} ` : '') +
                'ORDER BY schemaname, sequencename'
            );
        case 'schemas':
            return (
                'SELECT n.nspname AS name, pg_get_userbyid(n.nspowner) AS owner, ' +
                "(SELECT count(*) FROM pg_class c WHERE c.relnamespace = n.oid AND c.relkind IN ('r','p')) AS tables " +
                "FROM pg_namespace n WHERE n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema' " +
                'ORDER BY n.nspname'
            );
        case 'tableStatus':
            return (
                'SELECT c.relname AS name, c.relkind AS type, c.reltuples::bigint AS rows, ' +
                'pg_table_size(c.oid) AS data_bytes, pg_indexes_size(c.oid) AS index_bytes, ' +
                "obj_description(c.oid, 'pg_class') AS comment " +
                'FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace ' +
                `WHERE n.nspname = ${sqlString(scope.schema ?? 'public')} AND c.relkind IN ('r','p','v','m') ` +
                'ORDER BY c.relname'
            );
        case 'probe':
            return (
                "SELECT version() AS version_text, current_setting('data_directory', true) AS directory, " +
                "(SELECT count(*) > 0 FROM pg_roles WHERE rolname = 'rds_superuser') AS rds, " +
                "(SELECT count(*) > 0 FROM pg_roles WHERE rolname = 'cloudsqlsuperuser') AS cloudsql, " +
                "(SELECT count(*) > 0 FROM pg_settings WHERE name = 'azure.extensions') AS azure"
            );
        default:
            return null;
    }
};

/* ---------- Databases ---------- */

export interface DatabaseSpec {
    name: string;
    /** MySQL: `utf8mb4`. */
    charset?: string;
    /** MySQL: `utf8mb4_0900_ai_ci`. PostgreSQL: `en_US.UTF-8`. */
    collation?: string;
    /** PostgreSQL: `UTF8`. */
    encoding?: string;
    /** PostgreSQL: the role that owns it. */
    owner?: string;
    /** PostgreSQL: `template0`, for a different encoding or collation. */
    template?: string;
}

const WORD = /^[A-Za-z0-9_.-]+$/;
const word = (value: string, what: string): string => {
    if (!WORD.test(value)) throw new Error(`${what} may contain only letters, digits and _ . -`);
    return value;
};

export const createDatabaseSql = (dialect: SqlDialect, spec: DatabaseSpec): string => {
    requireName(spec.name, 'The database name');
    const q = dialect.quote(spec.name);
    if (dialect.id === 'mysql') {
        let sql = `CREATE DATABASE ${q}`;
        if (spec.charset) sql += ` CHARACTER SET ${word(spec.charset, 'The character set')}`;
        if (spec.collation) sql += ` COLLATE ${word(spec.collation, 'The collation')}`;
        return `${sql};`;
    }
    let sql = `CREATE DATABASE ${q}`;
    if (spec.owner) sql += ` OWNER ${dialect.quote(spec.owner)}`;
    if (spec.template) sql += ` TEMPLATE ${dialect.quote(spec.template)}`;
    if (spec.encoding) sql += ` ENCODING ${sqlString(word(spec.encoding, 'The encoding'))}`;
    if (spec.collation) {
        sql += ` LC_COLLATE ${sqlString(spec.collation)} LC_CTYPE ${sqlString(spec.collation)}`;
    }
    return `${sql};`;
};

/** `DROP DATABASE`. PostgreSQL 13+ can end other sessions with `FORCE`; older servers cannot. */
export const dropDatabaseSql = (
    dialect: SqlDialect,
    name: string,
    options: { force?: boolean } = {},
): string => {
    requireName(name, 'The database name');
    const force = dialect.id === 'postgresql' && options.force ? ' WITH (FORCE)' : '';
    return `DROP DATABASE ${dialect.quote(name)}${force};`;
};

/** MySQL: change the default character set and collation. PostgreSQL: rename and/or change owner. */
export const alterDatabaseSql = (
    dialect: SqlDialect,
    name: string,
    change: { charset?: string; collation?: string; rename?: string; owner?: string },
): string[] => {
    requireName(name, 'The database name');
    const q = dialect.quote(name);
    const out: string[] = [];
    if (dialect.id === 'mysql') {
        if (change.rename)
            throw new Error(
                'MySQL cannot rename a database. Create a new one and move the tables.',
            );
        if (change.charset || change.collation) {
            const cs = change.charset
                ? ` CHARACTER SET ${word(change.charset, 'The character set')}`
                : '';
            const co = change.collation
                ? ` COLLATE ${word(change.collation, 'The collation')}`
                : '';
            out.push(`ALTER DATABASE ${q}${cs}${co};`);
        }
        return out;
    }
    if (change.owner) out.push(`ALTER DATABASE ${q} OWNER TO ${dialect.quote(change.owner)};`);
    if (change.rename)
        out.push(
            `ALTER DATABASE ${q} RENAME TO ${dialect.quote(requireName(change.rename, 'The new name'))};`,
        );
    return out;
};

/* ---------- Schemas (PostgreSQL) ---------- */

export const createSchemaSql = (dialect: SqlDialect, name: string, owner?: string): string => {
    if (dialect.id !== 'postgresql')
        throw new Error('Only PostgreSQL has schemas inside a database.');
    requireName(name, 'The schema name');
    return `CREATE SCHEMA ${dialect.quote(name)}${owner ? ` AUTHORIZATION ${dialect.quote(owner)}` : ''};`;
};

export const dropSchemaSql = (
    dialect: SqlDialect,
    name: string,
    options: { cascade?: boolean } = {},
): string => {
    if (dialect.id !== 'postgresql')
        throw new Error('Only PostgreSQL has schemas inside a database.');
    requireName(name, 'The schema name');
    return `DROP SCHEMA ${dialect.quote(name)} ${options.cascade ? 'CASCADE' : 'RESTRICT'};`;
};

export const renameSchemaSql = (dialect: SqlDialect, name: string, to: string): string => {
    if (dialect.id !== 'postgresql')
        throw new Error('Only PostgreSQL has schemas inside a database.');
    requireName(name, 'The schema name');
    requireName(to, 'The new name');
    return `ALTER SCHEMA ${dialect.quote(name)} RENAME TO ${dialect.quote(to)};`;
};

/* ---------- Extensions (PostgreSQL) ---------- */

export const createExtensionSql = (
    dialect: SqlDialect,
    name: string,
    options: { schema?: string; cascade?: boolean } = {},
): string => {
    if (dialect.id !== 'postgresql') throw new Error('Only PostgreSQL has extensions.');
    requireName(name, 'The extension name');
    return `CREATE EXTENSION IF NOT EXISTS ${dialect.quote(name)}${options.schema ? ` SCHEMA ${dialect.quote(options.schema)}` : ''}${options.cascade ? ' CASCADE' : ''};`;
};

export const dropExtensionSql = (
    dialect: SqlDialect,
    name: string,
    options: { cascade?: boolean } = {},
): string => {
    if (dialect.id !== 'postgresql') throw new Error('Only PostgreSQL has extensions.');
    requireName(name, 'The extension name');
    return `DROP EXTENSION ${dialect.quote(name)} ${options.cascade ? 'CASCADE' : 'RESTRICT'};`;
};

/* ---------- Users, roles and privileges ---------- */

export interface UserSpec {
    name: string;
    /** MySQL only. Defaults to `%`. */
    host?: string;
    password?: string;
    /** PostgreSQL role attributes. */
    login?: boolean;
    createDb?: boolean;
    createRole?: boolean;
    /** MySQL: the account starts locked. */
    locked?: boolean;
}

export const createUserSql = (dialect: SqlDialect, user: UserSpec): SensitiveStatement => {
    if (dialect.id === 'mysql') {
        const account = mysqlAccount(user.name, user.host ?? '%');
        const lock = user.locked ? ' ACCOUNT LOCK' : '';
        const auth = (hidden: boolean) =>
            user.password
                ? ` IDENTIFIED BY ${hidden ? "'********'" : secret(dialect, user.password)}`
                : '';
        return {
            sql: `CREATE USER ${account}${auth(false)}${lock};`,
            preview: `CREATE USER ${account}${auth(true)}${lock};`,
        };
    }
    const role = dialect.quote(requireName(user.name, 'The role name'));
    const flags = `${user.login === false ? ' NOLOGIN' : ' LOGIN'}${user.createDb ? ' CREATEDB' : ''}${user.createRole ? ' CREATEROLE' : ''}`;
    const pw = (hidden: boolean) =>
        user.password ? ` PASSWORD ${hidden ? "'********'" : secret(dialect, user.password)}` : '';
    return {
        sql: `CREATE ROLE ${role} WITH${flags}${pw(false)};`,
        preview: `CREATE ROLE ${role} WITH${flags}${pw(true)};`,
    };
};

export const setPasswordSql = (
    dialect: SqlDialect,
    user: { name: string; host?: string },
    password: string,
): SensitiveStatement => {
    if (!password) throw new Error('The password cannot be empty.');
    if (dialect.id === 'mysql') {
        const account = mysqlAccount(user.name, user.host ?? '%');
        return {
            sql: `ALTER USER ${account} IDENTIFIED BY ${secret(dialect, password)};`,
            preview: `ALTER USER ${account} IDENTIFIED BY '********';`,
        };
    }
    const role = dialect.quote(requireName(user.name, 'The role name'));
    return {
        sql: `ALTER ROLE ${role} WITH PASSWORD ${secret(dialect, password)};`,
        preview: `ALTER ROLE ${role} WITH PASSWORD '********';`,
    };
};

export const dropUserSql = (dialect: SqlDialect, user: { name: string; host?: string }): string =>
    dialect.id === 'mysql'
        ? `DROP USER ${mysqlAccount(user.name, user.host ?? '%')};`
        : `DROP ROLE ${dialect.quote(requireName(user.name, 'The role name'))};`;

export const showGrantsSql = (
    dialect: SqlDialect,
    user: { name: string; host?: string },
): string =>
    dialect.id === 'mysql'
        ? `SHOW GRANTS FOR ${mysqlAccount(user.name, user.host ?? '%')}`
        : 'SELECT table_schema AS schema, table_name AS "table", privilege_type AS privilege, ' +
          'is_grantable AS grantable FROM information_schema.table_privileges ' +
          `WHERE grantee = ${sqlString(requireName(user.name, 'The role name'))} ` +
          'ORDER BY table_schema, table_name, privilege_type';

/**
 * Who holds what on a database (MySQL), a schema (PostgreSQL) or a table: one row per account and
 * level, as `grantee`, `type`, `privileges` and `grantable`.
 */
export const privilegesOnSql = (
    dialect: SqlDialect,
    on: { database?: string; schema?: string; table?: string },
): string => {
    if (dialect.id === 'mysql') {
        const database = sqlString(requireName(on.database ?? '', 'The database'));
        const part = (type: string, view: string, where: string) =>
            `SELECT GRANTEE AS grantee, '${type}' AS type, ` +
            "GROUP_CONCAT(PRIVILEGE_TYPE ORDER BY PRIVILEGE_TYPE SEPARATOR ', ') AS privileges, " +
            `MAX(IS_GRANTABLE) AS grantable FROM information_schema.${view} ` +
            `WHERE PRIVILEGE_TYPE <> 'USAGE'${where} GROUP BY GRANTEE`;
        const parts = [
            part('global', 'USER_PRIVILEGES', ''),
            // A database grant may be written as a pattern, such as `shop\_%`.
            part('database', 'SCHEMA_PRIVILEGES', ` AND ${database} LIKE TABLE_SCHEMA`),
        ];
        if (on.table)
            parts.push(
                part(
                    'table',
                    'TABLE_PRIVILEGES',
                    ` AND TABLE_SCHEMA = ${database} AND TABLE_NAME = ${sqlString(on.table)}`,
                ),
            );
        return `${parts.join(' UNION ALL ')} ORDER BY grantee, type`;
    }
    const schema = sqlString(on.schema ?? 'public');
    if (on.table)
        return (
            "SELECT grantee, 'table' AS type, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privileges, " +
            'max(is_grantable) AS grantable FROM information_schema.table_privileges ' +
            `WHERE table_schema = ${schema} AND table_name = ${sqlString(on.table)} ` +
            'GROUP BY grantee ORDER BY grantee'
        );
    return (
        "SELECT COALESCE(r.rolname, 'PUBLIC') AS grantee, 'schema' AS type, " +
        "string_agg(a.privilege_type, ', ' ORDER BY a.privilege_type) AS privileges, " +
        'bool_or(a.is_grantable) AS grantable FROM pg_namespace n ' +
        "CROSS JOIN LATERAL aclexplode(COALESCE(n.nspacl, acldefault('n', n.nspowner))) a " +
        `LEFT JOIN pg_roles r ON r.oid = a.grantee WHERE n.nspname = ${schema} ` +
        'GROUP BY 1 ORDER BY 1'
    );
};

/** Privileges that can be granted on a whole server, a database/schema or a table. */
export const PRIVILEGES = {
    mysql: {
        global: [
            'SELECT',
            'INSERT',
            'UPDATE',
            'DELETE',
            'CREATE',
            'DROP',
            'ALTER',
            'INDEX',
            'REFERENCES',
            'CREATE VIEW',
            'SHOW VIEW',
            'CREATE ROUTINE',
            'ALTER ROUTINE',
            'EXECUTE',
            'TRIGGER',
            'EVENT',
            'CREATE TEMPORARY TABLES',
            'LOCK TABLES',
            'RELOAD',
            'PROCESS',
            'SHOW DATABASES',
            'REPLICATION CLIENT',
            'CREATE USER',
        ],
        database: [
            'SELECT',
            'INSERT',
            'UPDATE',
            'DELETE',
            'CREATE',
            'DROP',
            'ALTER',
            'INDEX',
            'REFERENCES',
            'CREATE VIEW',
            'SHOW VIEW',
            'CREATE ROUTINE',
            'ALTER ROUTINE',
            'EXECUTE',
            'TRIGGER',
            'EVENT',
            'CREATE TEMPORARY TABLES',
            'LOCK TABLES',
        ],
        table: [
            'SELECT',
            'INSERT',
            'UPDATE',
            'DELETE',
            'CREATE',
            'DROP',
            'ALTER',
            'INDEX',
            'REFERENCES',
            'CREATE VIEW',
            'SHOW VIEW',
            'TRIGGER',
        ],
    },
    postgresql: {
        // PostgreSQL has no server-wide object grant; role attributes cover that level.
        global: [] as string[],
        database: ['CONNECT', 'CREATE', 'TEMPORARY'],
        schema: ['USAGE', 'CREATE'],
        table: ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'],
    },
} as const;

export type GrantLevel = 'global' | 'database' | 'schema' | 'table';

export interface GrantSpec {
    privileges: string[];
    level: GrantLevel;
    /** MySQL: the database. PostgreSQL: the database for `database` level. */
    database?: string;
    schema?: string;
    table?: string;
    grantee: { name: string; host?: string };
    withGrantOption?: boolean;
}

const grantTarget = (dialect: SqlDialect, spec: GrantSpec): string => {
    if (dialect.id === 'mysql') {
        if (spec.level === 'global') return '*.*';
        if (spec.level === 'schema')
            throw new Error('MySQL has no schema level; grant on the database.');
        const db = dialect.quote(requireName(spec.database ?? '', 'The database'));
        return spec.level === 'database'
            ? `${db}.*`
            : `${db}.${dialect.quote(requireName(spec.table ?? '', 'The table'))}`;
    }
    switch (spec.level) {
        case 'global':
            throw new Error('PostgreSQL has no server-wide grant; use role attributes.');
        case 'database':
            return `DATABASE ${dialect.quote(requireName(spec.database ?? '', 'The database'))}`;
        case 'schema':
            return `SCHEMA ${dialect.quote(requireName(spec.schema ?? '', 'The schema'))}`;
        case 'table':
            return `TABLE ${dialect.qualify({ schema: spec.schema, name: requireName(spec.table ?? '', 'The table') })}`;
    }
};

const checkedPrivileges = (dialect: SqlDialect, spec: GrantSpec): string => {
    if (spec.privileges.length === 0) throw new Error('Choose at least one privilege.');
    const allowed: readonly string[] =
        dialect.id === 'mysql'
            ? PRIVILEGES.mysql[spec.level === 'schema' ? 'database' : spec.level]
            : (PRIVILEGES.postgresql[spec.level] ?? []);
    const bad = spec.privileges.filter((p) => !allowed.includes(p.toUpperCase()));
    if (bad.length) throw new Error(`Not a privilege at this level: ${bad.join(', ')}.`);
    return spec.privileges.map((p) => p.toUpperCase()).join(', ');
};

const granteeOf = (dialect: SqlDialect, g: GrantSpec['grantee']): string =>
    dialect.id === 'mysql'
        ? mysqlAccount(g.name, g.host ?? '%')
        : dialect.quote(requireName(g.name, 'The role name'));

export const grantSql = (dialect: SqlDialect, spec: GrantSpec): string =>
    `GRANT ${checkedPrivileges(dialect, spec)} ON ${grantTarget(dialect, spec)} TO ${granteeOf(dialect, spec.grantee)}${spec.withGrantOption ? ' WITH GRANT OPTION' : ''};`;

export const revokeSql = (dialect: SqlDialect, spec: GrantSpec): string =>
    `REVOKE ${checkedPrivileges(dialect, spec)} ON ${grantTarget(dialect, spec)} FROM ${granteeOf(dialect, spec.grantee)};`;

/** PostgreSQL role membership. */
export const grantRoleSql = (
    dialect: SqlDialect,
    role: string,
    member: string,
    revoke = false,
): string => {
    if (dialect.id !== 'postgresql') throw new Error('Role membership is a PostgreSQL feature.');
    return revoke
        ? `REVOKE ${dialect.quote(role)} FROM ${dialect.quote(member)};`
        : `GRANT ${dialect.quote(role)} TO ${dialect.quote(member)};`;
};

/* ---------- Server variables ---------- */

const VARIABLE = /^[A-Za-z_][A-Za-z0-9_.]*$/;

/**
 * Changes a server variable for every new session. MySQL `SET GLOBAL`; PostgreSQL `ALTER SYSTEM`
 * followed by a reload. Managed services refuse both; `serverActions` says so beforehand.
 */
export const setVariableSql = (dialect: SqlDialect, name: string, value: string): string[] => {
    if (!VARIABLE.test(name)) throw new Error('Not a valid variable name.');
    requireName(value, 'The value');
    if (dialect.id === 'mysql') {
        const literal = /^-?\d+(\.\d+)?$/.test(value.trim()) ? value.trim() : sqlString(value);
        return [`SET GLOBAL ${name} = ${literal};`];
    }
    return [`ALTER SYSTEM SET ${name} = ${sqlString(value)};`, 'SELECT pg_reload_conf();'];
};

/* ---------- Table operations ---------- */

export const MYSQL_ENGINES = ['InnoDB', 'MyISAM', 'MEMORY', 'ARCHIVE', 'CSV', 'Aria'] as const;

export interface TableOptions {
    /** MySQL storage engine. */
    engine?: string;
    /** MySQL collation (its character set is implied by the name). */
    collation?: string;
    comment?: string;
    /** MySQL: next AUTO_INCREMENT value. */
    autoIncrement?: number;
    /** MySQL ROW_FORMAT. */
    rowFormat?: 'DEFAULT' | 'DYNAMIC' | 'COMPACT' | 'REDUNDANT' | 'COMPRESSED';
}

export const alterTableOptionsSql = (
    dialect: SqlDialect,
    table: ObjectName,
    options: TableOptions,
): string[] => {
    const q = dialect.qualify(table);
    if (dialect.id === 'postgresql') {
        if (
            options.engine ||
            options.collation ||
            options.autoIncrement !== undefined ||
            options.rowFormat
        )
            throw new Error('PostgreSQL tables have only a comment as a table option.');
        return options.comment === undefined
            ? []
            : [
                  `COMMENT ON TABLE ${q} IS ${options.comment ? sqlString(options.comment) : 'NULL'};`,
              ];
    }
    const parts: string[] = [];
    if (options.engine) {
        const engine = MYSQL_ENGINES.find((e) => e.toLowerCase() === options.engine!.toLowerCase());
        if (!engine) throw new Error(`Unknown storage engine ${options.engine}.`);
        parts.push(`ENGINE = ${engine}`);
    }
    if (options.collation) parts.push(`COLLATE = ${word(options.collation, 'The collation')}`);
    if (options.rowFormat) parts.push(`ROW_FORMAT = ${options.rowFormat}`);
    if (options.autoIncrement !== undefined) {
        if (!Number.isInteger(options.autoIncrement) || options.autoIncrement < 1)
            throw new Error('AUTO_INCREMENT must be a positive whole number.');
        parts.push(`AUTO_INCREMENT = ${options.autoIncrement}`);
    }
    if (options.comment !== undefined) parts.push(`COMMENT = ${sqlString(options.comment)}`);
    return parts.length ? [`ALTER TABLE ${q} ${parts.join(' ')};`] : [];
};

/** Copies a table's structure, and optionally its rows, to another table. */
export const copyTableSql = (
    dialect: SqlDialect,
    source: ObjectName,
    target: ObjectName,
    what: { structure: boolean; data: boolean },
): string[] => {
    if (!what.structure && !what.data) throw new Error('Copy the structure, the data, or both.');
    const from = dialect.qualify(source);
    const to = dialect.qualify(target);
    if (
        source.name === target.name &&
        (source.schema ?? source.database) === (target.schema ?? target.database)
    )
        throw new Error('The copy needs a different name or location.');
    const out: string[] = [];
    if (what.structure) {
        out.push(
            dialect.id === 'mysql'
                ? `CREATE TABLE ${to} LIKE ${from};`
                : `CREATE TABLE ${to} (LIKE ${from} INCLUDING ALL);`,
        );
    }
    if (what.data) out.push(`INSERT INTO ${to} SELECT * FROM ${from};`);
    return out;
};

/** Moves a table to another database (MySQL) or schema (PostgreSQL). */
export const moveTableSql = (
    dialect: SqlDialect,
    table: ObjectName,
    destination: string,
    name: string = table.name,
): string => {
    requireName(destination, 'The destination');
    requireName(name, 'The table name');
    if (dialect.id === 'mysql')
        return `RENAME TABLE ${dialect.qualify(table)} TO ${dialect.qualify({ database: destination, name })};`;
    const moved = `ALTER TABLE ${dialect.qualify(table)} SET SCHEMA ${dialect.quote(destination)};`;
    return name === table.name
        ? moved
        : `${moved}\nALTER TABLE ${dialect.qualify({ schema: destination, name: table.name })} RENAME TO ${dialect.quote(name)};`;
};

export type MaintenanceOp =
    | 'analyze'
    | 'optimize'
    | 'check'
    | 'checksum'
    | 'repair'
    | 'flush'
    | 'vacuum'
    | 'vacuum-full'
    | 'vacuum-analyze'
    | 'reindex';

export interface MaintenanceInfo {
    op: MaintenanceOp;
    label: string;
    description: string;
    /** Locks the table or rewrites it, so worth a warning. */
    heavy?: boolean;
}

const MAINTENANCE: Record<'mysql' | 'postgresql', MaintenanceInfo[]> = {
    mysql: [
        {
            op: 'analyze',
            label: 'Analyze',
            description: 'Refreshes the key distribution statistics the optimizer uses.',
        },
        {
            op: 'optimize',
            label: 'Optimize',
            description:
                'Reclaims unused space and defragments the table. It may rebuild the table.',
            heavy: true,
        },
        { op: 'check', label: 'Check', description: 'Looks for errors in the table.' },
        {
            op: 'checksum',
            label: 'Checksum',
            description: 'Computes a checksum of the table contents.',
        },
        {
            op: 'repair',
            label: 'Repair',
            description:
                'Repairs a corrupted MyISAM, Aria or ARCHIVE table. InnoDB tables cannot be repaired this way.',
            heavy: true,
        },
        {
            op: 'flush',
            label: 'Flush',
            description: 'Closes the table and forces it to be reopened.',
        },
    ],
    postgresql: [
        { op: 'analyze', label: 'Analyze', description: 'Refreshes the planner statistics.' },
        {
            op: 'vacuum',
            label: 'Vacuum',
            description: 'Removes dead rows so the space can be reused.',
        },
        {
            op: 'vacuum-analyze',
            label: 'Vacuum and analyze',
            description: 'Vacuums, then refreshes statistics.',
        },
        {
            op: 'vacuum-full',
            label: 'Vacuum full',
            description:
                'Rewrites the whole table to return space to the system. It holds an exclusive lock for the duration.',
            heavy: true,
        },
        {
            op: 'reindex',
            label: 'Reindex',
            description: 'Rebuilds the table’s indexes. It blocks writes while it runs.',
            heavy: true,
        },
    ],
};

export const maintenanceOps = (engine: 'mysql' | 'postgresql'): MaintenanceInfo[] =>
    MAINTENANCE[engine];

export const maintenanceSql = (
    dialect: SqlDialect,
    op: MaintenanceOp,
    tables: ObjectName[],
): string[] => {
    if (!MAINTENANCE[dialect.id].some((m) => m.op === op))
        throw new Error(
            `${op} is not available on ${dialect.id === 'mysql' ? 'MySQL' : 'PostgreSQL'}.`,
        );
    if (tables.length === 0) throw new Error('Choose at least one table.');
    if (dialect.id === 'mysql') {
        if (op === 'flush')
            return [`FLUSH TABLES ${tables.map((t) => dialect.qualify(t)).join(', ')};`];
        const verb = {
            analyze: 'ANALYZE',
            optimize: 'OPTIMIZE',
            check: 'CHECK',
            checksum: 'CHECKSUM',
            repair: 'REPAIR',
        }[op as 'analyze' | 'optimize' | 'check' | 'checksum' | 'repair'];
        return [`${verb} TABLE ${tables.map((t) => dialect.qualify(t)).join(', ')};`];
    }
    const verb = {
        analyze: 'ANALYZE',
        vacuum: 'VACUUM',
        'vacuum-analyze': 'VACUUM (ANALYZE)',
        'vacuum-full': 'VACUUM (FULL)',
        reindex: 'REINDEX TABLE',
    }[op as 'analyze' | 'vacuum' | 'vacuum-analyze' | 'vacuum-full' | 'reindex'];
    // These cannot take several tables (REINDEX) or run in a transaction block (VACUUM), so each is
    // its own statement.
    return tables.map((t) => `${verb} ${dialect.qualify(t)};`);
};

/* ---------- Session control ---------- */

/** Ends a statement (`query`) or the whole connection (`connection`) of another session. */
export const killSessionSql = (
    dialect: SqlDialect,
    id: string,
    scope: 'query' | 'connection' = 'query',
): string => {
    if (!/^\d+$/.test(id)) throw new Error('A session id is a number.');
    if (dialect.id === 'mysql') return `KILL ${scope === 'query' ? 'QUERY ' : ''}${id};`;
    return scope === 'query'
        ? `SELECT pg_cancel_backend(${id});`
        : `SELECT pg_terminate_backend(${id});`;
};
