/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

/*
 * HttpReq's own icon set: thin line glyphs on a 16×16 grid, drawn in `currentColor`. An icon is
 * decoration unless it is given a label, so it is hidden from assistive technology by default.
 */
import { forwardRef, type SVGProps } from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
    size?: number | string;
}

/** One drawing as path data. A part that starts with `*` is filled instead of stroked. */
const icon = (name: string, ...paths: string[]) => {
    const Component = forwardRef<SVGSVGElement, IconProps>(function Icon(
        { size = 24, ...props },
        ref,
    ) {
        return (
            <svg
                ref={ref}
                width={size}
                height={size}
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.15}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden={props['aria-label'] ? undefined : true}
                focusable="false"
                data-icon={name}
                {...props}
            >
                {paths.map((path) =>
                    path.startsWith('*') ? (
                        <path key={path} d={path.slice(1)} fill="currentColor" stroke="none" />
                    ) : (
                        <path key={path} d={path} />
                    ),
                )}
            </svg>
        );
    });
    Component.displayName = `Icon(${name})`;
    return Component;
};

export type Icon = ReturnType<typeof icon>;

/* Shared shapes. */
const circle = (x: number, y: number, r: number) =>
    `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const dot = (x: number, y: number, r = 1.1) => `*${circle(x, y, r)}`;
const RING = circle(8, 8, 6);
const PAGE = 'M3.5 2.5a1 1 0 0 1 1-1H9L12.5 5v8.5a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1Z';
const PAGE_FOLD = 'M9 1.5V5h3.5';
const FOLDER = 'M1.5 4a1 1 0 0 1 1-1h3l1.5 2h6.5a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1Z';
const WINDOW = 'M2 3.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1Z';
const SHIELD = 'M8 1.5 13.5 3.5V8c0 3.2-2.3 5.4-5.5 6.5C4.8 13.4 2.5 11.2 2.5 8V3.5Z';
const LOCK_BODY = 'M3.5 7.5h9v6h-9Z';
const EYE = 'M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8Z';

/* Arrows and chevrons. */
export const IconArrowUp = icon('arrow-up', 'M8 13.5v-11M3.5 7 8 2.5 12.5 7');
export const IconArrowDown = icon('arrow-down', 'M8 2.5v11M3.5 9 8 13.5 12.5 9');
export const IconArrowRight = icon('arrow-right', 'M2.5 8h11M9 3.5 13.5 8 9 12.5');
export const IconArrowUpRight = icon('arrow-up-right', 'M4 12 12 4M6 4h6v6');
export const IconArrowUpCircle = icon('arrow-up-circle', RING, 'M8 11V5M5.5 7.5 8 5l2.5 2.5');
export const IconArrowBackUp = icon('undo', 'M5.5 3 2.5 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H7');
export const IconArrowForwardUp = icon('redo', 'M10.5 3l3 3-3 3M13.5 6H6a3.5 3.5 0 0 0 0 7h3');
export const IconArrowsMove = icon(
    'move',
    'M8 1.5v13M1.5 8h13M6 3.5l2-2 2 2M6 12.5l2 2 2-2M3.5 6l-2 2 2 2M12.5 6l2 2-2 2',
);
export const IconChevronUp = icon('chevron-up', 'M4 10l4-4 4 4');
export const IconChevronDown = icon('chevron-down', 'M4 6l4 4 4-4');
export const IconChevronLeft = icon('chevron-left', 'M10 4 6 8l4 4');
export const IconChevronRight = icon('chevron-right', 'M6 4l4 4-4 4');

/* Basic actions and states. */
export const IconPlus = icon('plus', 'M8 3v10M3 8h10');
export const IconMinus = icon('minus', 'M3 8h10');
export const IconX = icon('close', 'M3.5 3.5l9 9M12.5 3.5l-9 9');
export const IconCheck = icon('check', 'M2.5 8.5 6 12l7.5-8');
export const IconDots = icon('more', dot(3.5, 8), dot(8, 8), dot(12.5, 8));
export const IconMenu2 = icon('menu', 'M2.5 4h11M2.5 8h11M2.5 12h11');
export const IconSearch = icon('search', circle(7, 7, 4.5), 'M10.3 10.3 14 14');
export const IconFilter = icon('filter', 'M2 3h12L9.5 8.5v4l-3 1.5V8.5Z');
export const IconRefresh = icon('refresh', 'M13.5 8a5.5 5.5 0 1 1-1.7-4M12 1.5V4.2H9.3');
export const IconLoader2 = icon('loader', 'M8 2a6 6 0 1 0 6 6');
export const IconZoomReset = icon(
    'zoom-reset',
    circle(7, 7, 4.5),
    'M10.3 10.3 14 14M5.5 5.5h3v3h-3Z',
);
export const IconDownload = icon('download', 'M8 2v8M4.5 7 8 10.5 11.5 7M2.5 13.5h11');
export const IconUpload = icon('upload', 'M8 10.5v-8M4.5 6 8 2.5 11.5 6M2.5 13.5h11');
export const IconWorldDownload = icon(
    'web-download',
    'M13.9 7A6 6 0 1 0 7 13.9M2 8h12M8 2C5 5 5 11 8 14M8 2c1.5 1.500 2.300 3.200 2.300 5',
    'M11.5 9v5M9.5 12l2 2 2-2',
);
export const IconExternalLink = icon('external', 'M7 3H3v10h10V9M9.5 2.5h4v4M13.500 2.500 8 8');
export const IconLink = icon(
    'link',
    'M6.500 9.500l3-3M7 4.500l1.5-1.5a2.8 2.8 0 0 1 4 4L11 8.500M9 11.500 7.500 13a2.8 2.8 0 0 1-4-4L5 7.500',
);
export const IconSend = icon('send', 'M2 2.5 14.5 8 2 13.5 4 8ZM4 8h5');
export const IconPin = icon('pin', 'M5.500 2h5l-.5 5 2 2.500H4L6 7ZM8 9.500V14.500');
export const IconCopy = icon('copy', 'M5.500 5.500h8v8h-8Z', 'M10.500 5.500v-3h-8v8h3');
export const IconCopyPlus = icon(
    'duplicate',
    'M5.500 5.500h8v8h-8Z',
    'M10.500 5.500v-3h-8v8h3M9.500 7.500v4M7.500 9.500h4',
);
export const IconTrash = icon(
    'trash',
    'M2.500 4.500h11M6 4.500V2.500h4v2M4 4.500l.7 9h6.600l.7-9M6.500 7v4M9.500 7v4',
);
export const IconPencil = icon(
    'edit',
    'M2.500 13.500l.7-3.2 7.8-7.8 2.500 2.500-7.8 7.8ZM9.500 4 12 6.500',
);
export const IconPencilPlus = icon(
    'edit-add',
    'M2.500 13.500l.7-3.2 6.3-6.3 2.500 2.500-6.3 6.300ZM8 5.500 10.500 8',
    'M12.500 1.500v4M10.500 3.500h4',
);
export const IconDeviceFloppy = icon(
    'save',
    'M2.500 2.500h8.500l2.500 2.500v8.500h-11Z',
    'M5 2.500v3.500h5V2.500M4.500 13.500v-4.500h7v4.500',
);

/* Media controls. */
export const IconPlayerPlay = icon('play', 'M4.500 3 13 8l-8.500 5Z');
export const IconPlayerStop = icon('stop', 'M4 4h8v8H4Z');
export const IconPlayerTrackNext = icon(
    'next',
    'M2.500 3.500 7.500 8l-5 4.500ZM8.500 3.500 13.500 8l-5 4.500Z',
);

/* Status. */
export const IconAlertTriangle = icon(
    'warning',
    'M8 2 14.500 13.500h-13ZM8 6.500v3',
    dot(8, 11.6, 0.7),
);
export const IconAlertCircleFilled = icon(
    'error',
    '*M8 1.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13ZM7.200 4.500h1.600v4.500H7.200Zm.8 5.600a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z',
);
export const IconCircleCheck = icon('success', RING, 'M5.500 8.200 7.300 10l3.4-3.800');
export const IconCircleX = icon('failure', RING, 'M6 6l4 4M10 6l-4 4');
export const IconCircleMinus = icon('skipped', RING, 'M5.500 8h5');
export const IconClock = icon('clock', RING, 'M8 4.500V8l2.500 1.500');
export const IconHistory = icon(
    'history',
    'M2.500 8a5.500 5.500 0 1 0 1.7-4M4 1.500v2.700h2.700',
    'M8 5v3.200l2 1.300',
);
export const IconBolt = icon('bolt', 'M9 1.500 3.500 9H8l-1 5.500L12.500 7H8Z');

/* Visibility and security. */
export const IconEye = icon('show', EYE, circle(8, 8, 2));
export const IconEyeOff = icon('hide', EYE, circle(8, 8, 2), 'M2.500 13.500l11-11');
export const IconLock = icon('lock', LOCK_BODY, 'M5.500 7.500V5a2.500 2.500 0 0 1 5 0v2.500');
export const IconLockOpen = icon(
    'unlock',
    LOCK_BODY,
    'M5.500 7.500V4.500a2.500 2.500 0 0 1 4.900-.7',
);
export const IconKey = icon(
    'key',
    circle(5, 11, 3),
    'M7.200 8.800 13.500 2.500M11 5l2 2M9.500 6.500 11 8',
);
export const IconShieldCheck = icon('trusted', SHIELD, 'M5.500 8l1.800 1.800L10.500 6');
export const IconShieldLock = icon(
    'secured',
    SHIELD,
    'M6 7.500h4v3H6ZM6.800 7.500V6.500a1.200 1.200 0 0 1 2.400 0v1',
);
export const IconShieldQuestion = icon(
    'unverified',
    SHIELD,
    'M6.500 6.200a1.500 1.500 0 1 1 2.200 1.400c-.5.300-.7.6-.7 1.200',
    dot(8, 10.8, 0.7),
);

/* Files and folders. */
export const IconFile = icon('file', PAGE, PAGE_FOLD);
export const IconFileText = icon('file-text', PAGE, PAGE_FOLD, 'M6 8h4M6 11h4');
export const IconFileCode = icon(
    'file-code',
    PAGE,
    PAGE_FOLD,
    'M6.500 8 5 9.500 6.500 11M9.500 8 11 9.500 9.500 11',
);
export const IconFilePlus = icon('file-add', PAGE, PAGE_FOLD, 'M8 7.500v4M6 9.500h4');
export const IconFileImport = icon('import', PAGE, PAGE_FOLD, 'M6 9.500h4.500M8.500 7.500l2 2-2 2');
export const IconFileDownload = icon(
    'file-download',
    PAGE,
    PAGE_FOLD,
    'M8 7v4.500M6 9.500l2 2 2-2',
);
export const IconFolder = icon('folder', FOLDER);
export const IconFolderOpen = icon(
    'folder-open',
    'M1.500 12.500V4a1 1 0 0 1 1-1h3l1.500 2h5a1 1 0 0 1 1 1v1',
    'M1.500 12.500 3.500 7h11l-2 6h-10Z',
);
export const IconFolderPlus = icon('folder-add', FOLDER, 'M8 7v4M6 9h4');
export const IconFolders = icon(
    'collections',
    'M4.500 3.500a1 1 0 0 1 1-1H8l1.200 1.500h4.300a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1Z',
    'M1.500 5.500v7a1 1 0 0 0 1 1h9',
);
export const IconBox = icon(
    'box',
    'M8 1.500 14 4.800v6.400L8 14.500 2 11.200V4.800ZM2 4.800 8 8l6-3.200M8 8v6.500',
);
export const IconPackage = icon(
    'package',
    'M8 1.500 14 4.800v6.400L8 14.500 2 11.200V4.800ZM2 4.800 8 8l6-3.200M8 8v6.500M5 3.200l6 3.200v2.600',
);
export const IconStack2 = icon(
    'stack',
    'M8 2l6.500 3L8 8 1.500 5ZM2.500 8 8 10.600 13.500 8M2.500 11 8 13.600 13.500 11',
);

/* Code and data. */
export const IconCode = icon('code', 'M5.500 4 1.500 8l4 4M10.500 4l4 4-4 4');
export const IconBraces = icon(
    'braces',
    'M6 2.500c-3 0-.5 5.500-3.500 5.500 3 0 .5 5.500 3.500 5.500M10 2.500c3 0 .5 5.500 3.500 5.500-3 0-.5 5.500-3.500 5.500',
);
export const IconVariable = icon(
    'variable',
    'M4.500 2.500C1.800 5 1.800 11 4.500 13.500M11.500 2.500c2.700 2.500 2.700 8.500 0 11M5.800 5.500l4.400 5M10.200 5.500l-4.400 5',
);
export const IconFunction = icon(
    'function',
    'M11 2.500c-3-.8-3 2-3.500 5.500S7 14.200 4 13.500M5 7h5.500',
);
export const IconWand = icon(
    'format',
    'M2.500 13.500 10 6M11.500 1.500v3M10 3h3M13.500 7.500v2M12.500 8.500h2M5.500 2.500v2M4.500 3.500h2',
);
export const IconTransactionBitcoin = icon(
    'transaction',
    'M2 5.500h11M10.500 3 13 5.500 10.500 8M14 10.500H3M5.500 8 3 10.500 5.500 13',
);
export const IconWaveSine = icon('stream', 'M1.500 8c1.5-6 5-6 6.500 0s5 6 6.500 0');
export const IconDatabase = icon(
    'database',
    'M2.500 3.800c0-3 11-3 11 0s-11 3-11 0Z',
    'M2.500 3.800v8.4c0 3 11 3 11 0V3.800M2.500 8c0 3 11 3 11 0',
);
export const IconTable = icon('table', WINDOW, 'M2 6h12M2 9.500h12M6.500 6v7.500');
export const IconTableOptions = icon(
    'table-options',
    'M14 8V3.500a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h5M2 6h12M6.500 6v7.500',
    circle(12, 12, 1.5),
    'M12 9.500v1M12 13.500v1M9.500 12h1M13.500 12h1',
);
export const IconColumns = icon('columns', WINDOW, 'M6 2.500v11M10 2.500v11');
export const IconSchema = icon('schema', 'M2 2h5v4H2ZM9 10h5v4H9ZM4.500 6v6H9M7 4h4.500v6');
export const IconSitemap = icon(
    'tree',
    'M6 2h4v3.500H6ZM1.500 10.500h4V14h-4ZM10.500 10.500h4V14h-4ZM8 5.500V8M3.500 10.500V8h9v2.500',
);
export const IconListTree = icon(
    'list-tree',
    'M2.500 3.500h11M6.500 8h7M6.500 12.500h7M3.500 6v6.500h1M3.500 8h1',
);
export const IconListDetails = icon(
    'list-details',
    'M2 2.500h4v4H2ZM2 9.500h4v4H2ZM8.500 3.500H14M8.500 5.800H12M8.500 10.500H14M8.500 12.800H12',
);
export const IconListNumbers = icon(
    'list-numbers',
    'M7 4h7M7 8h7M7 12h7M2.500 3l1-.7v3.200M2.200 10.300c.3-1 2-.8 1.8.2L2.200 13H4',
);
export const IconListCheck = icon(
    'tasks',
    'M2 4l1.200 1.200L5.500 3M2 10.500l1.200 1.200L5.500 9.500M8 4.500h6M8 11h6',
);
export const IconFold = icon(
    'fold',
    'M5.500 2 8 4.500 10.500 2M5.500 14 8 11.500l2.500 2.5M2.500 8h11',
);
export const IconFocusCentered = icon(
    'focus',
    'M2 5V2h3M11 2h3v3M14 11v3h-3M5 14H2v-3',
    dot(8, 8, 1.5),
);

/* Network and machines. */
export const IconServer = icon(
    'server',
    'M2 2.500h12V7H2ZM2 9h12v4.500H2Z',
    dot(4.5, 4.8, 0.8),
    dot(4.5, 11.3, 0.8),
);
export const IconTerminal2 = icon('terminal', WINDOW, 'M4.500 6l2 2-2 2M8 10.500h3.500');
export const IconRouter = icon(
    'tunnel',
    'M2 10h12v4H2ZM11 10V6M8.500 4a3.500 3.500 0 0 1 5 0M7 2.200a5.800 5.800 0 0 1 8 0',
    dot(4.5, 12, 0.8),
);
export const IconRoute = icon(
    'route',
    circle(4, 12, 2),
    circle(12, 4, 2),
    'M6 12h5a2 2 0 0 0 0-4H5a2 2 0 0 1 0-4h5',
);
export const IconPlug = icon(
    'plug',
    'M4.500 5h7v2.500a3.500 3.500 0 0 1-7 0ZM6 5V2M10 5V2M8 11v3.500',
);
export const IconPlugConnected = icon(
    'connected',
    'M4 7l5 5-1.5 1.5a3.5 3.5 0 0 1-5-5ZM7 4l5 5 1.5-1.5a3.5 3.5 0 0 0-5-5ZM2.500 13.500l-1 1M13.500 2.500l1-1',
);
export const IconPlugConnectedX = icon(
    'disconnected',
    'M3.500 8l4.500 4.500-1 1a3.200 3.200 0 0 1-4.500-4.500ZM8 3.500 12.500 8l1-1A3.200 3.200 0 0 0 9 2.500Z',
    'M10.500 11l3 3M13.500 11l-3 3',
);

/* Window, layout and application. */
export const IconSettings = icon(
    'settings',
    circle(8, 8, 2),
    'M6.700 1.500h2.600l.4 1.800 1.300.7 1.700-.6 1.3 2.3-1.3 1.2v1.5l1.3 1.2-1.3 2.3-1.7-.6-1.3.7-.4 1.800H6.700l-.4-1.8-1.3-.7-1.7.6L2 9.600l1.3-1.2V6.900L2 5.700l1.3-2.3 1.7.6 1.3-.7Z',
);
export const IconTool = icon(
    'tool',
    'M10 2a3.500 3.500 0 0 0-3 5L2.500 11.500a1.400 1.400 0 0 0 2 2L9 9a3.500 3.500 0 0 0 5-3l-2.5 2L9 7l-.5-2.500Z',
);
export const IconSun = icon(
    'light',
    circle(8, 8, 3),
    'M8 1.500v1.500M8 13v1.500M1.500 8H3M13 8h1.500M3.400 3.400l1 1M11.600 11.600l1 1M12.600 3.400l-1 1M4.400 11.600l-1 1',
);
export const IconMoon = icon('dark', 'M13.500 9.800A6 6 0 0 1 6.200 2.500a6 6 0 1 0 7.300 7.300Z');
export const IconCalendarEvent = icon(
    'calendar',
    'M2.500 3.500h11v10h-11ZM2.500 7h11M5.500 2v3M10.500 2v3',
    dot(10.5, 10.5, 1),
);
export const IconLayoutColumns = icon('layout-columns', WINDOW, 'M8 2.500v11');
export const IconLayoutRows = icon('layout-rows', WINDOW, 'M2 8h12');
export const IconLayoutDistributeHorizontal = icon('distribute', 'M2 2v12M14 2v12M6 4.500h4v7H6Z');
export const IconLayoutSidebarLeftCollapse = icon(
    'sidebar-left-on',
    WINDOW,
    '*M3 3h3v10H3Z',
    'M6 2.500v11',
);
export const IconLayoutSidebarLeftExpand = icon('sidebar-left-off', WINDOW, 'M6 2.500v11');
export const IconLayoutSidebarRight = icon('sidebar-right-off', WINDOW, 'M10 2.500v11');
export const IconLayoutSidebarRightFilled = icon(
    'sidebar-right-on',
    WINDOW,
    '*M10 3h3v10h-3Z',
    'M10 2.500v11',
);
export const IconMaximize = icon(
    'maximize',
    'M2.500 6V2.500H6M10 2.500h3.500V6M13.500 10v3.500H10M6 13.500H2.500V10',
);
export const IconMinimize = icon(
    'restore',
    'M6 2.500V6H2.500M13.500 6H10V2.500M10 13.500V10h3.500M2.500 10H6v3.500',
);
