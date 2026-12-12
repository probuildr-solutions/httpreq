/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { IconServer } from '../icons';
import { Stack, Text, ThemeIcon } from '../kit';

/** What SSH Studio shows when no terminal is open. */
export function EmptySshWorkspace() {
	return (
		<div className="flex min-h-0 min-w-0 flex-1 items-center justify-center">
			<Stack align="center" gap="xs">
				<ThemeIcon variant="light" size={44} round>
					<IconServer size={22} />
				</ThemeIcon>
				<Text className="font-semibold">No terminal open</Text>
				<Text size="sm" className="text-dimmed">
					Connect to a server from the SSH list to open a terminal here.
				</Text>
			</Stack>
		</div>
	);
}
