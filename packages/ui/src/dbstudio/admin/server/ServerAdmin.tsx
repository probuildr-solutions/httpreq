/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useMemo } from 'react';
import {
    IconWaveSine,
    IconCode,
    IconDatabase,
    IconListDetails,
    IconListNumbers,
    IconPlug,
    IconSchema,
    IconServer,
    IconSettings,
    IconKey,
    type Icon,
} from '../../../icons';
import { CLOUD_LABEL, serverActions, type ServerAction } from '@httpreq/db-admin';
import { Alert, Badge, Tabs, Text, Tooltip } from '../../../kit';
import { useProfiles } from '../../db/profiles';
import { patchAdmin, useAdmin } from '../adminStore';
import {
    CharsetsSection,
    DatabasesSection,
    EnginesSection,
    ExtensionsSection,
    ProcessesSection,
    SchemasSection,
    SequencesSection,
    StatusSection,
    UsersSection,
    VariablesSection,
    type SectionProps,
} from './sections';
import { useServerContext } from './useServerRows';

interface SectionDef {
    id: string;
    label: string;
    icon: Icon;
    /** The action whose availability decides whether the section is listed. */
    needs: ServerAction;
    render: (props: SectionProps) => React.ReactNode;
}

const SECTIONS: SectionDef[] = [
    {
        id: 'databases',
        label: 'Databases',
        icon: IconDatabase,
        needs: 'databases',
        render: (p) => <DatabasesSection {...p} />,
    },
    {
        id: 'schemas',
        label: 'Schemas',
        icon: IconSchema,
        needs: 'schemas',
        render: (p) => <SchemasSection {...p} />,
    },
    {
        id: 'users',
        label: 'Users and privileges',
        icon: IconKey,
        needs: 'users',
        render: (p) => <UsersSection {...p} />,
    },
    {
        id: 'status',
        label: 'Status',
        icon: IconWaveSine,
        needs: 'status',
        render: (p) => <StatusSection {...p} />,
    },
    {
        id: 'variables',
        label: 'Variables',
        icon: IconCode,
        needs: 'variables',
        render: (p) => <VariablesSection {...p} />,
    },
    {
        id: 'processes',
        label: 'Processes',
        icon: IconListDetails,
        needs: 'processes',
        render: (p) => <ProcessesSection {...p} />,
    },
    {
        id: 'engines',
        label: 'Engines',
        icon: IconSettings,
        needs: 'engines',
        render: (p) => <EnginesSection {...p} />,
    },
    {
        id: 'charsets',
        label: 'Character sets',
        icon: IconListDetails,
        needs: 'charsets',
        render: (p) => <CharsetsSection {...p} />,
    },
    {
        id: 'extensions',
        label: 'Extensions',
        icon: IconPlug,
        needs: 'extensions',
        render: (p) => <ExtensionsSection {...p} />,
    },
    {
        id: 'sequences',
        label: 'Sequences',
        icon: IconListNumbers,
        needs: 'sequences',
        render: (p) => <SequencesSection {...p} />,
    },
];

/**
 * Server administration for MySQL, MariaDB and PostgreSQL: databases (or schemas), accounts and
 * privileges, status counters, variables, running sessions, and the engine-specific catalogs
 * (storage engines and character sets; extensions and sequences). What is listed follows the
 * engine, the version, the hosting service that was detected, and what the account may do; a
 * section the engine does not have is not drawn, and one the account cannot read says why.
 */
export function ServerAdmin({ id }: { id: string }) {
    const tab = useAdmin((state) => state.tabs[id]);
    const profile = useProfiles((state) => state.profiles.find((p) => p.id === tab?.profileId));
    const ctx = useServerContext(tab?.profileId ?? '');
    const can = useMemo(() => (ctx ? serverActions(ctx) : null), [ctx]);
    if (!tab) return null;

    if (!ctx || !can) {
        return (
            <div className="p-3" data-testid="server-admin">
                <Alert color="yellow" title="Not connected">
                    Connect to {profile?.name ?? 'the server'} to administer it.
                </Alert>
            </div>
        );
    }

    const sections = SECTIONS.filter((s) => {
        // A section the engine has no concept of is left out; one that is merely restricted stays.
        if (ctx.engine === 'mysql') return !['schemas', 'extensions', 'sequences'].includes(s.id);
        return !['engines', 'charsets'].includes(s.id);
    });
    const requested = typeof tab.state.section === 'string' ? tab.state.section : 'databases';
    const section = sections.find((s) => s.id === requested) ?? sections[0]!;
    const props: SectionProps = { profileId: tab.profileId, engine: ctx.engine, can };

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-testid="server-admin">
            <div className="box-border flex h-8 flex-none items-center gap-2 border-b border-line bg-chrome px-2">
                <IconServer size={14} />
                <Text size="sm" className="font-medium">
                    Server: {profile?.name ?? 'Server'}
                </Text>
                <Badge size="sm" color="gray">
                    {ctx.product} {ctx.version}
                </Badge>
                <Tooltip label="Detected from the host name and what the server reports. Managed services limit what an account may do.">
                    <Badge size="sm" color={ctx.provider === 'self-managed' ? 'gray' : 'blue'}>
                        {CLOUD_LABEL[ctx.provider]}
                    </Badge>
                </Tooltip>
                {ctx.permissions && !ctx.permissions.schema && (
                    <Badge size="sm" color="yellow">
                        Read-limited account
                    </Badge>
                )}
            </div>
            <Tabs
                value={section.id}
                onChange={(value) =>
                    value && patchAdmin(id, (t) => ({ state: { ...t.state, section: value } }))
                }
                className="min-h-0 flex-1"
            >
                <Tabs.List className="hr-db-nav flex-none overflow-x-auto">
                    {sections.map((s) => (
                        <Tabs.Tab editor key={s.id} value={s.id}>
                            <s.icon size={14} />
                            {s.label}
                        </Tabs.Tab>
                    ))}
                </Tabs.List>
                <Tabs.Panel value={section.id} className="flex min-h-0 flex-1 flex-col">
                    <h2 className="hr-db-title">{section.label}</h2>
                    {section.render(props)}
                </Tabs.Panel>
            </Tabs>
        </div>
    );
}
