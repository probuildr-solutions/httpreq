/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useMemo, useState } from 'react';
import {
    alterDatabaseSql,
    createDatabaseSql,
    dialectOf,
    dropDatabaseSql,
    dropSchemaSql,
    maintenanceOps,
    maintenanceSql,
    readQuery,
    renameSchemaSql,
    type MaintenanceOp,
    type ObjectName,
} from '@httpreq/db-admin';
import { AppModal } from '../../../AppModal';
import { Alert, Button, SegmentedControl, Select, Text, TextInput } from '../../../kit';
import { useProfiles } from '../../db/profiles';
import { useDbManager } from '../../db/useDbManager';
import { closeAdminDialog, openAdminDialog } from '../dialogStore';
import { RunStatementsDialog } from '../RunStatementsDialog';
import { textOf, useServerRows } from './useServerRows';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Shows statements and runs them in a new query tab, so everything the server answers (the rows
 * `CHECK TABLE` or `ANALYZE TABLE` return) is shown in the result grid instead of being thrown away.
 */
export function RunInQueryTab({
    title,
    description,
    statements,
    profileId,
    heavy,
    onClose,
}: {
    title: string;
    description?: string;
    statements: string[];
    profileId: string;
    /** The operation locks or rewrites tables. */
    heavy?: boolean;
    onClose: () => void;
}) {
    const manager = useDbManager();
    const run = () => {
        const text = statements.join('\n');
        const id = manager.newQuery(profileId, text, title);
        onClose();
        void manager.run(id, { text, mode: 'all' });
    };
    return (
        <AppModal
            opened
            onClose={onClose}
            title={title}
            size="lg"
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        size="xs"
                        color={heavy ? 'red' : undefined}
                        disabled={statements.length === 0}
                        onClick={run}
                    >
                        Run
                    </Button>
                </>
            }
        >
            {description && (
                <Text size="sm" className="mb-2">
                    {description}
                </Text>
            )}
            {heavy && (
                <Alert color="yellow" className="mb-2">
                    This can lock the tables or rewrite them, so other work on them waits until it
                    finishes. Run it when that is acceptable.
                </Alert>
            )}
            <pre
                aria-label="Statements to run"
                className="m-0 max-h-80 overflow-auto rounded-sm border border-line bg-hover p-2 font-mono text-xs whitespace-pre-wrap"
            >
                {statements.join('\n')}
            </pre>
            <Text size="xs" className="mt-2 text-dimmed">
                The statements run in a new query tab, which shows the server&apos;s answer.
            </Text>
        </AppModal>
    );
}

const PG_ENCODINGS = ['UTF8', 'LATIN1', 'LATIN2', 'WIN1252', 'SQL_ASCII'].map((value) => ({
    value,
    label: value,
}));

/** New database: a form that ends in the usual preview of the statement. */
export function CreateDatabaseDialog({ profileId }: { profileId: string }) {
    const engine = useProfiles((s) => s.profiles.find((p) => p.id === profileId)?.settings.engine);
    const isMysql = engine === 'mysql';
    const dialect = dialectOf(engine ?? 'mysql');
    const [name, setName] = useState('');
    const [charset, setCharset] = useState<string | null>(null);
    const [collation, setCollation] = useState<string | null>(null);
    const [encoding, setEncoding] = useState<string | null>(null);
    const [owner, setOwner] = useState('');
    const [template, setTemplate] = useState('');
    const [pgCollation, setPgCollation] = useState('');
    const [preview, setPreview] = useState<string[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const sets = useServerRows(profileId, isMysql ? readQuery('mysql', 'charsets') : null);
    const colls = useServerRows(profileId, isMysql ? readQuery('mysql', 'collations') : null);
    const charsetData = useMemo(
        () =>
            sets.state === 'ready'
                ? sets.rows.map((r) => {
                      const value = textOf(sets.columns, r, 'name');
                      return { value, label: value };
                  })
                : [],
        [sets],
    );
    const collationData = useMemo(
        () =>
            colls.state === 'ready'
                ? colls.rows
                      .filter((r) => !charset || textOf(colls.columns, r, 'charset') === charset)
                      .map((r) => {
                          const value = textOf(colls.columns, r, 'name');
                          return { value, label: value };
                      })
                : [],
        [colls, charset],
    );

    const build = () => {
        try {
            setError(null);
            setPreview([
                createDatabaseSql(dialect, {
                    name: name.trim(),
                    charset: charset ?? undefined,
                    collation: isMysql ? (collation ?? undefined) : pgCollation.trim() || undefined,
                    encoding: encoding ?? undefined,
                    owner: owner.trim() || undefined,
                    template: template.trim() || undefined,
                }),
            ]);
        } catch (e) {
            setError(message(e));
        }
    };

    if (preview) {
        return (
            <RunStatementsDialog
                title={`Create database ${name.trim()}`}
                statements={preview}
                profileId={profileId}
                confirmLabel="Create"
                onClose={() => setPreview(null)}
                onDone={closeAdminDialog}
            />
        );
    }
    return (
        <AppModal
            opened
            onClose={closeAdminDialog}
            title="New database"
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={closeAdminDialog}>
                        Cancel
                    </Button>
                    <Button size="xs" disabled={!name.trim()} onClick={build}>
                        Preview
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-3">
                <TextInput
                    autoFocus
                    label="Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && name.trim() && build()}
                />
                {isMysql ? (
                    <>
                        <Select
                            label="Character set"
                            placeholder="Server default"
                            clearable
                            data={charsetData}
                            value={charset}
                            onChange={(v) => {
                                setCharset(v);
                                setCollation(null);
                            }}
                        />
                        <Select
                            label="Collation"
                            placeholder="Default for the character set"
                            clearable
                            data={collationData}
                            value={collation}
                            onChange={setCollation}
                        />
                    </>
                ) : (
                    <>
                        <Select
                            label="Encoding"
                            placeholder="Template default"
                            clearable
                            data={PG_ENCODINGS}
                            value={encoding}
                            onChange={setEncoding}
                        />
                        <TextInput
                            label="Collation and character type"
                            placeholder="en_US.UTF-8"
                            description="Needs template0 as the template."
                            value={pgCollation}
                            onChange={(e) => setPgCollation(e.target.value)}
                        />
                        <TextInput
                            label="Owner"
                            placeholder="The current role"
                            value={owner}
                            onChange={(e) => setOwner(e.target.value)}
                        />
                        <TextInput
                            label="Template"
                            placeholder="template1"
                            value={template}
                            onChange={(e) => setTemplate(e.target.value)}
                        />
                    </>
                )}
                {error && <Alert color="red">{error}</Alert>}
            </div>
        </AppModal>
    );
}

type Target = { kind: 'database' | 'schema'; database?: string; schema?: string };

/** Properties and maintenance of one database (MySQL, PostgreSQL) or schema (PostgreSQL). */
export function DatabaseOperationsDialog({
    profileId,
    target,
}: {
    profileId: string;
    target: Target;
}) {
    const engine = useProfiles((s) => s.profiles.find((p) => p.id === profileId)?.settings.engine);
    const pg = engine === 'postgresql';
    const dialect = dialectOf(engine ?? 'mysql');
    const name = (target.kind === 'schema' ? target.schema : target.database) ?? '';
    const [section, setSection] = useState<'properties' | 'maintenance'>('properties');
    const [charset, setCharset] = useState<string | null>(null);
    const [collation, setCollation] = useState<string | null>(null);
    const [newName, setNewName] = useState('');
    const [owner, setOwner] = useState('');
    const [op, setOp] = useState<MaintenanceOp | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState<
        | { kind: 'statements'; title: string; statements: string[]; danger?: boolean }
        | { kind: 'tab'; title: string; statements: string[]; heavy?: boolean }
        | null
    >(null);

    const mysqlDb = !pg && target.kind === 'database';
    const sets = useServerRows(profileId, mysqlDb ? readQuery('mysql', 'charsets') : null);
    const colls = useServerRows(profileId, mysqlDb ? readQuery('mysql', 'collations') : null);
    // PostgreSQL runs maintenance on the database the connection is open on, so only a schema of
    // that database can be maintained from here.
    const canMaintain = !pg || target.kind === 'schema';
    const tablesSql =
        canMaintain && section === 'maintenance'
            ? readQuery(
                  pg ? 'postgresql' : 'mysql',
                  'tableStatus',
                  pg ? { schema: target.schema } : { database: target.database },
              )
            : null;
    const tables = useServerRows(profileId, tablesSql);

    const tableNames: ObjectName[] = useMemo(() => {
        if (tables.state !== 'ready') return [];
        return tables.rows
            .filter((r) => {
                const type = textOf(tables.columns, r, 'type');
                return pg ? type === 'r' || type === 'p' : type === 'BASE TABLE';
            })
            .map((r) => ({
                ...(pg ? { schema: target.schema } : { database: target.database }),
                name: textOf(tables.columns, r, 'name'),
            }));
    }, [tables, pg, target.schema, target.database]);

    const options = maintenanceOps(pg ? 'postgresql' : 'mysql');
    const chosen = options.find((o) => o.op === op);

    const preview = () => {
        try {
            setError(null);
            if (section === 'maintenance') {
                if (!op) return;
                setPending({
                    kind: 'tab',
                    title: `${chosen?.label ?? op} · ${name}`,
                    statements: maintenanceSql(dialect, op, tableNames),
                    heavy: chosen?.heavy,
                });
                return;
            }
            const statements =
                target.kind === 'schema'
                    ? newName.trim()
                        ? [renameSchemaSql(dialect, name, newName.trim())]
                        : []
                    : alterDatabaseSql(dialect, name, {
                          charset: charset ?? undefined,
                          collation: collation ?? undefined,
                          rename: pg ? newName.trim() || undefined : undefined,
                          owner: pg ? owner.trim() || undefined : undefined,
                      });
            if (statements.length === 0) {
                setError('Change something first.');
                return;
            }
            setPending({ kind: 'statements', title: `Change ${name}`, statements });
        } catch (e) {
            setError(message(e));
        }
    };

    const drop = () => {
        closeAdminDialog();
        openAdminDialog({
            kind: 'statements',
            title: `Drop ${target.kind} ${name}?`,
            description:
                target.kind === 'schema'
                    ? 'The schema must be empty. Use a query to drop it with CASCADE if it holds objects.'
                    : 'The database and everything in it is deleted. This cannot be undone.',
            statements: [
                target.kind === 'schema'
                    ? dropSchemaSql(dialect, name)
                    : dropDatabaseSql(dialect, name),
            ],
            profileId,
            confirmLabel: `Drop ${target.kind}`,
            danger: true,
        });
    };

    if (pending?.kind === 'statements') {
        return (
            <RunStatementsDialog
                title={pending.title}
                statements={pending.statements}
                profileId={profileId}
                danger={pending.danger}
                onClose={() => setPending(null)}
                onDone={closeAdminDialog}
            />
        );
    }
    if (pending?.kind === 'tab') {
        return (
            <RunInQueryTab
                title={pending.title}
                statements={pending.statements}
                profileId={profileId}
                heavy={pending.heavy}
                onClose={() => setPending(null)}
            />
        );
    }

    const collationData =
        colls.state === 'ready'
            ? colls.rows
                  .filter((r) => !charset || textOf(colls.columns, r, 'charset') === charset)
                  .map((r) => {
                      const value = textOf(colls.columns, r, 'name');
                      return { value, label: value };
                  })
            : [];
    const charsetData =
        sets.state === 'ready'
            ? sets.rows.map((r) => {
                  const value = textOf(sets.columns, r, 'name');
                  return { value, label: value };
              })
            : [];

    return (
        <AppModal
            opened
            onClose={closeAdminDialog}
            title={`Operations · ${name}`}
            footerStart={
                <Button size="xs" color="red" variant="subtle" onClick={drop}>
                    Drop {target.kind}…
                </Button>
            }
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={closeAdminDialog}>
                        Close
                    </Button>
                    <Button
                        size="xs"
                        disabled={section === 'maintenance' && (!op || tableNames.length === 0)}
                        onClick={preview}
                    >
                        Preview
                    </Button>
                </>
            }
        >
            <SegmentedControl
                size="xs"
                className="mb-3"
                data={[
                    { value: 'properties', label: 'Properties' },
                    { value: 'maintenance', label: 'Maintenance' },
                ]}
                value={section}
                onChange={(v) => setSection(v as typeof section)}
            />
            {section === 'properties' && (
                <div className="flex flex-col gap-3">
                    {mysqlDb && (
                        <>
                            <Select
                                label="Default character set"
                                placeholder="Leave unchanged"
                                clearable
                                data={charsetData}
                                value={charset}
                                onChange={(v) => {
                                    setCharset(v);
                                    setCollation(null);
                                }}
                            />
                            <Select
                                label="Default collation"
                                placeholder="Leave unchanged"
                                clearable
                                data={collationData}
                                value={collation}
                                onChange={setCollation}
                            />
                            <Text size="xs" className="text-dimmed">
                                MySQL cannot rename a database. Tables already in it keep their own
                                character set.
                            </Text>
                        </>
                    )}
                    {pg && (
                        <>
                            <TextInput
                                label="New name"
                                value={newName}
                                onChange={(e) => setNewName(e.target.value)}
                            />
                            {target.kind === 'database' && (
                                <TextInput
                                    label="New owner"
                                    value={owner}
                                    onChange={(e) => setOwner(e.target.value)}
                                />
                            )}
                        </>
                    )}
                </div>
            )}
            {section === 'maintenance' && (
                <div className="flex flex-col gap-2">
                    {!canMaintain && (
                        <Alert color="yellow">
                            PostgreSQL maintains the database a connection is open on. Open a
                            connection to this database, then run maintenance on its schemas.
                        </Alert>
                    )}
                    {canMaintain && (
                        <>
                            <Select
                                label="Operation"
                                placeholder="Choose an operation"
                                data={options.map((o) => ({ value: o.op, label: o.label }))}
                                value={op}
                                onChange={(v) => setOp(v as MaintenanceOp | null)}
                            />
                            {chosen && (
                                <Text size="xs" className="text-dimmed">
                                    {chosen.description}
                                </Text>
                            )}
                            <Text size="sm">
                                {tables.state === 'loading' && 'Reading the tables…'}
                                {tables.state === 'ready' &&
                                    `${tableNames.length} table${tableNames.length === 1 ? '' : 's'} in ${name}.`}
                                {(tables.state === 'error' || tables.state === 'denied') &&
                                    tables.message}
                            </Text>
                        </>
                    )}
                </div>
            )}
            {error && (
                <Alert color="red" className="mt-3">
                    {error}
                </Alert>
            )}
        </AppModal>
    );
}
