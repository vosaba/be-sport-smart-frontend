import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../../../public/locales/en/translate.json';
import { toSportCatalogue } from '../../../api/core';
import type { CatalogueEntry } from '../../../domain/sports/catalogue';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { sportCatalogDto } from '../../../test/catalogueFixture';
import i18nForTests from '../../../test/i18nForTests';
import { MIA } from '../../scorecard/__fixtures__/designStates';
import { miaSource } from '../../standings/__tests__/fixtures';
import { SHARE_TEXT } from '../shareCopy';
import { sportShareAddress } from '../shareSport';
import { SportActions, type SportPanelMode } from '../SportActions';


// G2-C6: "Share sport page" in the sport detail's `share` slot and its dialog. Mia's source is passed in to prove it is
// never used: the address and the page are the sport's.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

let volleyball: CatalogueEntry;

const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
const defineNavigator = (key: 'share' | 'clipboard', value: unknown) => Object.defineProperty(navigator, key, { value, configurable: true, writable: true });

function renderActions(mode: SportPanelMode = 'beside') {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <SnackbarProvider>
        <MemoryRouter>
          <SportActions entry={volleyball} sportName="Volleyball" source={miaSource()} mode={mode} />
        </MemoryRouter>
      </SnackbarProvider>
    </I18nextProvider>,
  );
}

beforeEach(() => {
  useSportCatalogStore.setState({ status: 'ready', catalogue: toSportCatalogue(sportCatalogDto()), error: null });
  volleyball = toEntry();
  writeText.mockClear();
  defineNavigator('clipboard', { writeText });
  delete (navigator as { share?: unknown }).share;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useSportCatalogStore.getState().reset();
});

function toEntry(): CatalogueEntry {
  const entry = useSportCatalogStore.getState().bySlug('volleyball');
  if (!entry) throw new Error('catalogue fixture has no volleyball');
  return entry;
}

const expectedAddress = () => `${window.location.origin}/sports/volleyball`;

describe('the share slot', () => {
  it('draws "Share sport page" and the note in the actions row', () => {
    renderActions();
    const row = screen.getByTestId('sport-actions');
    expect(within(row).getByRole('button', { name: 'Share sport page' })).toBeInTheDocument();
    expect(row).toHaveTextContent(`The shared page is ${window.location.host}/sports/volleyball: about the sport only. It never shows a child, a card or a ranking.`);
  });

  it('on phones the foot keeps the button; the note is still read with it', () => {
    renderActions('page');
    const button = screen.getByRole('button', { name: 'Share sport page' });
    expect(button).toHaveAccessibleDescription(/It never shows a child, a card or a ranking\./);
    expect(document.querySelector('.sd-share__note')).toBeNull();
  });

  it('the English file has the same words as the code', () => {
    expect((en as unknown as { sportDetail: { share: Record<string, string> } }).sportDetail.share).toEqual({ ...SHARE_TEXT });
  });
});

describe('the dialog', () => {
  it('opens as a dialog on desktop with the words from the design', async () => {
    renderActions('beside');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    const dialog = await screen.findByRole('dialog', { name: 'Share the Volleyball page' });
    expect(within(dialog).getByText('A public page about the sport: what it asks for and how to measure it at home.')).toBeInTheDocument();
    expect(within(dialog).getByTestId('share-address')).toHaveTextContent(expectedAddress());
    expect(within(dialog).getByText('No names, no card, no ranking. Anyone with the link can read it without an account.')).toBeInTheDocument();
  });

  it('"Copy link" copies ${origin}/sports/volleyball and says "Link copied"', async () => {
    renderActions('over');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expectedAddress()));
    expect((await screen.findAllByText('Link copied')).length).toBeGreaterThan(0);
  });

  it('the shared address never holds an athlete id or name', async () => {
    renderActions('beside');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const address = writeText.mock.calls[0][0] as string;
    expect(address).toBe(expectedAddress());
    expect(address).not.toContain(MIA.id);
    expect(address.toLowerCase()).not.toContain((MIA.name ?? 'Mia').toLowerCase());
    expect(address).not.toMatch(/[?&#]|a=/);
    expect(sportShareAddress('https://besportsmart.com', 'volleyball')).toBe('https://besportsmart.com/sports/volleyball');
    // And the dialog says nothing of the athlete either.
    expect(screen.getByRole('dialog')).not.toHaveTextContent(MIA.name ?? 'Mia');
  });

  it('says so when the clipboard refuses, and keeps the address to copy by hand', async () => {
    defineNavigator('clipboard', { writeText: vi.fn(() => Promise.reject(new Error('denied'))) });
    renderActions('beside');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Copy link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The link couldn’t be copied.');
    expect(screen.getByTestId('share-address')).toHaveTextContent(expectedAddress());
  });

  it('closes with Escape and the focus goes back to the button', async () => {
    renderActions('beside');
    const button = screen.getByRole('button', { name: 'Share sport page' });
    await userEvent.click(button);
    await screen.findByRole('dialog');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  });
});

describe('phones', () => {
  it('use navigator.share when it is there: the title and the address, no dialog', async () => {
    const share = vi.fn(() => Promise.resolve());
    defineNavigator('share', share);
    renderActions('page');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    await waitFor(() => expect(share).toHaveBeenCalledWith({ title: 'Volleyball · Be Sport Smart', url: expectedAddress() }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a closed share sheet leaves it at that', async () => {
    defineNavigator('share', vi.fn(() => Promise.reject(new DOMException('closed', 'AbortError'))));
    renderActions('page');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('fall back to the bottom sheet when navigator.share fails or is missing', async () => {
    defineNavigator('share', vi.fn(() => Promise.reject(new Error('not allowed'))));
    const { unmount } = renderActions('page');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    expect(await screen.findByRole('dialog', { name: 'Share the Volleyball page' })).toBeInTheDocument();
    unmount();
    cleanup();

    delete (navigator as { share?: unknown }).share;
    renderActions('page');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    const sheet = await screen.findByRole('dialog', { name: 'Share the Volleyball page' });
    expect(sheet.className).toContain('vh-sheet-paper');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Copy link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expectedAddress()));
  });

  it('desktop ignores navigator.share and opens the dialog', async () => {
    const share = vi.fn(() => Promise.resolve());
    defineNavigator('share', share);
    renderActions('beside');
    await userEvent.click(screen.getByRole('button', { name: 'Share sport page' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(share).not.toHaveBeenCalled();
  });
});
