/*
 * Copyright (c) 2026 Yamatri Reddy
 * SPDX-License-Identifier: GPL-3.0-only
 */

import { IconBraces, IconClock, IconDatabase, IconDownload, IconWaveSine } from './icons';
import {
    lazy,
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type KeyboardEvent,
} from 'react';
import { describeResponse, responseBytes, suggestedFileName } from '@httpreq/api-client';
import type { HttpResponse, ScriptReport } from '@httpreq/shared';
import { formatBytes } from './attachments';
import { BinaryView } from './BinaryView';
import { EditorLoading } from './editor/EditorLoading';
import { downloadBytes } from './exchange';
import { DEFAULT_FIND_OPTIONS } from './findPattern';
import { prettyBody, WORKER_FORMAT_THRESHOLD } from './prettyBody';
import { prettyText, type PrettyKind, type PrettyResult } from './prettyText';
import {
    ActionIcon,
    Button,
    Loader,
    SegmentedControl,
    Stack,
    Table,
    Tabs,
    Text,
    ThemeIcon,
    Tooltip,
    cx,
    useComputedColorScheme,
} from './kit';
import { ResponseSearch } from './ResponseSearch';
import { ScrollableTabsList } from './ScrollableTabsList';
import type { LiveStream } from './store';
import { TestResults } from './scripts/TestResults';
import { hasScriptOutput, testSummary } from './scripts/testSummary';
import { StreamView } from './StreamView';

const ResponseViewer = lazy(() => import('./ResponseViewer'));

/**
 * From this size the viewer drops line wrapping and folding. Wrapping makes the editor compute
 * the break points of every line up front, and a minified multi-megabyte body is one enormous
 * line; both features are what made large responses freeze the window.
 */
export const LARGE_BODY_CHARS = 2 * 1024 * 1024;
/** From this size the body is shown as plain text, without JSON highlighting and validation. */
export const PLAIN_TEXT_CHARS = 16 * 1024 * 1024;

/** Formatted bodies, per response, so switching tabs or views never formats one twice. */
const formatted = new WeakMap<HttpResponse, PrettyResult>();

/** A stable id per response object, naming its documents in the viewer. */
const responseIds = new WeakMap<HttpResponse, number>();
let nextResponseId = 0;
const responseId = (response: HttpResponse) => {
    let id = responseIds.get(response);
    if (id === undefined) {
        id = ++nextResponseId;
        responseIds.set(response, id);
    }
    return id;
};

type BodyView = 'pretty' | 'raw';
type ResponseTab = 'body' | 'headers' | 'tests';

const DEFAULT_OPTIONS = { wordWrap: 'on', folding: true } as const;
const LARGE_OPTIONS = { wordWrap: 'off', folding: false } as const;

/** The structured format a content type can be pretty-printed as, if any. */
const prettyKind = (contentType: string): PrettyKind | null =>
    /json/i.test(contentType) ? 'json' : /xml/i.test(contentType) ? 'xml' : null;

/**
 * The formatted body for the Pretty view: small bodies are formatted during render (faster than a
 * round trip, with no loader flash), large ones in a worker. `null` means that is still running.
 */
function usePrettyBody(response: HttpResponse | undefined, kind: PrettyKind | null) {
    const wanted = !!response && kind !== null;
    const small = !!response && response.body.length < WORKER_FORMAT_THRESHOLD;
    const [done, setDone] = useState<{ response: HttpResponse; result: PrettyResult } | null>(null);

    const inline = useMemo(() => {
        if (!response || !kind || !small) return null;
        const cached = formatted.get(response);
        if (cached) return cached;
        const result = prettyText(response.body, kind);
        formatted.set(response, result);
        return result;
    }, [response, small, kind]);

    useEffect(() => {
        if (!response || !kind || small || formatted.has(response)) return;
        let live = true;
        void prettyBody(response.body, kind).then((result) => {
            formatted.set(response, result);
            if (live) setDone({ response, result });
        });
        return () => {
            live = false;
        };
    }, [response, small, kind]);

    if (!response || !wanted) return null;
    if (inline) return inline;
    return done?.response === response ? done.result : (formatted.get(response) ?? null);
}

/** Saves the exact bytes received, named after the server's suggestion or the content type. */
const saveResponse = (response: HttpResponse) =>
    downloadBytes(suggestedFileName(response), responseBytes(response), response.contentType);

interface Props {
    response?: HttpResponse;
    /** The stream that is open right now for this request, if any. */
    stream?: LiveStream;
    loading: boolean;
    /** Stops an open stream. */
    onStop?: () => void;
    /** What the request's scripts produced for this response (tests, console, errors). */
    report?: ScriptReport;
}

export function ResponsePanel({ response, stream, loading, onStop, report }: Props) {
    const colorScheme = useComputedColorScheme();
    const [view, setView] = useState<BodyView>('pretty');
    const [tab, setTab] = useState<ResponseTab>('body');
    const searchInput = useRef<HTMLInputElement>(null);
    // Counts the requests to put the cursor in the search box (Ctrl+F).
    const [searchRequest, setSearchRequest] = useState(0);
    const [query, setQuery] = useState('');
    const [findOptions, setFindOptions] = useState(DEFAULT_FIND_OPTIONS);
    const [matches, setMatches] = useState(0);
    const [current, setCurrent] = useState(0);
    const kind = response ? prettyKind(response.contentType) : null;
    // Formatting starts as soon as a response arrives, so the Pretty view is ready when asked for.
    const pretty = usePrettyBody(response, kind);

    // A new query, or another response, starts again from the first match.
    const streaming = stream !== undefined;
    useEffect(() => setCurrent(0), [query, findOptions, response, streaming]);
    const onMatchCount = useCallback((count: number) => setMatches(count), []);
    const step = (direction: 1 | -1) =>
        setCurrent((index) => (matches ? (index + direction + matches) % matches : 0));
    const openSearch = useCallback(() => {
        setTab('body');
        setSearchRequest((count) => count + 1);
    }, []);
    // After the render that shows the body tab, as a hidden box cannot take the focus.
    useEffect(() => {
        if (searchRequest) searchInput.current?.select();
        if (searchRequest) searchInput.current?.focus();
    }, [searchRequest]);
    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        if (
            (event.ctrlKey || event.metaKey) &&
            !event.shiftKey &&
            event.key.toLowerCase() === 'f'
        ) {
            event.preventDefault();
            openSearch();
        }
    };

    if (!response && !stream) {
        return (
            <div className="flex h-full items-center justify-center">
                <Stack align="center" gap="xs">
                    <ThemeIcon variant="light" size={44} round>
                        <IconBraces size={22} />
                    </ThemeIcon>
                    <Text className="font-semibold">
                        {loading ? 'Sending request…' : 'Response will appear here'}
                    </Text>
                    <Text size="sm" className="text-dimmed">
                        Configure the request and select Send.
                    </Text>
                </Stack>
            </div>
        );
    }

    // What is shown is either the open stream, a finished response, or both are described by the
    // same head (status, headers, content type).
    const head = stream?.head ?? response!;
    const info = response ? describeResponse(response) : null;
    const streamEvents = stream?.events ?? response?.stream?.events;
    const isStream = !!streamEvents;
    const isBinary = !!response?.binary;

    const wantsPretty = !isStream && !isBinary && kind !== null && view === 'pretty';
    // While a large body is being formatted, the raw text stays on screen under a loader.
    const formatting = wantsPretty && pretty === null;
    const showPretty = wantsPretty && pretty !== null && pretty.ok;
    const displayed = response ? (showPretty ? pretty.text : response.body) : '';
    const size = displayed.length;
    const large = size >= LARGE_BODY_CHARS;
    const headerCount = Object.keys(head.headers).length;
    const id = response ? responseId(response) : 0;
    const language =
        size >= PLAIN_TEXT_CHARS
            ? 'plaintext'
            : kind === 'json'
              ? 'json'
              : kind === 'xml'
                ? 'xml'
                : /html/i.test(head.contentType)
                  ? 'html'
                  : 'plaintext';
    const showTests = hasScriptOutput(report);
    const failedTests = report?.tests.some((test) => !test.passed) ?? false;
    const grpc = response?.grpc;
    const activeQuery = !isBinary && tab === 'body' ? query : '';

    return (
        <Tabs
            value={tab}
            onChange={(value) => value && setTab(value as ResponseTab)}
            className="flex min-h-0 flex-1 flex-col"
            onKeyDown={onKeyDown}
        >
            {/*
             * One strip holds the tabs, the body view switch and the summary, so the content starts
             * right under it. The view switch keeps its slot on the Headers tab too (hidden), so
             * switching tabs never moves anything.
             */}
            <div className="flex h-[var(--hr-strip-height)] @max-[620px]/workbench-pane:h-auto @max-[620px]/workbench-pane:flex-wrap @max-[620px]/workbench-pane:gap-y-0 @max-[620px]/workbench-pane:pr-0 min-w-0 flex-none items-stretch gap-2 bg-strip pr-2 shadow-[inset_0_-1px_0_var(--color-line)]">
                <ScrollableTabsList
                    active={tab}
                    // The heading draws the rule, so the frame's own would be a second one.
                    frameClassName="flex-[0_1_auto] px-0 shadow-none @max-[620px]/workbench-pane:h-[var(--hr-strip-height)]"
                    // Room at both ends for the curved feet of the selected tab.
                    className="px-2"
                    aria-label="Response"
                >
                    <Tabs.Tab editor value="body">
                        {isStream ? 'Events' : 'Body'}
                    </Tabs.Tab>
                    <Tabs.Tab editor value="headers">
                        Headers{' '}
                        <span className="ml-0.5 text-dimmed tabular-nums">{headerCount}</span>
                    </Tabs.Tab>
                    {showTests && (
                        <Tabs.Tab editor value="tests">
                            Tests{' '}
                            <span
                                className={cx(
                                    'ml-0.5 tabular-nums',
                                    failedTests ? 'text-red-6' : 'text-dimmed',
                                )}
                            >
                                {testSummary(report)}
                            </span>
                        </Tabs.Tab>
                    )}
                </ScrollableTabsList>
                {!isBinary && (
                    <ResponseSearch
                        inputRef={searchInput}
                        // Keeps its place on the other tabs, so nothing beside it moves.
                        className={cx(
                            'ml-auto',
                            tab !== 'body' && 'invisible @max-[620px]/workbench-pane:hidden',
                        )}
                        query={query}
                        onQueryChange={setQuery}
                        options={findOptions}
                        onOptionsChange={setFindOptions}
                        count={matches}
                        current={Math.min(current, Math.max(matches - 1, 0))}
                        onStep={step}
                        onClear={() => setQuery('')}
                    />
                )}
                <div
                    className={cx(
                        'flex min-w-0 flex-[0_1_auto] items-center justify-end gap-2 @max-[420px]/workbench-pane:gap-1 @max-[620px]/workbench-pane:h-[var(--hr-strip-height)] @max-[620px]/workbench-pane:flex-1',
                        isBinary && 'ml-auto',
                    )}
                >
                    {kind && !isStream && !isBinary && (
                        <SegmentedControl
                            size="xs"
                            flat
                            value={view}
                            onChange={(value) => setView(value as BodyView)}
                            data={[
                                { value: 'pretty', label: 'Pretty' },
                                { value: 'raw', label: 'Raw' },
                            ]}
                            aria-label="Body view"
                            // Kept in the layout on the Headers tab, so the summary never jumps sideways.
                            className={cx('flex-none', tab !== 'body' && 'invisible')}
                        />
                    )}
                    {/* A narrow response pane keeps the status and drops the timing and size first. */}
                    <div
                        className="flex min-w-0 flex-[0_1_auto] items-center gap-3 overflow-hidden *:flex-none @max-[420px]/workbench-pane:*:not-first:hidden @min-[620px]/workbench-pane:@max-[900px]/workbench-pane:*:not-first:hidden"
                        aria-label="Response summary"
                    >
                        <span
                            className={cx(
                                'inline-flex items-center gap-1 text-xs whitespace-nowrap tabular-nums font-semibold',
                                (grpc ? grpc.code === 0 : head.status < 400)
                                    ? 'text-teal-6'
                                    : 'text-red-6',
                            )}
                        >
                            {grpc
                                ? `gRPC ${grpc.code} ${grpc.name}`
                                : `${head.status} ${head.statusText}`}
                        </span>
                        {stream && (
                            <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap tabular-nums text-dimmed">
                                <IconWaveSine size={13} />
                                Streaming
                            </span>
                        )}
                        {response && (
                            <>
                                <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap tabular-nums text-dimmed">
                                    <IconClock size={13} />
                                    {response.durationMs} ms
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap tabular-nums text-dimmed">
                                    <IconDatabase size={13} />
                                    {formatBytes(response.sizeBytes)}
                                </span>
                            </>
                        )}
                    </div>
                    <span
                        className="h-4 w-px flex-none bg-line @max-[420px]/workbench-pane:hidden"
                        aria-hidden
                    />
                    {/* Download sits at the far right, apart from the summary it acts on. */}
                    <div className="flex flex-none items-center gap-0.5 @max-[620px]/workbench-pane:pr-2">
                        {response && (
                            <Tooltip label="Download response">
                                <ActionIcon
                                    variant="subtle"
                                    size="sm"
                                    aria-label="Download response"
                                    onClick={() => saveResponse(response)}
                                >
                                    <IconDownload size={15} />
                                </ActionIcon>
                            </Tooltip>
                        )}
                    </div>
                </div>
            </div>

            {/* The body viewer stays mounted on the Headers tab, so coming back does not rebuild it. */}
            <Tabs.Panel value="body" keepMounted className="flex min-h-0 flex-1 flex-col">
                {isStream ? (
                    <StreamView
                        events={streamEvents}
                        dropped={stream?.dropped ?? response?.stream?.dropped ?? 0}
                        live={!!stream}
                        ended={response?.stream?.ended}
                        onStop={() => onStop?.()}
                        query={activeQuery}
                        options={findOptions}
                        current={current}
                        onMatchCount={onMatchCount}
                    />
                ) : isBinary && response ? (
                    <BinaryView
                        response={response}
                        fileName={suggestedFileName(response)}
                        onSave={() => saveResponse(response)}
                    />
                ) : (
                    response && (
                        <>
                            {info?.disposition === 'attachment' && (
                                <div className="flex min-w-0 flex-none items-center gap-2 border-b border-line px-2.5 py-1">
                                    <Text size="xs" className="min-w-0 flex-1 truncate">
                                        Attachment: <strong>{suggestedFileName(response)}</strong> ·{' '}
                                        {info.mimeType || 'unknown type'}
                                        {info.contentLength !== null
                                            ? ` · ${formatBytes(info.contentLength)}`
                                            : ''}
                                    </Text>
                                    <Button
                                        size="compact-xs"
                                        variant="light"
                                        leftSection={<IconDownload size={13} />}
                                        onClick={() => saveResponse(response)}
                                    >
                                        Save to file…
                                    </Button>
                                </div>
                            )}
                            {large && (
                                <Text
                                    size="xs"
                                    className="flex-none border-b border-line px-2.5 py-1 text-dimmed"
                                >
                                    Large response ({formatBytes(response.sizeBytes)}): line
                                    wrapping and folding are off
                                    {size >= PLAIN_TEXT_CHARS ? ', and so is highlighting' : ''}, to
                                    keep scrolling smooth.
                                </Text>
                            )}
                            {wantsPretty && pretty && !pretty.ok && (
                                <Text
                                    size="xs"
                                    className="flex-none border-b border-line px-2.5 py-1 text-dimmed"
                                    role="status"
                                >
                                    The body is not valid {kind === 'json' ? 'JSON' : 'XML'}, so it
                                    is shown as received.
                                </Text>
                            )}
                            <div className="relative min-h-0 flex-1 overflow-hidden">
                                <Suspense fallback={<EditorLoading />}>
                                    <ResponseViewer
                                        documentKey={`${id}:${showPretty ? 'pretty' : 'raw'}`}
                                        group={String(id)}
                                        value={displayed}
                                        language={language}
                                        theme={colorScheme === 'dark' ? 'vs-dark' : 'light'}
                                        options={large ? LARGE_OPTIONS : DEFAULT_OPTIONS}
                                        find={{ query: activeQuery, current, options: findOptions }}
                                        onFindCount={onMatchCount}
                                        onFindRequest={openSearch}
                                    />
                                </Suspense>
                                {formatting && (
                                    // Over the raw text while a large body is formatted, so the panel is never blank.
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface/70">
                                        <Loader size={18} />
                                        <Text size="xs" className="text-dimmed">
                                            Formatting {formatBytes(response.sizeBytes)}…
                                        </Text>
                                    </div>
                                )}
                            </div>
                        </>
                    )
                )}
            </Tabs.Panel>
            <Tabs.Panel value="headers" keepMounted className="min-h-0 flex-1 overflow-auto p-2.5">
                {/* A fixed layout: the key column keeps one width and the value takes the rest. */}
                <Table className="hr-mono table-fixed border border-line">
                    <colgroup>
                        <col className="w-[clamp(120px,32%,260px)]" />
                        <col />
                    </colgroup>
                    <Table.Tbody>
                        {Object.entries(head.headers).map(([key, value]) => (
                            <Table.Tr key={key} className="odd:bg-hover hover:bg-pressed">
                                <Table.Td className="px-2 align-top font-semibold [overflow-wrap:anywhere]">
                                    {key}
                                </Table.Td>
                                <Table.Td className="px-2 align-top [overflow-wrap:anywhere]">
                                    {value}
                                </Table.Td>
                            </Table.Tr>
                        ))}
                    </Table.Tbody>
                </Table>
            </Tabs.Panel>
            {showTests && report && (
                <Tabs.Panel value="tests" className="flex min-h-0 flex-1 flex-col">
                    <TestResults report={report} />
                </Tabs.Panel>
            )}
        </Tabs>
    );
}
