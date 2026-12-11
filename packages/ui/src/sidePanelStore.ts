/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */
import { create } from 'zustand';
import { usePreferences } from './preferences';

export type SidePanelTab = 'code' | 'history';

interface SidePanelState {
    tab: SidePanelTab;
    /** The Code tab was asked for, and has not taken the focus yet. */
    focusCode: boolean;
    setTab: (tab: SidePanelTab) => void;
    /** Opens the side panel on its Code tab, wherever it was. */
    showCode: () => void;
    codeFocused: () => void;
}

/** What the side panel shows. Not remembered between launches; its size and visibility are. */
export const useSidePanel = create<SidePanelState>()((set) => ({
    tab: 'code',
    focusCode: false,
    setTab: (tab) => set({ tab }),
    showCode: () => {
        const preferences = usePreferences.getState();
        if (!preferences.sidePanelVisible) preferences.toggleSidePanel();
        set({ tab: 'code', focusCode: true });
    },
    codeFocused: () => set({ focusCode: false }),
}));

/** Opens the side panel if it is closed. */
export const showSidePanel = () => {
    const preferences = usePreferences.getState();
    if (!preferences.sidePanelVisible) preferences.toggleSidePanel();
};

/** The side panel is hidden on a window narrower than this, where it has no room. */
export const sidePanelFits = () =>
    typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 48rem)').matches;
