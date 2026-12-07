import type { ITelemetryItem } from '@microsoft/applicationinsights-web';
import { describe, expect, it } from 'vitest';

import { scrubPath, scrubTelemetryItem, scrubUrl } from './telemetryScrub';

const pageView = (uri: string, name = 'Mia · Be Sport Smart', refUri?: string): ITelemetryItem => ({
  name: 'Microsoft.ApplicationInsights.PageView',
  baseType: 'PageviewData',
  baseData: { name, uri, refUri, properties: { refUri } },
  tags: { 'ai.operation.name': new URL(uri, 'https://besportsmart.com').pathname + new URL(uri, 'https://besportsmart.com').search },
});

describe('telemetry scrubbing', () => {
  it('share codes become /shared/:code', () => {
    expect(scrubPath('/shared/Xy7-9aQ')).toBe('/shared/:code');
    expect(scrubUrl('https://besportsmart.com/shared/Xy7-9aQ?x=1#y')).toBe('https://besportsmart.com/shared/:code');
  });

  it('?a= and every other query string and fragment are dropped', () => {
    expect(scrubUrl('https://besportsmart.com/scorecard?a=7f9c2e')).toBe('https://besportsmart.com/scorecard');
    expect(scrubUrl('/combine-day?a=7f9c2e&x=1')).toBe('/combine-day');
    expect(scrubUrl('https://besportsmart.com/forgot-password#uid=1&token=secret')).toBe('https://besportsmart.com/forgot-password');
    expect(scrubUrl('/unsubscribe#t=token')).toBe('/unsubscribe');
    expect(scrubUrl('/standings/volleyball')).toBe('/standings/volleyball');
  });

  it('page views are named by route, never by title, and their addresses are scrubbed', () => {
    const item = pageView('https://besportsmart.com/scorecard?a=mia-id', 'Mia’s scorecard', 'https://besportsmart.com/shared/abc#t=1');
    scrubTelemetryItem(item);
    expect(item.baseData).toEqual({
      name: 'Scorecard',
      uri: 'https://besportsmart.com/scorecard',
      refUri: 'https://besportsmart.com/shared/:code',
      properties: { refUri: 'https://besportsmart.com/shared/:code' },
    });
    expect(item.tags?.['ai.operation.name']).toBe('/scorecard');
  });

  it.each([
    ['/shared/abc123', 'SharedCard'], ['/standings/volleyball', 'StandingsSport'], ['/family?a=x', 'Family'],
    ['/combine-day', 'CombineDay'], ['/nope', 'NotFound'], ['/', 'Home'],
  ])('%s is named %s', (path, name) => {
    const item = pageView(`https://besportsmart.com${path}`);
    scrubTelemetryItem(item);
    expect(item.baseData?.name).toBe(name);
    expect(JSON.stringify(item)).not.toMatch(/Mia|abc123|a=x/);
  });

  it('scrubs other items too (dependencies, exceptions)', () => {
    const item: ITelemetryItem = { name: 'x', baseType: 'RemoteDependencyData', baseData: { name: 'POST /api', url: 'https://api/x?a=1#t' } };
    scrubTelemetryItem(item);
    expect(item.baseData).toEqual({ name: 'POST /api', url: 'https://api/x' });
  });
});
