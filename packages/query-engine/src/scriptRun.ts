/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import {
	DbError,
	toDbError,
	type DbErrorInfo,
	type Execution,
	type RelationalSession,
} from '@httpreq/db-core';
import type { ChunkReader } from '@httpreq/file-engine';
import type { SqlDialect } from '@httpreq/sql-parser';
import { streamStatements, type ScriptStatement } from './statements';

export type ScriptState = 'running' | 'done' | 'failed' | 'cancelled';

export interface ScriptOptions {
	/** What to do when a statement fails. */
	onError: 'stop' | 'continue';
	/** Per-statement time limit; 0 for none. */
	statementTimeoutMs?: number;
	/** First and last byte of the part of the file to run (a selection of statements). */
	start?: number;
	end?: number;
	/**
	 * Commits about every this many bytes of statements instead of after each one, which is far
	 * faster for dumps with many small inserts. 0 or absent leaves the server's autocommit on.
	 */
	commitBytes?: number;
	/** The server's packet limit: a longer statement is reported instead of sent. */
	maxStatementBytes?: number;
	/**
	 * Carries on an interrupted run. Statements up to the checkpoint are skipped, except those
	 * that set up the session (`SET`, `USE`), which are run again on the new connection.
	 */
	resume?: ScriptCheckpoint;
	/** Called each time everything up to a point in the file is committed. */
	onCheckpoint?: (checkpoint: ScriptCheckpoint) => void;
	/** Resolves when the run may continue (pausing). */
	waitIfPaused?: () => Promise<void>;
}

/** A point in a script up to which everything is committed. */
export interface ScriptCheckpoint {
	/** The end of the last committed statement, in bytes. */
	offset: number;
	/** Statements run up to there. */
	executed: number;
}

export interface ScriptError {
	/** Which statement (0-based, among those sent). */
	statement: number;
	line: number;
	error: DbErrorInfo;
	/** The beginning of the statement, to recognise it. */
	preview: string;
}

export interface ScriptProgress {
	state: ScriptState;
	/** Statements that finished, successfully or not. */
	executed: number;
	failed: number;
	/** Rows changed, summed over the statements that change data. */
	affectedRows: number;
	/** Rows returned by statements that return rows (not kept). */
	rowsReturned: number;
	bytesRead: number;
	totalBytes: number;
	elapsedMs: number;
	/** The first failures, up to a cap. */
	errors: ScriptError[];
	/** The statement running now, shortened. */
	current?: string;
}

const MAX_ERRORS = 100;
const PREVIEW_CHARS = 120;
/** A deadlock rolls back the whole transaction, not only the statement. */
const DEADLOCK = 1213;
/** How long a cancel waits for the running statement to finish before killing it. */
const CANCEL_GRACE_MS = 1_500;

/** The beginning of a statement on one line, without decoding all of a large one. */
const previewOf = (bytes: Uint8Array): string =>
	Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.length, PREVIEW_CHARS * 4))
		.toString('utf8')
		.replace(/\s+/g, ' ')
		.slice(0, PREVIEW_CHARS);

/** The first words of a statement, past comments and the opening of an executable comment. */
const headOf = (bytes: Uint8Array): string =>
	Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.length, 4096))
		.toString('latin1')
		.replace(/^(\s+|--[^\n]*\n|#[^\n]*\n|\/\*(?!M?!)[\s\S]*?\*\/|\/\*M?!\d*)+/, '')
		.slice(0, 80)
		.toUpperCase();

/** Statements before which the server commits whatever is open, without being asked. */
const COMMITS_IMPLICITLY =
	/^(CREATE|ALTER|DROP|RENAME|TRUNCATE|LOCK|UNLOCK|GRANT|REVOKE|ANALYZE|OPTIMIZE|REPAIR|FLUSH|START|BEGIN|SET\s+AUTOCOMMIT)\b/;

/** Whether a statement only sets up the session, and so is safe and needed to run again. */
const setsSession = (head: string): boolean =>
	/^USE\b/.test(head) ||
	(/^SET\b/.test(head) && !/GLOBAL|GTID_PURGED|^SET\s+PASSWORD/.test(head));

/**
 * Runs an SQL file against a session, statement by statement, reading the file as it goes.
 *
 * The file is never indexed or held: each statement is cut out of the stream as soon as its
 * terminator is seen and sent, so a script of millions of statements starts at once and uses a
 * constant amount of memory. Rows that statements return are counted, not kept (use a query tab
 * to look at results). Cancelling stops the running statement on the server.
 */
export class ScriptRun {
	private progress: ScriptProgress;
	private readonly startedAt = Date.now();
	private cancelled = false;
	private current: Execution | null = null;
	private readonly listeners = new Set<(progress: ScriptProgress) => void>();
	private lastNotify = 0;
	private readonly done: Promise<void>;
	private readonly abort = new AbortController();
	/** Settles when the running statement has ended, however it ended. */
	private currentEnded: Promise<void> = Promise.resolve();
	/** The script is inside a transaction of its own, or has turned autocommit off itself. */
	private fileTransaction = false;
	private fileManualCommit = false;

	constructor(
		session: RelationalSession,
		private readonly reader: ChunkReader,
		dialect: SqlDialect,
		private readonly options: ScriptOptions,
	) {
		this.progress = {
			state: 'running',
			executed: 0,
			failed: 0,
			affectedRows: 0,
			rowsReturned: 0,
			bytesRead: 0,
			totalBytes: (options.end ?? reader.size) - (options.start ?? 0),
			elapsedMs: 0,
			errors: [],
		};
		this.done = this.run(session, dialect);
	}

	get finished(): Promise<void> {
		return this.done;
	}

	snapshot(): ScriptProgress {
		return {
			...this.progress,
			elapsedMs: Date.now() - this.startedAt,
			errors: [...this.progress.errors],
		};
	}

	onChange(listener: (progress: ScriptProgress) => void): () => void {
		this.listeners.add(listener);
		return () => void this.listeners.delete(listener);
	}

	async cancel(): Promise<void> {
		this.cancelled = true;
		this.abort.abort();
		const running = this.current;
		if (!running) return;
		// Most statements end in milliseconds. Letting one do so means its outcome is known; a
		// kill that arrives after the server has finished is still reported as a cancellation.
		let timer: ReturnType<typeof setTimeout> | undefined;
		await Promise.race([
			this.currentEnded,
			new Promise<void>((resolve) => (timer = setTimeout(resolve, CANCEL_GRACE_MS))),
		]);
		clearTimeout(timer);
		if (this.current === running) await running.cancel().catch(() => undefined);
	}

	private async run(session: RelationalSession, dialect: SqlDialect): Promise<void> {
		const base = this.options.start ?? 0;
		const resume = this.options.resume;
		const commitBytes = this.options.commitBytes ?? 0;
		if (resume) this.progress.executed = resume.executed;
		let uncommitted = 0;
		/** The end of the last statement that has run, committed or not. */
		let reached: number | undefined;
		/** A failure has made the point reached unreliable: keep the last checkpoint. */
		let lost = false;
		/** A statement was killed part way: whether it took effect is not known. */
		let interrupted = false;
		const checkpoint = () => {
			if (reached !== undefined && !lost)
				this.options.onCheckpoint?.({ offset: reached, executed: this.progress.executed });
		};
		let batching = false;
		let stopped = false;
		try {
			if (commitBytes > 0) {
				await this.execute(session, 'SET autocommit=0');
				batching = true;
			}
			for await (const statement of streamStatements(this.reader, dialect, {
				start: this.options.start,
				end: this.options.end,
				signal: this.abort.signal,
			})) {
				await this.options.waitIfPaused?.();
				if (this.cancelled) break;
				this.progress.bytesRead = statement.end - base;
				if (statement.malformed) {
					this.fail(
						statement.index,
						statement.line,
						previewOf(statement.bytes),
						new DbError(
							'INVALID_REQUEST',
							'The script ends inside a quote or comment.',
						),
					);
					if (this.options.onError === 'stop') {
						stopped = true;
						break;
					}
					continue;
				}
				if (statement.bytes.length === 0) continue;
				const head = headOf(statement.bytes);
				const replay = !!resume && statement.end <= resume.offset;
				if (replay && !setsSession(head)) {
					this.notify(false);
					continue;
				}
				this.progress.current = previewOf(statement.bytes);
				this.notify(false);
				// Commit first where the server would anyway: otherwise rows would be committed
				// behind the checkpoint's back, and resuming would insert them a second time.
				const commits = batching && COMMITS_IMPLICITLY.test(head);
				if (commits && uncommitted > 0 && !this.fileTransaction && !this.fileManualCommit) {
					await this.execute(session, 'COMMIT');
					uncommitted = 0;
					checkpoint();
				}
				try {
					const limit = this.options.maxStatementBytes;
					if (limit && statement.bytes.length >= limit) {
						throw new DbError(
							'LIMIT_EXCEEDED',
							`This statement is ${statement.bytes.length} bytes, more than the server's max_allowed_packet (${limit}). Raise that setting on the server.`,
						);
					}
					await this.execute(session, statement);
					this.follow(head);
				} catch (error) {
					const info = toDbError(error);
					if (this.cancelled || info.code === 'CANCELLED') {
						interrupted = true;
						break;
					}
					this.fail(statement.index, statement.line, this.progress.current, info);
					const deadlock = batching && info.server?.number === DEADLOCK;
					if (deadlock) lost = true;
					// Without a connection every later statement would fail too.
					if (this.options.onError === 'stop' || session.alive === false || deadlock) {
						this.progress.executed++; // it ran, and failed
						stopped = true;
						break;
					}
				}
				if (replay) continue;
				this.progress.executed++;
				reached = statement.end;
				uncommitted += statement.bytes.length;
				const held = this.fileTransaction || this.fileManualCommit;
				if (!batching) {
					if (!held) checkpoint();
				} else if (!held && (commits || uncommitted >= commitBytes)) {
					await this.execute(session, 'COMMIT');
					uncommitted = 0;
					checkpoint();
				}
				this.notify(false);
			}
		} catch (error) {
			const info = toDbError(error);
			if (info.code !== 'CANCELLED') {
				stopped = true;
				this.fail(this.progress.executed, 0, '', info);
			}
		}
		// What ran before a stop or a cancel is kept, unless the script holds its own transaction.
		if (batching && session.alive !== false) {
			try {
				if (interrupted) {
					// Back to the last checkpoint, so that resuming repeats nothing.
					await this.execute(session, 'ROLLBACK');
				} else if (!this.fileTransaction && !this.fileManualCommit) {
					await this.execute(session, 'COMMIT');
					checkpoint();
				}
				await this.execute(session, 'SET autocommit=1');
			} catch (error) {
				stopped = true;
				this.fail(this.progress.executed, 0, 'COMMIT', toDbError(error));
			}
		}
		this.progress.state = this.cancelled ? 'cancelled' : stopped ? 'failed' : 'done';
		delete this.progress.current;
		this.progress.elapsedMs = Date.now() - this.startedAt;
		this.notify(true);
	}

	/** Notes the script's own transaction statements, inside which there is no safe checkpoint. */
	private follow(head: string): void {
		if (/^(START\s+TRANSACTION|BEGIN\b)/.test(head)) this.fileTransaction = true;
		else if (/^(COMMIT|ROLLBACK(?!\s+TO))\b/.test(head)) this.fileTransaction = false;
		const autocommit = /^SET\b.*?\bAUTOCOMMIT\s*=\s*(0|1|OFF|ON)\b/.exec(head);
		if (autocommit) this.fileManualCommit = autocommit[1] === '0' || autocommit[1] === 'OFF';
	}

	private async execute(
		session: RelationalSession,
		statement: string | ScriptStatement,
	): Promise<void> {
		this.current = session.execute(typeof statement === 'string' ? statement : statement.sql, {
			timeoutMs: this.options.statementTimeoutMs,
			pageRows: 1000,
			// Drivers that can send bytes do, so binary data in the file arrives unchanged.
			...(typeof statement === 'string' ? {} : { bytes: statement.bytes }),
		});
		let ended: () => void = () => undefined;
		this.currentEnded = new Promise<void>((resolve) => (ended = resolve));
		try {
			for await (const event of this.current) {
				if (event.kind === 'rows') this.progress.rowsReturned += event.rows.length;
				else if (event.kind === 'end' && event.affectedRows)
					this.progress.affectedRows += event.affectedRows;
			}
		} finally {
			this.current = null;
			ended();
		}
	}

	private fail(statement: number, line: number, sql: string, error: DbError): void {
		this.progress.failed++;
		if (this.progress.errors.length < MAX_ERRORS) {
			this.progress.errors.push({
				statement,
				line,
				error: error.toInfo(),
				preview: sql,
			});
		}
	}

	private notify(force: boolean): void {
		const now = Date.now();
		if (!force && now - this.lastNotify < 100) return;
		this.lastNotify = now;
		const snapshot = this.snapshot();
		for (const listener of this.listeners) listener(snapshot);
	}
}
