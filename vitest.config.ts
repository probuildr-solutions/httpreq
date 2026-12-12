/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		environment: 'jsdom',
		globals: true,
		// The suites run in parallel across 140+ files, and some (file scans, electron-builder
		// validation) are CPU-bound; the 5 s default turns load spikes into false failures.
		testTimeout: 20_000,
		setupFiles: ['./vitest.setup.ts'],
		include: ['{apps,packages}/*/src/**/*.test.{ts,tsx}'],
	},
});
