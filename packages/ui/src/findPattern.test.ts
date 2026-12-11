/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_FIND_OPTIONS, findPattern, type FindOptions } from './findPattern';

const matches = (text: string, query: string, options: Partial<FindOptions> = {}) => {
    const pattern = findPattern(query, { ...DEFAULT_FIND_OPTIONS, ...options });
    return pattern ? Array.from(text.matchAll(pattern), (match) => match[0]) : null;
};

describe('findPattern', () => {
    it('searches literally and ignores case by default', () => {
        expect(matches('a.b A.B axb', 'a.b')).toEqual(['a.b', 'A.B']);
    });

    it('can match case', () => {
        expect(matches('Rate rate', 'rate', { matchCase: true })).toEqual(['rate']);
    });

    it('can match whole words only', () => {
        expect(matches('rate rating rate_2 "rate"', 'rate', { wholeWord: true })).toEqual([
            'rate',
            'rate',
        ]);
    });

    it('reads the query as a regular expression when asked', () => {
        expect(matches('id 12, count 345', '\\d+', { regex: true })).toEqual(['12', '345']);
    });

    it('has no pattern for an empty or broken query', () => {
        expect(matches('abc', '')).toBeNull();
        expect(matches('abc', '(', { regex: true })).toBeNull();
        expect(matches('abc', 'a)|(b', { regex: true, wholeWord: true })).toBeNull();
    });
});
