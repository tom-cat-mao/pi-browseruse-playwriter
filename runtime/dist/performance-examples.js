// Example snippets for profiling website performance with Playwriter and CDP.
import { console, getCDPSession, page } from './debugger-examples-types.js';
// Example: Collect navigation timing and basic web vitals from the current page
async function collectWebVitals() {
    await page.evaluate(() => {
        const metrics = {
            paints: {},
            lcp: 0,
            cls: 0,
        };
        const perfGlobal = globalThis;
        perfGlobal.__pwPerfMetrics = metrics;
        new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                metrics.paints[entry.name] = entry.startTime;
            }
        }).observe({ type: 'paint', buffered: true });
        new PerformanceObserver((list) => {
            const entries = list.getEntries();
            const lastEntry = entries[entries.length - 1];
            if (!lastEntry) {
                return;
            }
            metrics.lcp = lastEntry.startTime;
        }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
                if (entry.hadRecentInput) {
                    continue;
                }
                metrics.cls += entry.value || 0;
            }
        }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const report = await page.evaluate(() => {
        const perfGlobal = globalThis;
        const nav = performance.getEntriesByType('navigation')[0];
        const metrics = perfGlobal.__pwPerfMetrics;
        return {
            ttfb: nav?.responseStart || 0,
            domContentLoaded: nav?.domContentLoadedEventEnd || 0,
            load: nav?.loadEventEnd || 0,
            fcp: metrics?.paints['first-contentful-paint'] || 0,
            lcp: metrics?.lcp || 0,
            cls: metrics?.cls || 0,
        };
    });
    console.log(report);
}
// Example: Measure the biggest transferred requests with raw CDP network events
async function collectHeaviestRequests() {
    const cdp = await getCDPSession({ page });
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const responses = new Map();
    const finished = new Map();
    cdp.on('Network.responseReceived', (event) => {
        responses.set(event.requestId, {
            url: event.response.url,
            mimeType: event.response.mimeType,
        });
    });
    cdp.on('Network.loadingFinished', (event) => {
        finished.set(event.requestId, event.encodedDataLength);
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    const largest = [...responses.entries()]
        .map(([requestId, response]) => {
        return {
            url: response.url,
            mimeType: response.mimeType,
            bytes: finished.get(requestId) || 0,
        };
    })
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 10);
    console.log(largest);
}
// Example: Check whether interactivity is blocked by long tasks or slow events
async function measureInteractivity() {
    await page.evaluate(() => {
        const perfGlobal = globalThis;
        perfGlobal.__pwLongTasks = [];
        perfGlobal.__pwEventTimings = [];
        new PerformanceObserver((list) => {
            perfGlobal.__pwLongTasks?.push(...list.getEntries().map((entry) => ({
                startTime: entry.startTime,
                duration: entry.duration,
            })));
        }).observe({ type: 'longtask', buffered: true });
        new PerformanceObserver((list) => {
            perfGlobal.__pwEventTimings?.push(...list.getEntries().map((entry) => ({
                name: entry.name,
                duration: entry.duration,
                interactionId: entry.interactionId || 0,
            })));
        }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
    });
    const button = page.getByRole('button').first();
    await button.click();
    const report = await page.evaluate(() => {
        const perfGlobal = globalThis;
        return {
            longTasks: (perfGlobal.__pwLongTasks || []).filter((entry) => entry.duration >= 50),
            events: (perfGlobal.__pwEventTimings || []).filter((entry) => entry.interactionId !== 0),
        };
    });
    console.log(report);
}
export { collectWebVitals, collectHeaviestRequests, measureInteractivity };
//# sourceMappingURL=performance-examples.js.map