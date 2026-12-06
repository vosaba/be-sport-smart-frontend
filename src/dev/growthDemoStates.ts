// Development only: the height chart's states on the design's numbers (p08 Growth C, "today" 5 Dec 2026), for the
// /dev/growth gallery and the design check. Never the dev seed, never real data.
import type { AthleteView, HistoryRow } from '../domain/athlete';
import { buildGrowthData, type GrowthData } from '../domain/growthData';

const TODAY = '2026-12-05';

const athlete = (name: string, birthYear: number, birthMonth: number, gender: 'Male' | 'Female' = 'Female'): AthleteView =>
  ({ id: `${name.toLowerCase()}-demo`, name, colour: 'green', age: null, gender, plays: [], birthYear, birthMonth });

const h = (measuredOn: string, value: string, source: 'Home' | 'Coach' = 'Home'): HistoryRow =>
  ({ measure: 'height', value, notation: null, measuredOn, source, createdAt: `${measuredOn}T10:00:00Z` });

const build = (who: AthleteView, history: HistoryRow[], heightAt18: number | null, today = TODAY): GrowthData =>
  buildGrowthData({
    athleteId: who.id, athlete: who, latest: {}, history, remeasureAfterDays: 90, today,
    metrics: { height_at_18: heightAt18, bmi: 16.7, bmi_at_18: 20.6 },
  })!;

const AVA = athlete('Ava', 2017, 1);
const AVA_H = [h('2026-02-07', '131.9'), h('2026-06-06', '133.8'), h('2026-09-05', '135.2')];

export type DemoState = { key: string; title: string; data: GrowthData; overlay: boolean; empty?: boolean };

export const DEMO_STATES: DemoState[] = [
  { key: 'history', title: 'Three heights this year (desktop 1, phone 1)', data: build(AVA, AVA_H, 163), overlay: true },
  { key: 'one', title: 'One date only (desktop 2)', data: build(AVA, AVA_H.slice(2), 163), overlay: true },
  { key: 'one-not-due', title: 'One height, not due yet: the measure-again date', data: build(athlete('Mia', 2015, 8), [h('2026-09-12', '148')], 165.4), overlay: false },
  { key: 'none', title: 'No height yet', data: build(AVA, [], null), overlay: false, empty: true },
  { key: 'coach', title: 'A coach-measured height and a height today', data: build(AVA, [...AVA_H.slice(0, 2), h('2026-09-05', '135.2', 'Coach'), h('2026-12-05', '136.4')], 163), overlay: false },
  { key: 'week', title: 'Two heights a week apart', data: build(AVA, [h('2026-08-29', '135.0'), h('2026-09-05', '135.2')], 163), overlay: false },
  { key: 'teen', title: 'Close to 18 (17 y 6 m): the path is short', data: build(athlete('Leo', 2009, 4, 'Male'), [h('2025-12-01', '176.2'), h('2026-10-20', '177.0')], 177.6), overlay: false },
  { key: 'adult', title: 'Adult: measured points only', data: build(athlete('Leo', 2008, 3, 'Male'), [h('2025-11-01', '177.4'), h('2026-11-01', '178.1')], 178.5), overlay: false },
];
