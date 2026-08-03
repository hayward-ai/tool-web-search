import { getEnvironment } from 'wasi:cli/environment@0.2.12';

const TAVILY_URL = 'https://api.tavily.com/search';

// Lazy for the same reason as git.js/fs-adapter.js: componentize-js's Wizer snapshot phase
// can't call imported WASI functions, so reading env vars must happen on first actual call,
// not at module load.
let cachedEnv;
function env() {
    if (!cachedEnv) cachedEnv = new Map(getEnvironment());
    return cachedEnv;
}

function parseArgs(args) {
    try {
        return JSON.parse(args);
    } catch (e) {
        throw new Error(`invalid arguments: ${e.message}`);
    }
}

function ok(value) {
    return JSON.stringify(value);
}

// Normalizes whatever throws/rejects (a fetch network error, Tavily's own error body, ...)
// into a string, since the WIT export boundary expects `result<string, string>` and
// anything else fails to marshal. Throwing an *Error* — as this did until it was
// caught by tool_runtime's web_search_missing_api_key_returns_an_error test — does
// not marshal: it traps the guest, so every error here (missing key, rate limit,
// network failure) surfaced as a crashed tool instead of a failed call.
function guarded(handler) {
    return async (args) => {
        try {
            return await handler(args);
        } catch (e) {
            if (typeof e === 'string') throw e;
            throw e instanceof Error ? e.message : (JSON.stringify(e) ?? String(e));
        }
    };
}

export const call = guarded(async (args) => {
    const apiKey = env().get('TAVILY_API_KEY');
    if (!apiKey) throw new Error('no Tavily API key configured: set TAVILY_API_KEY on this tool collection');

    const { query, max_results: maxResults, search_depth: searchDepth, include_answer: includeAnswer, topic } = parseArgs(args);
    if (!query) throw new Error("missing required 'query' argument");

    const response = await fetch(TAVILY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            api_key: apiKey,
            query,
            max_results: maxResults ?? 5,
            search_depth: searchDepth ?? 'basic',
            include_answer: includeAnswer ?? false,
            topic: topic ?? 'general',
        }),
    });

    const body = await response.json();
    if (!response.ok) throw new Error(`Tavily API error (${response.status}): ${body.detail?.error ?? JSON.stringify(body)}`);

    return ok({
        answer: body.answer ?? null,
        results: (body.results ?? []).map((r) => ({ title: r.title, url: r.url, content: r.content, score: r.score })),
    });
});
