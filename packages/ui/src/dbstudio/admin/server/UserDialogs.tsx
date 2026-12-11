/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useState } from 'react';
import {
    PRIVILEGES,
    createUserSql,
    dialectOf,
    grantRoleSql,
    grantSql,
    revokeSql,
    setPasswordSql,
    type GrantLevel,
    type SensitiveStatement,
} from '@httpreq/db-admin';
import { AppModal } from '../../../AppModal';
import {
    Alert,
    Button,
    Checkbox,
    PasswordInput,
    SegmentedControl,
    Text,
    TextInput,
} from '../../../kit';
import { RunStatementsDialog } from '../RunStatementsDialog';

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Statements whose text hides a secret, previewed and then run as written. */
function SensitivePreview({
    title,
    statements,
    profileId,
    confirmLabel,
    onBack,
    onDone,
}: {
    title: string;
    statements: SensitiveStatement[];
    profileId: string;
    confirmLabel: string;
    onBack: () => void;
    onDone: () => void;
}) {
    return (
        <RunStatementsDialog
            title={title}
            description="The password is hidden here and is sent to the server as typed."
            statements={statements.map((s) => s.sql)}
            display={statements.map((s) => s.preview)}
            profileId={profileId}
            confirmLabel={confirmLabel}
            onClose={onBack}
            onDone={onDone}
        />
    );
}

/** New MySQL account or PostgreSQL role. */
export function CreateUserDialog({
    profileId,
    engine,
    onClose,
    onDone,
}: {
    profileId: string;
    engine: 'mysql' | 'postgresql';
    onClose: () => void;
    onDone: () => void;
}) {
    const dialect = dialectOf(engine);
    const mysql = engine === 'mysql';
    const [name, setName] = useState('');
    const [host, setHost] = useState('%');
    const [password, setPassword] = useState('');
    const [login, setLogin] = useState(true);
    const [createDb, setCreateDb] = useState(false);
    const [createRole, setCreateRole] = useState(false);
    const [locked, setLocked] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [preview, setPreview] = useState<SensitiveStatement[] | null>(null);

    if (preview) {
        return (
            <SensitivePreview
                title={`Create ${mysql ? 'user' : 'role'} ${name.trim()}`}
                statements={preview}
                profileId={profileId}
                confirmLabel="Create"
                onBack={() => setPreview(null)}
                onDone={onDone}
            />
        );
    }
    return (
        <AppModal
            opened
            onClose={onClose}
            title={mysql ? 'New user account' : 'New role'}
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        size="xs"
                        disabled={!name.trim()}
                        onClick={() => {
                            try {
                                setError(null);
                                setPreview([
                                    createUserSql(dialect, {
                                        name: name.trim(),
                                        host: host.trim() || '%',
                                        password: password || undefined,
                                        login,
                                        createDb,
                                        createRole,
                                        locked,
                                    }),
                                ]);
                            } catch (e) {
                                setError(message(e));
                            }
                        }}
                    >
                        Preview
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-3">
                <TextInput
                    autoFocus
                    label={mysql ? 'User name' : 'Role name'}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                {mysql && (
                    <TextInput
                        label="Host"
                        description="% allows any host."
                        value={host}
                        onChange={(e) => setHost(e.target.value)}
                    />
                )}
                <PasswordInput
                    label="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                />
                {mysql ? (
                    <Checkbox
                        label="Create the account locked"
                        checked={locked}
                        onChange={(e) => setLocked(e.currentTarget.checked)}
                    />
                ) : (
                    <div className="flex flex-col gap-1">
                        <Checkbox
                            label="Can log in"
                            checked={login}
                            onChange={(e) => setLogin(e.currentTarget.checked)}
                        />
                        <Checkbox
                            label="Can create databases"
                            checked={createDb}
                            onChange={(e) => setCreateDb(e.currentTarget.checked)}
                        />
                        <Checkbox
                            label="Can create roles"
                            checked={createRole}
                            onChange={(e) => setCreateRole(e.currentTarget.checked)}
                        />
                    </div>
                )}
                {error && <Alert color="red">{error}</Alert>}
            </div>
        </AppModal>
    );
}

export function PasswordDialog({
    profileId,
    engine,
    user,
    onClose,
    onDone,
}: {
    profileId: string;
    engine: 'mysql' | 'postgresql';
    user: { name: string; host?: string };
    onClose: () => void;
    onDone: () => void;
}) {
    const [password, setPassword] = useState('');
    const [again, setAgain] = useState('');
    const [preview, setPreview] = useState<SensitiveStatement[] | null>(null);
    const mismatch = again !== '' && again !== password;
    if (preview) {
        return (
            <SensitivePreview
                title={`Change the password of ${user.name}`}
                statements={preview}
                profileId={profileId}
                confirmLabel="Change password"
                onBack={() => setPreview(null)}
                onDone={onDone}
            />
        );
    }
    return (
        <AppModal
            opened
            onClose={onClose}
            title={`Password for ${user.name}`}
            size="sm"
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        size="xs"
                        disabled={!password || password !== again}
                        onClick={() =>
                            setPreview([setPasswordSql(dialectOf(engine), user, password)])
                        }
                    >
                        Preview
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-3">
                <PasswordInput
                    autoFocus
                    label="New password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                />
                <PasswordInput
                    label="Repeat the password"
                    value={again}
                    error={mismatch ? 'The passwords differ.' : undefined}
                    onChange={(e) => setAgain(e.target.value)}
                />
            </div>
        </AppModal>
    );
}

/** Grant or revoke privileges of one account, at the server, database, schema or table level. */
export function GrantDialog({
    profileId,
    engine,
    user,
    revoke,
    target,
    onClose,
    onDone,
}: {
    /** What the privileges are for, when the screen already says. */
    target?: { level: GrantLevel; database?: string; schema?: string; table?: string };
    profileId: string;
    engine: 'mysql' | 'postgresql';
    user: { name: string; host?: string };
    revoke: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const dialect = dialectOf(engine);
    const mysql = engine === 'mysql';
    const levels: { value: GrantLevel; label: string }[] = mysql
        ? [
              { value: 'global', label: 'Server' },
              { value: 'database', label: 'Database' },
              { value: 'table', label: 'Table' },
          ]
        : [
              { value: 'database', label: 'Database' },
              { value: 'schema', label: 'Schema' },
              { value: 'table', label: 'Table' },
          ];
    const [level, setLevel] = useState<GrantLevel>(target?.level ?? (mysql ? 'database' : 'table'));
    const [database, setDatabase] = useState(target?.database ?? '');
    const [schema, setSchema] = useState(target?.schema ?? (mysql ? '' : 'public'));
    const [table, setTable] = useState(target?.table ?? '');
    const [privileges, setPrivileges] = useState<string[]>([]);
    const [grantOption, setGrantOption] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [statements, setStatements] = useState<string[] | null>(null);

    const available: readonly string[] = mysql
        ? PRIVILEGES.mysql[level === 'schema' ? 'database' : level]
        : PRIVILEGES.postgresql[level];
    const verb = revoke ? 'Revoke' : 'Grant';

    if (statements) {
        return (
            <RunStatementsDialog
                title={`${verb} privileges ${revoke ? 'from' : 'to'} ${user.name}`}
                statements={statements}
                profileId={profileId}
                confirmLabel={verb}
                danger={revoke}
                onClose={() => setStatements(null)}
                onDone={onDone}
            />
        );
    }
    return (
        <AppModal
            opened
            onClose={onClose}
            title={`${verb} privileges · ${user.name}`}
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        size="xs"
                        disabled={privileges.length === 0}
                        onClick={() => {
                            try {
                                setError(null);
                                const spec = {
                                    privileges,
                                    level,
                                    database: database.trim() || undefined,
                                    schema: schema.trim() || undefined,
                                    table: table.trim() || undefined,
                                    grantee: user,
                                    withGrantOption: grantOption,
                                };
                                setStatements([
                                    revoke ? revokeSql(dialect, spec) : grantSql(dialect, spec),
                                ]);
                            } catch (e) {
                                setError(message(e));
                            }
                        }}
                    >
                        Preview
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-3">
                <SegmentedControl
                    size="xs"
                    data={levels}
                    value={level}
                    onChange={(v) => {
                        setLevel(v as GrantLevel);
                        setPrivileges([]);
                    }}
                />
                {(level === 'database' || (mysql && level === 'table')) && (
                    <TextInput
                        label="Database"
                        value={database}
                        onChange={(e) => setDatabase(e.target.value)}
                    />
                )}
                {!mysql && (level === 'schema' || level === 'table') && (
                    <TextInput
                        label="Schema"
                        value={schema}
                        onChange={(e) => setSchema(e.target.value)}
                    />
                )}
                {level === 'table' && (
                    <TextInput
                        label="Table"
                        value={table}
                        onChange={(e) => setTable(e.target.value)}
                    />
                )}
                <div>
                    <Text size="sm" className="mb-1 font-medium">
                        Privileges
                    </Text>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                        {available.map((p) => (
                            <Checkbox
                                key={p}
                                label={p}
                                checked={privileges.includes(p)}
                                onChange={(e) =>
                                    setPrivileges((current) =>
                                        e.currentTarget.checked
                                            ? [...current, p]
                                            : current.filter((x) => x !== p),
                                    )
                                }
                            />
                        ))}
                    </div>
                </div>
                {!revoke && (
                    <Checkbox
                        label="Allow this account to grant them to others"
                        checked={grantOption}
                        onChange={(e) => setGrantOption(e.currentTarget.checked)}
                    />
                )}
                {error && <Alert color="red">{error}</Alert>}
            </div>
        </AppModal>
    );
}

/** PostgreSQL: add a role to, or remove it from, another role. */
export function MembershipDialog({
    profileId,
    role,
    onClose,
    onDone,
}: {
    profileId: string;
    role: string;
    onClose: () => void;
    onDone: () => void;
}) {
    const [other, setOther] = useState('');
    const [direction, setDirection] = useState<'grant' | 'revoke'>('grant');
    const [statements, setStatements] = useState<string[] | null>(null);
    if (statements) {
        return (
            <RunStatementsDialog
                title="Role membership"
                statements={statements}
                profileId={profileId}
                onClose={() => setStatements(null)}
                onDone={onDone}
            />
        );
    }
    return (
        <AppModal
            opened
            onClose={onClose}
            title={`Membership · ${role}`}
            size="sm"
            footer={
                <>
                    <Button size="xs" variant="subtle" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        size="xs"
                        disabled={!other.trim()}
                        onClick={() =>
                            setStatements([
                                grantRoleSql(
                                    dialectOf('postgresql'),
                                    role,
                                    other.trim(),
                                    direction === 'revoke',
                                ),
                            ])
                        }
                    >
                        Preview
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-3">
                <SegmentedControl
                    size="xs"
                    data={[
                        { value: 'grant', label: `Make a member of ${role}` },
                        { value: 'revoke', label: `Remove from ${role}` },
                    ]}
                    value={direction}
                    onChange={(v) => setDirection(v as typeof direction)}
                />
                <TextInput label="Role" value={other} onChange={(e) => setOther(e.target.value)} />
            </div>
        </AppModal>
    );
}
