import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

// G6-C6: the shared page's headers. Static Web Apps applies route headers to the page; whether it does so for a
// navigationFallback rewrite is checked on the first preview deploy (README open question 10).
const config = JSON.parse(readFileSync(resolve(__dirname, '../staticwebapp.config.json'), 'utf8')) as {
  navigationFallback: { rewrite: string; exclude: string[] };
  routes: { route: string; headers: Record<string, string> }[];
};

describe('staticwebapp.config.json', () => {
  it('/shared/* is not indexed, sends no referrer and is never cached', () => {
    const shared = config.routes.find((r) => r.route === '/shared/*');
    expect(shared?.headers).toEqual({ 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' });
  });

  it('keeps the navigationFallback', () => {
    expect(config.navigationFallback.rewrite).toBe('index.html');
    expect(config.navigationFallback.exclude.length).toBeGreaterThan(0);
  });
});
