/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { useAdmin, type AdminKind } from './adminStore';
import { DocumentEditor } from './DocumentEditor';
import { EmbeddedSql } from './EmbeddedSql';
import { IndexManager } from './IndexManager';
import { TriggerManager } from './TriggerManager';
import { ErDiagram } from './ErDiagram';
import { TableBrowser } from './TableBrowser';
import { TableDesigner } from './TableDesigner';
import { PrivilegesView } from './PrivilegesView';
import { TableNav } from './TableNav';
import { TableStructure } from './TableStructure';
import { TABLE_SECTIONS } from './tableSections';
import { DatabaseView } from './server/DatabaseView';
import { ServerAdmin } from './server/ServerAdmin';
import { TableOperations } from './server/TableOperations';
import { CollectionDesigner } from './forms/CollectionDesigner';
import { EventEditor } from './forms/EventEditor';
import { RoutineEditor } from './forms/RoutineEditor';
import { TriggerEditor } from './forms/TriggerEditor';

/** Renders an admin tab: for a table, the table's tabs above whichever section is shown. */
export function AdminTabView({ id }: { id: string }) {
    const kind = useAdmin((state) => state.tabs[id]?.kind);
    const aboutTable = useAdmin(
        (state) => !!state.tabs[id]?.name && TABLE_SECTIONS.includes(state.tabs[id]!.kind),
    );
    if (!aboutTable) return <Section id={id} kind={kind} />;
    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <TableNav id={id} />
            <Section id={id} kind={kind} />
        </div>
    );
}

function Section({ id, kind }: { id: string; kind: AdminKind | undefined }) {
    switch (kind) {
        case 'table':
            return <TableBrowser id={id} />;
        case 'sql':
            return <EmbeddedSql id={id} />;
        case 'structure':
            return <TableStructure id={id} />;
        case 'privileges':
            return <PrivilegesView id={id} />;
        case 'design':
            return <TableDesigner id={id} />;
        case 'er':
            return <ErDiagram id={id} />;
        case 'documents':
            return <DocumentEditor id={id} />;
        case 'indexes':
            return <IndexManager id={id} />;
        case 'triggers':
            return <TriggerManager id={id} />;
        case 'server':
            return <ServerAdmin id={id} />;
        case 'database':
            return <DatabaseView id={id} />;
        case 'operations':
            return <TableOperations id={id} />;
        case 'trigger-editor':
            return <TriggerEditor id={id} />;
        case 'procedure-editor':
            return <RoutineEditor id={id} kind="procedure" />;
        case 'function-editor':
            return <RoutineEditor id={id} kind="function" />;
        case 'event-editor':
            return <EventEditor id={id} />;
        case 'collection-designer':
            return <CollectionDesigner id={id} />;
        default:
            return null;
    }
}
