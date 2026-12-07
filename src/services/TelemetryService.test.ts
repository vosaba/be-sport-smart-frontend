import type { ITelemetryItem } from '@microsoft/applicationinsights-web';
import { describe, expect, it, vi } from 'vitest';

const initializers: ((item: ITelemetryItem) => boolean | void)[] = [];

vi.mock('@microsoft/applicationinsights-web', () => ({
  ApplicationInsights: class {
    loadAppInsights() {}
    addTelemetryInitializer(fn: (item: ITelemetryItem) => boolean | void) { initializers.push(fn); }
  },
}));
vi.mock('@microsoft/applicationinsights-react-js', () => ({ ReactPlugin: class { identifier = 'ReactPlugin'; } }));

describe('TelemetryService', () => {
  it('registers an initializer that scrubs every item before it is sent', async () => {
    const { getApplicationInsights } = await import('./TelemetryService');
    getApplicationInsights();
    expect(initializers).toHaveLength(1);
    const item: ITelemetryItem = {
      name: 'pv', baseType: 'PageviewData', tags: {},
      baseData: { name: 'Leo · Be Sport Smart', uri: 'https://besportsmart.com/shared/S3cr3t?a=leo-id#x' },
    };
    initializers[0](item);
    expect(item.baseData).toEqual({ name: 'SharedCard', uri: 'https://besportsmart.com/shared/:code' });
    expect(item.tags?.['ai.cloud.role']).toBe('webui');
  });
});
