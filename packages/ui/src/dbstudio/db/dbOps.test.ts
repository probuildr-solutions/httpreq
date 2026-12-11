/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { describe, expect, it } from 'vitest';
import type { DbHostEvent } from '@httpreq/shared';
import type { DbApi } from './dbApi';
import { createDbOps } from './dbOps';

/** A host that, like the real one, refuses a statement while another is still working. */
function fakeHost() {
    const listeners = new Set<(event: DbHostEvent) => void>();
    let working = false;
    let conflicts = 0;
    const db = {
        onEvent: (listener: (event: DbHostEvent) => void) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        startQuery: async (_connection: string, queryId: string) => {
            if (working) {
                conflicts++;
                throw new Error('A statement is already running on this connection.');
            }
            working = true;
            setTimeout(() => {
                working = false;
                for (const listener of listeners)
                    listener({
                        topic: 'query.state',
                        payload: {
                            queryId,
                            connectionId: 'c',
                            snapshot: { state: 'completed', results: [], elapsedMs: 1 },
                        },
                    } as unknown as DbHostEvent);
            }, 10);
        },
        page: async () => null,
        closeQuery: async () => undefined,
    } as unknown as DbApi;
    return { db, conflicts: () => conflicts };
}

describe('statements started from code', () => {
    it('wait for each other on one connection instead of conflicting', async () => {
        const host = fakeHost();
        const ops = createDbOps(
            host.db,
            async () => true,
            () => undefined,
        );
        const results = await Promise.all([
            ops.fetchRows('c', 'SELECT 1'),
            ops.fetchRows('c', 'SELECT 2'),
            ops.execute('c', ['SELECT 3']),
            ops.fetchRows('c', 'SELECT 4'),
        ]);
        expect(host.conflicts()).toBe(0);
        expect(results[2]).toEqual([expect.objectContaining({ ok: true })]);
    });

    it('keep going after one of them fails', async () => {
        const host = fakeHost();
        const ops = createDbOps(
            host.db,
            async (id) => id !== 'down',
            () => undefined,
        );
        const [bad, good] = await Promise.allSettled([
            ops.fetchRows('down', 'SELECT 1'),
            ops.fetchRows('down', 'SELECT 2'),
        ]);
        expect(bad.status).toBe('rejected');
        expect(good.status).toBe('rejected');
        const ok = await ops.fetchRows('c', 'SELECT 3');
        expect(ok.complete).toBe(true);
    });
});
