import { describe, expect, it, vi } from 'vitest';

// The app's real i18n setup, without loading translation files over HTTP.
vi.mock('i18next-http-backend', () => ({ default: { type: 'backend', init: () => {}, read: (_l: string, _n: string, cb: (e: null, d: object) => void) => cb(null, {}) } }));

describe('app i18n', () => {
  it('leaves escaping to React, so names keep their apostrophes and ampersands', async () => {
    const { default: i18n } = await import('./i18');
    expect(i18n.options.interpolation?.escapeValue).toBe(false);
    i18n.addResource('en', 'test', 'greeting', 'Edit {{name}}');
    expect(i18n.t('greeting', { ns: 'test', lng: 'en', name: "O'Neil & Co" })).toBe("Edit O'Neil & Co");
  });
});
