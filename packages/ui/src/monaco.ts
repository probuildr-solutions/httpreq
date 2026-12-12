/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api';
// The editor features (suggestions, hover, formatting, find, folding) the bare API leaves out.
import './editor/contributions';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import 'monaco-editor/esm/vs/language/json/monaco.contribution';
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
// Tokenizer-only grammars (no language workers) for text bodies and request scripts.
import 'monaco-editor/esm/vs/basic-languages/javascript/javascript.contribution';
import 'monaco-editor/esm/vs/basic-languages/xml/xml.contribution';
import 'monaco-editor/esm/vs/basic-languages/html/html.contribution';
// Languages the code generator can target, plus protobuf for gRPC definitions.
import 'monaco-editor/esm/vs/basic-languages/csharp/csharp.contribution';
import 'monaco-editor/esm/vs/basic-languages/go/go.contribution';
import 'monaco-editor/esm/vs/basic-languages/java/java.contribution';
import 'monaco-editor/esm/vs/basic-languages/php/php.contribution';
import 'monaco-editor/esm/vs/basic-languages/powershell/powershell.contribution';
import 'monaco-editor/esm/vs/basic-languages/protobuf/protobuf.contribution';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution';
import 'monaco-editor/esm/vs/basic-languages/ruby/ruby.contribution';
import 'monaco-editor/esm/vs/basic-languages/shell/shell.contribution';
import 'monaco-editor/esm/vs/basic-languages/swift/swift.contribution';
// SQL dialects, for Database Studio's file editor.
import 'monaco-editor/esm/vs/basic-languages/mysql/mysql.contribution';
import 'monaco-editor/esm/vs/basic-languages/pgsql/pgsql.contribution';
import 'monaco-editor/esm/vs/basic-languages/typescript/typescript.contribution';
import { registerEditorIntelligence } from './editor/intelligence';

(
	globalThis as typeof globalThis & {
		MonacoEnvironment?: { getWorker(moduleId: string, label: string): Worker };
	}
).MonacoEnvironment = {
	getWorker(_moduleId: string, label: string) {
		return label === 'json' ? new JsonWorker() : new EditorWorker();
	},
};

loader.config({ monaco });

// VS Code's "Light 2026" and "Dark 2026" themes, under the names the editors already ask for.
const LIGHT_TOKENS: Record<string, string[]> = {
	'202020': ['delimiter'],
	'6e7781': ['comment'],
	cf222e: ['keyword', 'operator.sql'],
	'0550ae': ['number', 'constant', 'keyword.json', 'attribute.name'],
	'0a3069': ['string', 'string.sql', 'string.value.json', 'attribute.value', 'regexp'],
	'116329': ['tag', 'metatag', 'string.key.json'],
	'953800': ['type', 'variable'],
	'8250df': ['predefined.sql', 'annotation'],
};
const DARK_TOKENS: Record<string, string[]> = {
	bbbebf: ['delimiter'],
	'8b949e': ['comment'],
	ff7b72: ['keyword', 'operator.sql'],
	'79c0ff': ['number', 'constant', 'keyword.json', 'attribute.name'],
	a5d6ff: ['string', 'string.sql', 'string.value.json', 'attribute.value', 'regexp'],
	'7ee787': ['tag', 'metatag', 'string.key.json'],
	ffa657: ['type', 'variable'],
	d2a8ff: ['predefined.sql', 'annotation'],
};

const toRules = (tokens: Record<string, string[]>) =>
	Object.entries(tokens).flatMap(([foreground, names]) =>
		names.map((token) => ({ token, foreground })),
	);

monaco.editor.defineTheme('light', {
	base: 'vs',
	inherit: true,
	rules: toRules(LIGHT_TOKENS),
	colors: {
		'editor.background': '#ffffff',
		'editor.foreground': '#202020',
		'editorCursor.foreground': '#202020',
		'editorLineNumber.foreground': '#606060',
		'editorLineNumber.activeForeground': '#202020',
		'editor.selectionBackground': '#0069cc40',
		'editor.inactiveSelectionBackground': '#0069cc1a',
		'editor.selectionHighlightBackground': '#0069cc15',
		'editor.lineHighlightBackground': '#eaeaea40',
		'editor.lineHighlightBorder': '#00000000',
		'editorBracketMatch.background': '#0069cc40',
		'editorBracketMatch.border': '#f0f1f2',
		'editorWidget.background': '#fafafd',
		'editorWidget.border': '#e4e5e6',
		'editorSuggestWidget.background': '#fafafd',
		'editorSuggestWidget.border': '#e4e5e6',
		'editorSuggestWidget.selectedBackground': '#00000025',
		'editorSuggestWidget.selectedForeground': '#202020',
		'editorSuggestWidget.highlightForeground': '#0069cc',
		'editorHoverWidget.background': '#fafafd',
		'editorHoverWidget.border': '#e4e5e6',
		'editorLink.activeForeground': '#0069cc',
		focusBorder: '#0069cc',
	},
});

monaco.editor.defineTheme('vs-dark', {
	base: 'vs-dark',
	inherit: true,
	rules: toRules(DARK_TOKENS),
	colors: {
		'editor.background': '#121314',
		'editor.foreground': '#bbbebf',
		'editorCursor.foreground': '#bbbebf',
		'editorLineNumber.foreground': '#858889',
		'editorLineNumber.activeForeground': '#bbbebf',
		'editor.selectionBackground': '#276782dd',
		'editor.inactiveSelectionBackground': '#27678260',
		'editor.selectionHighlightBackground': '#27678260',
		'editor.lineHighlightBackground': '#242526',
		'editor.lineHighlightBorder': '#00000000',
		'editorBracketMatch.background': '#3994bc55',
		'editorBracketMatch.border': '#2a2b2c',
		'editorWidget.background': '#202122',
		'editorWidget.border': '#2a2b2c',
		'editorSuggestWidget.background': '#202122',
		'editorSuggestWidget.border': '#2a2b2c',
		'editorSuggestWidget.selectedBackground': '#ffffff26',
		'editorSuggestWidget.selectedForeground': '#bfbfbf',
		'editorSuggestWidget.highlightForeground': '#48a0c7',
		'editorHoverWidget.background': '#202122',
		'editorHoverWidget.border': '#2a2b2c',
		'editorLink.activeForeground': '#3a94bc',
		focusBorder: '#3994bcb3',
	},
});

// Completion, hover, validation and highlighting for variables, JSON, XML and scripts.
registerEditorIntelligence(monaco);

/**
 * Creates one editor off screen and disposes it. The first `editor.create` builds Monaco's
 * services, themes and font measurements, which is the slowest part of showing any editor.
 */
export const warmUp = () => {
	if (typeof document === 'undefined') return;
	const host = document.createElement('div');
	host.style.cssText =
		'position:fixed;left:-10000px;top:0;width:200px;height:100px;visibility:hidden';
	document.body.append(host);
	try {
		const instance = monaco.editor.create(host, { value: '{}', language: 'json' });
		instance.dispose();
	} finally {
		host.remove();
	}
};
