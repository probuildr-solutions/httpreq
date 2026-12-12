/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { defineConfig } from 'vite';

export default defineConfig({
	build: {
		lib: { entry: 'src/preload.ts', formats: ['cjs'], fileName: () => 'preload.cjs' },
		outDir: 'dist/main',
		emptyOutDir: false,
		// Identifiers are mangled and comments and `debugger` statements dropped, and no source map is
		// written: the packaged main process is not meant to be read back into the original TypeScript.
		minify: 'oxc',
		sourcemap: false,
		rolldownOptions: {
			external: ['electron'],
			output: { comments: { legal: false }, minify: { compress: { dropDebugger: true } } },
		},
	},
});
