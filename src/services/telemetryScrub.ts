// Telemetry scrubbing (01-base B3b item 10): page names are route names, never athlete names; addresses lose their
// query string (`?a=<athleteId>`, `next=`) and fragment (reset and unsubscribe tokens), and share codes become
// `/shared/:code`. Applied to every item by a telemetry initializer (TelemetryService.ts).
import type { ITelemetryItem } from '@microsoft/applicationinsights-web';

import { routeNameFor } from '../routing/routeNames';

const SHARED = /^\/shared\/[^/]+/;

/** '/shared/AbC123' → '/shared/:code'; other paths unchanged. */
export function scrubPath(pathname: string): string {
  return pathname.replace(SHARED, '/shared/:code');
}

/** Drops the query string and fragment and scrubs the path. Relative addresses stay relative. */
export function scrubUrl(url: string): string {
  const cut = url.search(/[?#]/);
  const bare = cut === -1 ? url : url.slice(0, cut);
  const origin = bare.match(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i)?.[0] ?? '';
  return origin + scrubPath(bare.slice(origin.length));
}

function pathOf(url: string): string {
  return scrubUrl(url).replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '') || '/';
}

const PAGE_VIEW_TYPES = new Set(['PageviewData', 'PageviewPerformanceData']);
const URL_FIELDS = ['uri', 'refUri', 'url'] as const;

/** Scrubs one telemetry item in place. Returns true (the item is kept). */
export function scrubTelemetryItem(item: ITelemetryItem): boolean {
  const baseData = item.baseData as Record<string, unknown> | undefined;
  if (baseData) {
    for (const field of URL_FIELDS) {
      if (typeof baseData[field] === 'string') baseData[field] = scrubUrl(baseData[field] as string);
    }
    const properties = baseData.properties as Record<string, unknown> | undefined;
    if (properties) {
      for (const field of URL_FIELDS) {
        if (typeof properties[field] === 'string') properties[field] = scrubUrl(properties[field] as string);
      }
    }
    if (item.baseType && PAGE_VIEW_TYPES.has(item.baseType)) {
      const uri = typeof baseData.uri === 'string' ? baseData.uri : typeof window !== 'undefined' ? window.location.pathname : '/';
      baseData.name = routeNameFor(pathOf(uri));
    }
  }
  const tags = item.tags as Record<string, unknown> | undefined;
  if (tags && typeof tags['ai.operation.name'] === 'string') tags['ai.operation.name'] = scrubUrl(tags['ai.operation.name'] as string);
  return true;
}
