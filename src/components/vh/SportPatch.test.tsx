import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { SportPatch } from './SportPatch';
import { drawnSportPatches, hasDrawnPatch, sportMonogram } from './sportPatches';

describe('SportPatch', () => {
  it('has the 8 drawn patches', () => {
    expect([...drawnSportPatches].sort()).toEqual(
      ['badminton', 'basketball', 'fencing', 'rowing', 'soccer', 'swimming', 'tennis', 'volleyball']);
  });

  it.each(drawnSportPatches.map((s) => [s]))('%s: the drawn art, decorative by default', (s) => {
    const { container } = renderVh(<SportPatch sport={s} />);
    const img = container.querySelector('img.vh-pt') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain(`patch-${s}`);
    expect(img).toHaveAttribute('alt', '');
  });

  it('finds the art from a display name too', () => {
    expect(hasDrawnPatch('Volleyball')).toBe(true);
    expect(hasDrawnPatch('Team Handball')).toBe(false);
  });

  it('monogram for the rest, from the design list', () => {
    const { container } = renderVh(<SportPatch sport="Team Handball" />);
    const mono = container.querySelector('.vh-pt--mono');
    expect(mono).toHaveTextContent('TH');
    expect(mono).toHaveAttribute('aria-hidden', 'true');
  });

  it('labelled when it stands alone', () => {
    renderVh(<SportPatch sport="gymnastics" label="Gymnastics" />);
    expect(screen.getByRole('img', { name: 'Gymnastics' })).toHaveTextContent('GY');
    renderVh(<SportPatch sport="rowing" label="Rowing" />);
    expect(screen.getByRole('img', { name: 'Rowing' })).toHaveAttribute('alt', 'Rowing');
  });

  it.each([['md'], ['lg'], ['xl']] as const)('size %s', (size) => {
    const { container } = renderVh(<><SportPatch sport="golf" size={size} /><SportPatch sport="tennis" size={size} /></>);
    expect(container.querySelectorAll(`.vh-pt--${size}`)).toHaveLength(2);
  });
});

describe('sportMonogram(key)', () => {
  it.each([
    ['Team Handball', 'TH'], ['team_handball', 'TH'], ['team-handball', 'TH'], ['Lacrosse', 'LX'], ['lacrosse', 'LX'],
    ['Cross Country Track and Field', 'XC'], ['cross_country_track_and_field', 'XC'], ['Gymnastics', 'GY'],
    ['Ice Hockey', 'IH'], ['football', 'FB'], ['Stunt Cheer', 'SC'], ['Bowling', 'BW'],
  ])('design list: %s → %s', (key, mono) => {
    expect(sportMonogram(key)).toBe(mono);
  });

  it.each([
    ['kabaddi', 'KA'], ['ultimate_frisbee', 'UF'], ['UltimateFrisbee', 'UF'], ['beach volleyball', 'BV'],
    ['x', 'X'], ['  ', '?'], ['', '?'], ['3x3_basketball', '3B'],
  ])('any other key: %s → %s', (key, mono) => {
    expect(sportMonogram(key)).toBe(mono);
  });
});
