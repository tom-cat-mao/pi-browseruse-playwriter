// HTTP client for CLI to call the website's /api/cloud/* routes.
// Auth: three methods, checked in priority order:
//   1. PLAYWRITER_API_KEY env var → sent as x-api-key header (for CI/VPS/headless)
//   2. PLAYWRITER_CLOUD_TOKEN env var → sent as Authorization: Bearer (for CI with session tokens)
//   3. ~/.playwriter/auth.json file → saved by `cloud login` device flow
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const DEFAULT_BASE_URL = 'https://playwriter.dev';
const AUTH_FILE = path.join(os.homedir(), '.playwriter', 'auth.json');
/** Build a playwriter.dev/live URL from the exact CDP WebSocket URL.
 *  Passes the full wss endpoint as ?wss= param so the client connects
 *  to the exact host (Browser Use can shard across cdp1, cdp2, etc.). */
export function buildLiveUrl(cdpUrl, baseUrl = DEFAULT_BASE_URL) {
    // Browser Use returns https:// CDP URLs; the live viewer needs wss://
    const wssUrl = cdpUrl.replace(/^https:\/\//, 'wss://').replace(/^http:\/\//, 'ws://');
    const url = new URL('/live', baseUrl);
    url.searchParams.set('wss', wssUrl);
    return url.toString();
}
export function loadCloudAuth() {
    // API key takes highest priority (simplest for CI/VPS/headless)
    const apiKey = process.env.PLAYWRITER_API_KEY;
    if (apiKey) {
        return { token: apiKey, baseUrl: process.env.PLAYWRITER_CLOUD_URL || DEFAULT_BASE_URL, isApiKey: true };
    }
    // Session token env var (for CI with device flow tokens)
    const envToken = process.env.PLAYWRITER_CLOUD_TOKEN;
    if (envToken) {
        return { token: envToken, baseUrl: process.env.PLAYWRITER_CLOUD_URL || DEFAULT_BASE_URL };
    }
    try {
        const data = JSON.parse(fs.readFileSync(AUTH_FILE, 'utf-8'));
        if (data.token) {
            return { token: data.token, baseUrl: data.baseUrl || DEFAULT_BASE_URL };
        }
    }
    catch {
        // No auth file
    }
    return null;
}
export function saveCloudAuth(auth) {
    const dir = path.dirname(AUTH_FILE);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(AUTH_FILE, JSON.stringify(auth, null, 2), { encoding: 'utf-8', mode: 0o600 });
}
// ── Client ──────────────────────────────────────────────────────────
export class CloudClient {
    baseUrl;
    token;
    isApiKey;
    constructor(auth) {
        this.baseUrl = auth.baseUrl;
        this.token = auth.token;
        this.isApiKey = auth.isApiKey ?? false;
    }
    async request(method, path, body) {
        const url = new URL(path, this.baseUrl).toString();
        const headers = {
            'Content-Type': 'application/json',
        };
        // API keys use x-api-key header; session tokens use Authorization: Bearer
        if (this.isApiKey) {
            headers['x-api-key'] = this.token;
        }
        else {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        const response = await fetch(url, {
            method,
            headers,
            body: body ? JSON.stringify(body) : undefined,
        });
        if (response.status === 401) {
            throw new Error('Cloud auth expired or invalid. Run `playwriter cloud login` or set PLAYWRITER_API_KEY.');
        }
        if (!response.ok) {
            const text = await response.text().catch(() => '');
            let detail = text;
            try {
                const json = JSON.parse(text);
                detail = json.error || json.message || text;
            }
            catch {
                // use raw text
            }
            throw new Error(`Cloud API error: ${response.status} — ${detail}`);
        }
        return response.json();
    }
    async getStatus() {
        return this.request('GET', '/api/cloud/status');
    }
    async connect(options) {
        return this.request('POST', '/api/cloud/connect', {
            proxyRegion: options.proxyRegion,
            customProxy: options.customProxy,
            ...(options.timeout ? { timeout: options.timeout } : {}),
        });
    }
    async disconnect(cloudSessionId) {
        await this.request('POST', '/api/cloud/disconnect', { cloudSessionId });
    }
    /** Get a single session's status by cloudSessionId (from the status list). */
    async getSessionStatus(cloudSessionId) {
        const { sessions } = await this.getStatus();
        return sessions.find((s) => {
            return s.cloudSessionId === cloudSessionId;
        }) ?? null;
    }
}
/** Create a CloudClient from saved auth, or null if not logged in. */
export function getCloudClient() {
    const auth = loadCloudAuth();
    if (!auth)
        return null;
    return new CloudClient(auth);
}
//# sourceMappingURL=cloud-client.js.map