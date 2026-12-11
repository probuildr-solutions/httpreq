/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { IconDatabase, IconPlus } from '../../../icons';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
    createDatabaseSql,
    createExtensionSql,
    createSchemaSql,
    createSequenceSql,
    dialectOf,
    dropDatabaseSql,
    dropExtensionSql,
    dropSchemaSql,
    dropSequenceSql,
    dropUserSql,
    killSessionSql,
    readQuery,
    restartSequenceSql,
    setVariableSql,
    showGrantsSql,
    type AdminAvailability,
    type ReadQuery,
    type ServerAction,
} from '@httpreq/db-admin';
import type { DbCell, DbSessionInfo } from '@httpreq/shared';
import {
    Alert,
    Button,
    SegmentedControl,
    Select,
    Switch,
    Text,
    TextInput,
    Tooltip,
} from '../../../kit';
import { useDbManager } from '../../db/useDbManager';
import { openAdminTab } from '../adminStore';
import { openAdminDialog } from '../dialogStore';
import { DbBox } from './DbBox';
import { RowsTable } from './RowsTable';
import { CreateUserDialog, GrantDialog, MembershipDialog, PasswordDialog } from './UserDialogs';
import { textOf, useServerRows, type RowsState } from './useServerRows';

export interface SectionProps {
    profileId: string;
    engine: 'mysql' | 'postgresql';
    can: Record<ServerAction, AdminAvailability>;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A button that stays visible when unavailable, with the reason as its tooltip. */
function Gated({
    availability,
    children,
}: {
    availability: AdminAvailability;
    children: (disabled: boolean) => ReactNode;
}) {
    const blocked = !availability.available;
    if (!availability.reason) return <>{children(blocked)}</>;
    return (
        <Tooltip label={availability.reason}>
            <span className="inline-flex">{children(blocked)}</span>
        </Tooltip>
    );
}

const useRead = (
    { profileId, engine }: Pick<SectionProps, 'profileId' | 'engine'>,
    query: ReadQuery,
    scope?: { database?: string; schema?: string },
) => {
    const [version, setVersion] = useState(0);
    const sql = readQuery(engine, query, scope);
    const data = useServerRows(profileId, sql, version);
    const reload = useCallback(() => setVersion((v) => v + 1), []);
    return { data, reload };
};

/** Opens the statement preview and reloads a list once the statements have run. */
const review = (
    profileId: string,
    reload: () => void,
    title: string,
    statements: string[],
    options: { description?: string; confirmLabel?: string; danger?: boolean } = {},
) =>
    openAdminDialog({
        kind: 'statements',
        title,
        statements,
        profileId,
        onDone: reload,
        ...options,
    });

/* ---------- Databases ---------- */

/** Databases the server runs on; they are never ticked for dropping. */
const SYSTEM_DATABASES = new Set([
    'information_schema',
    'mysql',
    'performance_schema',
    'sys',
    'postgres',
    'template0',
    'template1',
]);

/** A name and a collation are enough for most databases; the rest are behind "More options". */
function QuickCreate({ profileId, engine, can, onDone }: SectionProps & { onDone: () => void }) {
    const mysql = engine === 'mysql';
    const [name, setName] = useState('');
    const [collation, setCollation] = useState<string | null>(null);
    const collations = useServerRows(profileId, mysql ? readQuery('mysql', 'collations') : null);
    const options =
        collations.state === 'ready'
            ? collations.rows.map((row) => {
                  const value = textOf(collations.columns, row, 'name');
                  return { value, label: value };
              })
            : [];
    const create = () => {
        const target = name.trim();
        if (!target || !can.createDatabase.available) return;
        review(
            profileId,
            () => {
                setName('');
                onDone();
            },
            `Create database ${target}`,
            [
                createDatabaseSql(dialectOf(engine), {
                    name: target,
                    collation: collation ?? undefined,
                }),
            ],
            { confirmLabel: 'Create' },
        );
    };
    return (
        <DbBox title="Create database" icon={<IconDatabase size={14} />}>
            <form
                className="flex flex-wrap items-center gap-3"
                onSubmit={(event) => {
                    event.preventDefault();
                    create();
                }}
            >
                <TextInput
                    size="xs"
                    aria-label="Database name"
                    placeholder="Database name"
                    value={name}
                    disabled={!can.createDatabase.available}
                    onChange={(event) => setName(event.currentTarget.value)}
                    className="w-52"
                />
                {mysql && (
                    <Select
                        size="xs"
                        aria-label="Collation"
                        placeholder="Server default collation"
                        clearable
                        data={options}
                        value={collation}
                        onChange={setCollation}
                        className="w-64"
                    />
                )}
                <Gated availability={can.createDatabase}>
                    {(disabled) => (
                        <>
                            <Button type="submit" size="xs" disabled={disabled || !name.trim()}>
                                Create
                            </Button>
                            <Button
                                size="xs"
                                variant="subtle"
                                leftSection={<IconPlus size={14} />}
                                disabled={disabled}
                                onClick={() =>
                                    openAdminDialog({ kind: 'createDatabase', profileId })
                                }
                            >
                                More options…
                            </Button>
                        </>
                    )}
                </Gated>
            </form>
        </DbBox>
    );
}

export function DatabasesSection(props: SectionProps) {
    const { profileId, engine, can } = props;
    const { data, reload } = useRead(props, 'databases');
    const dialect = dialectOf(engine);
    return (
        <RowsTable
            data={data}
            label="databases"
            onReload={reload}
            emptyText="No databases are visible to this account."
            top={<QuickCreate {...props} onDone={reload} />}
            bulk={{
                label: 'Drop selected',
                disabled: !can.dropDatabase.available,
                canSelect: (row, columns) =>
                    !SYSTEM_DATABASES.has(textOf(columns, row, 'name').toLowerCase()),
                onRun: (selected, columns) =>
                    review(
                        profileId,
                        reload,
                        `Drop ${selected.length} database${selected.length === 1 ? '' : 's'}?`,
                        selected.map((row) =>
                            dropDatabaseSql(dialect, textOf(columns, row, 'name')),
                        ),
                        {
                            description:
                                'These databases and everything in them are deleted. This cannot be undone.',
                            confirmLabel: 'Drop databases',
                            danger: true,
                        },
                    ),
            }}
            actions={(row, columns) => {
                const name = textOf(columns, row, 'name');
                return (
                    <span className="inline-flex gap-1">
                        {engine === 'mysql' && (
                            <Button
                                size="xs"
                                variant="subtle"
                                onClick={() =>
                                    openAdminTab({
                                        kind: 'database',
                                        title: name,
                                        profileId,
                                        database: name,
                                    })
                                }
                            >
                                Structure
                            </Button>
                        )}
                        <Button
                            size="xs"
                            variant="subtle"
                            disabled={!can.alterDatabase.available}
                            onClick={() =>
                                openAdminDialog({
                                    kind: 'databaseOps',
                                    profileId,
                                    target: { kind: 'database', database: name },
                                })
                            }
                        >
                            Operations
                        </Button>
                        <Button
                            size="xs"
                            variant="subtle"
                            color="red"
                            disabled={!can.dropDatabase.available}
                            onClick={() =>
                                review(
                                    profileId,
                                    reload,
                                    `Drop database ${name}?`,
                                    [dropDatabaseSql(dialect, name)],
                                    {
                                        description:
                                            'The database and everything in it is deleted. This cannot be undone.',
                                        confirmLabel: 'Drop database',
                                        danger: true,
                                    },
                                )
                            }
                        >
                            Drop
                        </Button>
                    </span>
                );
            }}
        />
    );
}

/* ---------- Users and privileges ---------- */

type UserRef = { name: string; host?: string };

const MANAGED_HINT =
    'Managed services keep their account tables private. Use the service’s own console or the account it provides for administration.';

function GrantsView({
    profileId,
    engine,
    user,
    onBack,
}: SectionProps & { user: UserRef; onBack: () => void }) {
    const dialect = dialectOf(engine);
    const [version, setVersion] = useState(0);
    const data = useServerRows(profileId, showGrantsSql(dialect, user), version);
    const reload = () => setVersion((v) => v + 1);
    const [dialog, setDialog] = useState<'grant' | 'revoke' | null>(null);
    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <RowsTable
                data={data}
                label="privileges"
                onReload={reload}
                emptyText="This account has no privileges."
                deniedHint={MANAGED_HINT}
                toolbar={
                    <>
                        <Button size="xs" variant="subtle" onClick={onBack}>
                            ← Accounts
                        </Button>
                        <Text size="sm" className="font-medium">
                            {user.name}
                            {user.host ? `@${user.host}` : ''}
                        </Text>
                        <Button size="xs" onClick={() => setDialog('grant')}>
                            Grant…
                        </Button>
                        <Button size="xs" variant="default" onClick={() => setDialog('revoke')}>
                            Revoke…
                        </Button>
                    </>
                }
            />
            {dialog && (
                <GrantDialog
                    profileId={profileId}
                    engine={engine}
                    user={user}
                    revoke={dialog === 'revoke'}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        reload();
                    }}
                />
            )}
        </div>
    );
}

export function UsersSection(props: SectionProps) {
    const { profileId, engine, can } = props;
    const mysql = engine === 'mysql';
    const { data, reload } = useRead(props, 'users');
    const dialect = dialectOf(engine);
    const [viewing, setViewing] = useState<UserRef | null>(null);
    const [dialog, setDialog] = useState<
        | { kind: 'create' }
        | { kind: 'password'; user: UserRef }
        | { kind: 'member'; role: string }
        | null
    >(null);

    if (viewing) {
        return <GrantsView {...props} user={viewing} onBack={() => setViewing(null)} />;
    }
    const userOf = (row: DbCell[], columns: string[]): UserRef =>
        mysql
            ? { name: textOf(columns, row, 'user'), host: textOf(columns, row, 'host') }
            : { name: textOf(columns, row, 'name') };
    return (
        <>
            {can.manageUsers.reason && (
                <Alert color="blue" className="m-2 mb-0">
                    {can.manageUsers.reason}
                </Alert>
            )}
            <RowsTable
                data={data}
                label={mysql ? 'user accounts' : 'roles'}
                onReload={reload}
                emptyText="No accounts are visible."
                deniedHint={MANAGED_HINT}
                toolbar={
                    <Button
                        size="xs"
                        leftSection={<IconPlus size={14} />}
                        onClick={() => setDialog({ kind: 'create' })}
                    >
                        {mysql ? 'New user' : 'New role'}
                    </Button>
                }
                actions={(row, columns) => {
                    const user = userOf(row, columns);
                    return (
                        <span className="inline-flex gap-1">
                            <Button size="xs" variant="subtle" onClick={() => setViewing(user)}>
                                Privileges
                            </Button>
                            <Button
                                size="xs"
                                variant="subtle"
                                onClick={() => setDialog({ kind: 'password', user })}
                            >
                                Password
                            </Button>
                            {!mysql && (
                                <Button
                                    size="xs"
                                    variant="subtle"
                                    onClick={() => setDialog({ kind: 'member', role: user.name })}
                                >
                                    Membership
                                </Button>
                            )}
                            <Button
                                size="xs"
                                variant="subtle"
                                color="red"
                                onClick={() =>
                                    review(
                                        profileId,
                                        reload,
                                        `Drop ${mysql ? 'user' : 'role'} ${user.name}?`,
                                        [dropUserSql(dialect, user)],
                                        {
                                            description: mysql
                                                ? 'The account can no longer connect. Sessions it has open stay until they end.'
                                                : 'A role that owns objects or has privileges cannot be dropped until those are reassigned.',
                                            confirmLabel: 'Drop',
                                            danger: true,
                                        },
                                    )
                                }
                            >
                                Drop
                            </Button>
                        </span>
                    );
                }}
            />
            {dialog?.kind === 'create' && (
                <CreateUserDialog
                    profileId={profileId}
                    engine={engine}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        reload();
                    }}
                />
            )}
            {dialog?.kind === 'password' && (
                <PasswordDialog
                    profileId={profileId}
                    engine={engine}
                    user={dialog.user}
                    onClose={() => setDialog(null)}
                    onDone={() => setDialog(null)}
                />
            )}
            {dialog?.kind === 'member' && (
                <MembershipDialog
                    profileId={profileId}
                    role={dialog.role}
                    onClose={() => setDialog(null)}
                    onDone={() => {
                        setDialog(null);
                        reload();
                    }}
                />
            )}
        </>
    );
}

/* ---------- Status and variables ---------- */

export function StatusSection(props: SectionProps) {
    const { data, reload } = useRead(props, 'status');
    return (
        <RowsTable data={data} label="status" onReload={reload} emptyText="No status counters." />
    );
}

export function VariablesSection(props: SectionProps) {
    const { profileId, engine, can } = props;
    const { data, reload } = useRead(props, 'variables');
    const dialect = dialectOf(engine);
    const mysql = engine === 'mysql';
    return (
        <>
            {!can.setVariables.available && (
                <Alert color="blue" className="m-2 mb-0">
                    {can.setVariables.reason}
                </Alert>
            )}
            <RowsTable
                data={data}
                label="variables"
                onReload={reload}
                emptyText="No variables."
                hidden={mysql ? [] : ['source']}
                actions={
                    can.setVariables.available
                        ? (row, columns) => {
                              const name = textOf(columns, row, mysql ? 'variable_name' : 'name');
                              const current = textOf(columns, row, 'value');
                              return (
                                  <Button
                                      size="xs"
                                      variant="subtle"
                                      onClick={() =>
                                          openAdminDialog({
                                              kind: 'prompt',
                                              title: `Set ${name}`,
                                              label: mysql
                                                  ? 'New global value'
                                                  : 'New value (ALTER SYSTEM)',
                                              initial: current,
                                              confirmLabel: 'Preview',
                                              validate: (v) =>
                                                  v === current ? 'Enter a different value.' : null,
                                              onSubmit: (value) =>
                                                  review(
                                                      profileId,
                                                      reload,
                                                      `Set ${name} to ${value}?`,
                                                      setVariableSql(dialect, name, value),
                                                      {
                                                          description: mysql
                                                              ? 'Applies to new connections until the server restarts. Persist it in the configuration file to keep it.'
                                                              : 'Written to postgresql.auto.conf and reloaded. Some settings need a restart.',
                                                          confirmLabel: 'Set',
                                                      },
                                                  ),
                                          })
                                      }
                                  >
                                      Edit
                                  </Button>
                              );
                          }
                        : undefined
                }
            />
        </>
    );
}

/* ---------- Processes ---------- */

export function ProcessesSection({ profileId, engine, can }: SectionProps) {
    const { db } = useDbManager();
    const dialect = dialectOf(engine);
    const [version, setVersion] = useState(0);
    const [auto, setAuto] = useState(false);
    const [data, setData] = useState<RowsState>({ state: 'loading' });

    useEffect(() => {
        if (!db) return;
        let cancelled = false;
        db.sessions(profileId)
            .then((sessions: DbSessionInfo[]) => {
                if (cancelled) return;
                setData({
                    state: 'ready',
                    columns: ['id', 'user', 'database', 'state', 'seconds', 'statement'],
                    rows: sessions.map((s) => [
                        s.id,
                        s.user ?? null,
                        s.database ?? null,
                        s.state ?? null,
                        s.seconds ?? null,
                        s.statement ?? null,
                    ]),
                    complete: true,
                });
            })
            .catch((e: unknown) => !cancelled && setData({ state: 'error', message: message(e) }));
        return () => {
            cancelled = true;
        };
    }, [db, profileId, version]);

    useEffect(() => {
        if (!auto) return;
        const timer = setInterval(() => setVersion((v) => v + 1), 5000);
        return () => clearInterval(timer);
    }, [auto]);

    const reload = () => setVersion((v) => v + 1);
    return (
        <RowsTable
            data={data}
            label="processes"
            onReload={reload}
            emptyText="No other sessions."
            toolbar={
                <Switch
                    label="Refresh every 5 s"
                    checked={auto}
                    onChange={(e) => setAuto(e.currentTarget.checked)}
                />
            }
            actions={
                can.killProcess.available
                    ? (row, columns) => {
                          const id = textOf(columns, row, 'id');
                          return (
                              <span className="inline-flex gap-1">
                                  <Button
                                      size="xs"
                                      variant="subtle"
                                      onClick={() =>
                                          review(
                                              profileId,
                                              reload,
                                              `Cancel the statement of session ${id}?`,
                                              [killSessionSql(dialect, id, 'query')],
                                              { confirmLabel: 'Cancel statement' },
                                          )
                                      }
                                  >
                                      Cancel query
                                  </Button>
                                  <Button
                                      size="xs"
                                      variant="subtle"
                                      color="red"
                                      onClick={() =>
                                          review(
                                              profileId,
                                              reload,
                                              `End session ${id}?`,
                                              [killSessionSql(dialect, id, 'connection')],
                                              {
                                                  description:
                                                      'The client is disconnected and any open transaction is rolled back.',
                                                  confirmLabel: 'End session',
                                                  danger: true,
                                              },
                                          )
                                      }
                                  >
                                      End
                                  </Button>
                              </span>
                          );
                      }
                    : undefined
            }
        />
    );
}

/* ---------- MySQL: engines, character sets ---------- */

export function EnginesSection(props: SectionProps) {
    const { data, reload } = useRead(props, 'engines');
    return (
        <RowsTable data={data} label="storage engines" onReload={reload} emptyText="No engines." />
    );
}

export function CharsetsSection(props: SectionProps) {
    const [view, setView] = useState<'charsets' | 'collations'>('charsets');
    const { data, reload } = useRead(props, view);
    return (
        <RowsTable
            data={data}
            label={view === 'charsets' ? 'character sets' : 'collations'}
            onReload={reload}
            toolbar={
                <SegmentedControl
                    size="xs"
                    data={[
                        { value: 'charsets', label: 'Character sets' },
                        { value: 'collations', label: 'Collations' },
                    ]}
                    value={view}
                    onChange={(v) => setView(v as typeof view)}
                />
            }
        />
    );
}

/* ---------- PostgreSQL: schemas, extensions, sequences ---------- */

export function SchemasSection(props: SectionProps) {
    const { profileId, engine, can } = props;
    const { data, reload } = useRead(props, 'schemas');
    const dialect = dialectOf(engine);
    return (
        <RowsTable
            data={data}
            label="schemas"
            onReload={reload}
            toolbar={
                <Gated availability={can.schemas}>
                    {(disabled) => (
                        <Button
                            size="xs"
                            leftSection={<IconPlus size={14} />}
                            disabled={disabled}
                            onClick={() =>
                                openAdminDialog({
                                    kind: 'prompt',
                                    title: 'New schema',
                                    label: 'Name',
                                    confirmLabel: 'Preview',
                                    onSubmit: (name) =>
                                        review(
                                            profileId,
                                            reload,
                                            `Create schema ${name}`,
                                            [createSchemaSql(dialect, name)],
                                            { confirmLabel: 'Create' },
                                        ),
                                })
                            }
                        >
                            New schema
                        </Button>
                    )}
                </Gated>
            }
            actions={(row, columns) => {
                const name = textOf(columns, row, 'name');
                return (
                    <span className="inline-flex gap-1">
                        <Button
                            size="xs"
                            variant="subtle"
                            onClick={() =>
                                openAdminDialog({
                                    kind: 'databaseOps',
                                    profileId,
                                    target: { kind: 'schema', schema: name },
                                })
                            }
                        >
                            Operations
                        </Button>
                        <Button
                            size="xs"
                            variant="subtle"
                            color="red"
                            onClick={() =>
                                review(
                                    profileId,
                                    reload,
                                    `Drop schema ${name}?`,
                                    [dropSchemaSql(dialect, name)],
                                    {
                                        description:
                                            'The schema must be empty; the server refuses to drop one that holds objects.',
                                        confirmLabel: 'Drop schema',
                                        danger: true,
                                    },
                                )
                            }
                        >
                            Drop
                        </Button>
                    </span>
                );
            }}
        />
    );
}

export function ExtensionsSection(props: SectionProps) {
    const { profileId, engine } = props;
    const [view, setView] = useState<'extensions' | 'availableExtensions'>('extensions');
    const { data, reload } = useRead(props, view);
    const dialect = dialectOf(engine);
    return (
        <RowsTable
            data={data}
            label="extensions"
            onReload={reload}
            emptyText="No extensions."
            deniedHint="Managed services allow only the extensions they list."
            toolbar={
                <SegmentedControl
                    size="xs"
                    data={[
                        { value: 'extensions', label: 'Installed' },
                        { value: 'availableExtensions', label: 'Available' },
                    ]}
                    value={view}
                    onChange={(v) => setView(v as typeof view)}
                />
            }
            actions={(row, columns) => {
                const name = textOf(columns, row, 'name');
                if (view === 'extensions') {
                    return (
                        <Button
                            size="xs"
                            variant="subtle"
                            color="red"
                            onClick={() =>
                                review(
                                    profileId,
                                    reload,
                                    `Drop extension ${name}?`,
                                    [dropExtensionSql(dialect, name)],
                                    {
                                        description:
                                            'Objects that depend on the extension block this; it never cascades from here.',
                                        confirmLabel: 'Drop extension',
                                        danger: true,
                                    },
                                )
                            }
                        >
                            Drop
                        </Button>
                    );
                }
                if (textOf(columns, row, 'installed_version')) return null;
                return (
                    <Button
                        size="xs"
                        variant="subtle"
                        onClick={() =>
                            review(
                                profileId,
                                reload,
                                `Install extension ${name}`,
                                [createExtensionSql(dialect, name)],
                                { confirmLabel: 'Install' },
                            )
                        }
                    >
                        Install
                    </Button>
                );
            }}
        />
    );
}

export function SequencesSection(props: SectionProps) {
    const { profileId, engine } = props;
    const { data, reload } = useRead(props, 'sequences');
    const dialect = dialectOf(engine);
    return (
        <RowsTable
            data={data}
            label="sequences"
            onReload={reload}
            emptyText="No sequences."
            toolbar={
                <Button
                    size="xs"
                    leftSection={<IconPlus size={14} />}
                    onClick={() =>
                        openAdminDialog({
                            kind: 'prompt',
                            title: 'New sequence',
                            label: 'Name, or schema.name',
                            confirmLabel: 'Preview',
                            onSubmit: (value) => {
                                const [schema, name] = value.includes('.')
                                    ? (value.split('.', 2) as [string, string])
                                    : [undefined, value];
                                review(
                                    profileId,
                                    reload,
                                    `Create sequence ${value}`,
                                    [createSequenceSql(dialect, { schema, name })],
                                    { confirmLabel: 'Create' },
                                );
                            },
                        })
                    }
                >
                    New sequence
                </Button>
            }
            actions={(row, columns) => {
                const ref = {
                    schema: textOf(columns, row, 'schema'),
                    name: textOf(columns, row, 'name'),
                };
                return (
                    <span className="inline-flex gap-1">
                        <Button
                            size="xs"
                            variant="subtle"
                            onClick={() =>
                                openAdminDialog({
                                    kind: 'prompt',
                                    title: `Restart ${ref.name}`,
                                    label: 'Next value',
                                    initial: '1',
                                    confirmLabel: 'Preview',
                                    validate: (v) =>
                                        /^-?\d+$/.test(v) ? null : 'Enter a whole number.',
                                    onSubmit: (value) =>
                                        review(
                                            profileId,
                                            reload,
                                            `Restart ${ref.name} at ${value}?`,
                                            [restartSequenceSql(dialect, ref, value)],
                                            { confirmLabel: 'Restart' },
                                        ),
                                })
                            }
                        >
                            Restart
                        </Button>
                        <Button
                            size="xs"
                            variant="subtle"
                            color="red"
                            onClick={() =>
                                review(
                                    profileId,
                                    reload,
                                    `Drop sequence ${ref.name}?`,
                                    [dropSequenceSql(dialect, ref)],
                                    { confirmLabel: 'Drop sequence', danger: true },
                                )
                            }
                        >
                            Drop
                        </Button>
                    </span>
                );
            }}
        />
    );
}
