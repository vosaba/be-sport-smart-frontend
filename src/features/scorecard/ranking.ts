// The one place the scorecard imports B4's ranking helpers from. While B4's src/domain/sports/ranking.ts is built in
// parallel this points at a local stand-in; at merge change the line below to:
//   export { topSports } from '../../domain/sports/ranking';
export { topSports } from './__stand-ins__/ranking';
