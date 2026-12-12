/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { DbError, STUDIO_BUDGETS, throwIfAborted } from '@httpreq/db-core';
import type { ChunkReader } from '@httpreq/file-engine';
import {
	FLAG_ERROR,
	FLAG_UNTERMINATED,
	SqlScanner,
	StatementKind,
	kindOf,
	type SqlDialect,
} from '@httpreq/sql-parser';

/** A statement of a script, with its text ready to send to a server. */
export interface ScriptStatement {
	/** 0-based position among the statements sent (client commands are not counted). */
	index: number;
	/** The statement as the server should see it: comments kept, delimiter removed. */
	readonly sql: string;
	/**
	 * The same statement exactly as it is in the file. A dump may hold raw binary data in its
	 * strings, which decoding as text would destroy, so this is what should be sent.
	 */
	bytes: Uint8Array;
	/** Where it starts and ends in the source, in bytes. */
	start: number;
	end: number;
	kind: number;
	/** The source ended inside a quote or comment: this statement is not well-formed. */
	malformed: boolean;
	/** 1-based line of the statement's first non-blank character, counted from where reading began. */
	line: number;
}

/** Removes surrounding whitespace and the statement terminator, which belongs to the client, not the server. */
const stripDelimiter = (text: string, delimiter: string, terminated: boolean): string => {
	let sql = text.trim();
	if (terminated && sql.endsWith(delimiter)) sql = sql.slice(0, sql.length - delimiter.length);
	return sql.trimEnd();
};

/**
 * Splits text into statements: `start` and `end` are character offsets into `text` (as an editor
 * counts them), and `sql` is what to send. Client commands such as MySQL's `DELIMITER` are left
 * out. Meant for text held in memory (a query editor); a file goes through `streamStatements`.
 */
export const splitStatements = (
	text: string,
	dialect: SqlDialect,
): { start: number; end: number; sql: string; kind: number; malformed: boolean }[] => {
	const bytes = Buffer.from(text, 'utf8');
	const found: { start: number; end: number; flags: number; delimiter: string }[] = [];
	const scanner = new SqlScanner(dialect, (statement) => found.push(statement));
	scanner.feed(bytes, 0);
	scanner.finish(bytes.length);

	// Convert byte offsets to character offsets in one pass.
	const wanted = new Set<number>();
	for (const statement of found) {
		wanted.add(statement.start);
		wanted.add(statement.end);
	}
	const chars = new Map<number, number>();
	let byte = 0;
	let char = 0;
	if (wanted.has(0)) chars.set(0, 0);
	for (const codePoint of text) {
		byte += Buffer.byteLength(codePoint, 'utf8');
		char += codePoint.length;
		if (wanted.has(byte)) chars.set(byte, char);
	}
	return found
		.filter((statement) => kindOf(statement.flags) !== StatementKind.Delimiter)
		.map((statement) => {
			const start = chars.get(statement.start) ?? 0;
			const end = chars.get(statement.end) ?? text.length;
			const raw = text.slice(start, end);
			const terminated = (statement.flags & FLAG_UNTERMINATED) === 0;
			return {
				start,
				end,
				sql: stripDelimiter(raw, statement.delimiter, terminated),
				kind: kindOf(statement.flags),
				malformed: (statement.flags & FLAG_ERROR) !== 0,
			};
		});
};

/**
 * The statement the cursor is in: the one containing `offset`, or, between statements (or after
 * the last one), the nearest one before it.
 */
export const statementAt = (
	text: string,
	offset: number,
	dialect: SqlDialect,
): { start: number; end: number; sql: string; kind: number } | null => {
	const statements = splitStatements(text, dialect);
	if (statements.length === 0) return null;
	let best = statements[0]!;
	for (const statement of statements) {
		// Leading blank lines and comments belong to a statement's range; the cursor on them still
		// means "this statement", so the first statement that ends at or after the cursor wins.
		if (offset <= statement.end) return statement;
		best = statement;
	}
	return best;
};

const isBlank = (b: number | undefined) => b === 32 || (b !== undefined && b >= 9 && b <= 13);

/** `stripDelimiter` for raw bytes; returns a view, not a copy. */
const stripDelimiterBytes = (slice: Buffer, delimiter: string, terminated: boolean): Buffer => {
	let from = 0;
	let to = slice.length;
	while (from < to && isBlank(slice[from])) from++;
	while (to > from && isBlank(slice[to - 1])) to--;
	const mark = Buffer.from(delimiter, 'latin1');
	// A stray terminator before the statement (`SELECT 1;;`) is not part of it either.
	while (to - from > mark.length && slice.subarray(from, from + mark.length).equals(mark)) {
		from += mark.length;
		while (from < to && isBlank(slice[from])) from++;
	}
	if (terminated && to - from >= mark.length && slice.subarray(to - mark.length, to).equals(mark))
		to -= mark.length;
	while (to > from && isBlank(slice[to - 1])) to--;
	return slice.subarray(from, to);
};

const countLineBreaks = (bytes: Buffer): number => {
	let count = 0;
	for (let at = bytes.indexOf(10); at !== -1; at = bytes.indexOf(10, at + 1)) count++;
	return count;
};

/** Bytes waiting to be cut into statements, in a buffer that grows by doubling and is reused. */
class Window {
	private buffer = Buffer.allocUnsafe(64 * 1024);
	private from = 0;
	private to = 0;

	get length(): number {
		return this.to - this.from;
	}

	append(bytes: Uint8Array): void {
		if (this.to + bytes.length > this.buffer.length) {
			const needed = this.length + bytes.length;
			const target =
				needed > this.buffer.length
					? Buffer.allocUnsafe(Math.max(needed, this.buffer.length * 2))
					: this.buffer;
			this.buffer.copy(target, 0, this.from, this.to);
			this.to -= this.from;
			this.from = 0;
			this.buffer = target;
		}
		this.buffer.set(bytes, this.to);
		this.to += bytes.length;
	}

	/** A view, valid until the next `append`. */
	slice(start: number, end: number): Buffer {
		return this.buffer.subarray(this.from + start, this.from + end);
	}

	drop(count: number): void {
		this.from += count;
	}
}

export interface StreamOptions {
	signal?: AbortSignal;
	/** First byte to read; must be where a statement starts. */
	start?: number;
	/** One past the last byte to read. */
	end?: number;
}

/**
 * Reads a script from disk and yields its statements one at a time, as soon as each is complete.
 * Nothing is indexed and nothing is kept: memory is one chunk plus the statement being gathered,
 * which is capped, so a 3 GB script runs in constant space and starts executing at once.
 *
 * A statement's `bytes` are a view of a reused buffer: they are valid until the next statement is
 * asked for.
 */
export async function* streamStatements(
	reader: ChunkReader,
	dialect: SqlDialect,
	options: StreamOptions = {},
): AsyncGenerator<ScriptStatement & { bytesRead: number }, void, void> {
	const start = options.start ?? 0;
	const pending: { start: number; end: number; flags: number; delimiter: string }[] = [];
	const scanner = new SqlScanner(dialect, (statement) => pending.push(statement), {
		keepIndex: false,
	});
	if (start > 0) scanner.startAt(start);
	// Bytes from `windowStart` on, enough to cut every statement still being gathered.
	const window = new Window();
	let windowStart = start;
	let index = 0;
	let linesBefore = 0; // line breaks in everything already handed out

	const emit = function* (bytesRead: number): Generator<ScriptStatement & { bytesRead: number }> {
		for (const statement of pending.splice(0)) {
			const slice = window.slice(statement.start - windowStart, statement.end - windowStart);
			let blank = 0;
			while (blank < slice.length && isBlank(slice[blank])) blank++;
			const line = linesBefore + countLineBreaks(slice.subarray(0, blank)) + 1;
			linesBefore += countLineBreaks(slice);
			if (kindOf(statement.flags) !== StatementKind.Delimiter) {
				const terminated = (statement.flags & FLAG_UNTERMINATED) === 0;
				const bytes = stripDelimiterBytes(slice, statement.delimiter, terminated);
				let decoded: string | undefined;
				yield {
					index: index++,
					bytes,
					// Decoded only if asked for: most statements are sent as bytes.
					get sql() {
						return (decoded ??= bytes.toString('utf8'));
					},
					start: statement.start,
					end: statement.end,
					kind: kindOf(statement.flags),
					malformed: (statement.flags & FLAG_ERROR) !== 0,
					line,
					bytesRead,
				};
			}
			// Everything up to the end of this statement is no longer needed.
			window.drop(statement.end - windowStart);
			windowStart = statement.end;
		}
	};

	for await (const chunk of reader.chunks({ start, end: options.end, signal: options.signal })) {
		const bytes = Buffer.from(chunk.data.buffer, chunk.data.byteOffset, chunk.data.length);
		window.append(bytes);
		// A byte-order mark is not SQL: the server rejects a statement that starts with one.
		if (chunk.offset === 0 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
			window.drop(3);
			windowStart = 3;
			scanner.startAt(3);
			scanner.feed(bytes.subarray(3), 3);
		} else {
			if (
				chunk.offset === 0 &&
				((bytes[0] === 0xff && bytes[1] === 0xfe) ||
					(bytes[0] === 0xfe && bytes[1] === 0xff))
			) {
				throw new DbError(
					'UNSUPPORTED',
					'This file is UTF-16, which PowerShell’s “>” produces. Save it as UTF-8, or export it again with --result-file.',
				);
			}
			scanner.feed(bytes, chunk.offset);
		}
		yield* emit(chunk.offset + chunk.data.length);
		if (window.length > STUDIO_BUDGETS.maxSingleItemBytes) {
			throw new DbError(
				'LIMIT_EXCEEDED',
				'A single statement in this script is larger than 64 MiB.',
			);
		}
		throwIfAborted(options.signal);
	}
	scanner.finish(windowStart + window.length);
	yield* emit(windowStart + window.length);
}
