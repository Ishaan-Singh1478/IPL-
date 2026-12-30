import {
  computeInitialMatchState,
  simulateRestOfMatch,
  PITCH_TYPES,
  BATTING_APPROACHES,
  BOWLING_APPROACHES,
} from './simulator.js';

function mkTeam(code, batRating, bowlRating, fieldRating) {
  const players = Array.from({ length: 11 }, (_, i) => ({
    id: code === 'HI' ? i + 1 : i + 101,
    name: `${code}_P${i + 1}`,
    role: i === 0 ? 'WK' : i < 5 ? 'BAT' : i < 7 ? 'AR' : 'BOWL',
    overseas: i < 3,
    bat: i < 7 ? batRating : Math.max(15, batRating - 55),
    bowl: i >= 5 ? bowlRating : 15,
    field: fieldRating,
    bowlingStyle: i % 2 === 0 ? 'PACE' : 'SPIN',
  }));
  const lineup = {
    playingXi: players.map((p) => p.id),
    battingOrder: players.map((p) => p.id),
    captainId: players[0].id,
    wicketkeeperId: players[0].id,
    impactPlayerId: null,
    battingTactics: Object.fromEntries(players.map((p) => [p.id, 'Balanced'])),
    bowlingTactics: Object.fromEntries(players.map((p) => [p.id, 'Balanced'])),
    bowlingPlan: {},
  };
  return { team: { code, name: code }, players, lineup };
}

console.log('=== IPL Universe Cricket Engine Verification ===');
console.log('Batting approaches:', BATTING_APPROACHES);
console.log('Bowling approaches:', BOWLING_APPROACHES);
console.log('Pitch types:', PITCH_TYPES);

// 1. Verify realistic scoring across all 4 pitch types
for (const pitch of PITCH_TYPES) {
  let runsSum = 0;
  let wktsSum = 0;
  const N = 20;
  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    const a = mkTeam('HI', 85, 84, 80);
    const b = mkTeam('LO', 85, 84, 80);
    b.team.code = 'EQ';
    const state = computeInitialMatchState({
      matchId: i,
      homeTeam: a.team,
      awayTeam: b.team,
      homePlayers: a.players,
      awayPlayers: b.players,
      homeLineup: a.lineup,
      awayLineup: b.lineup,
      pitchType: pitch,
      weather: { temperature: 30, humidity: 55, wind: 12, cloudCover: 35, dew: 0.45 },
      toss: { winnerCode: 'HI', decision: 'bat' },
    });
    simulateRestOfMatch(state);
    runsSum += state.innings1.runs;
    wktsSum += state.innings1.wickets;
    if (state.innings1.runs < 0 || state.innings1.wickets > 10) {
      throw new Error('Invalid state invariant!');
    }
  }
  const dt = (performance.now() - t0).toFixed(1);
  console.log(`Pitch ${pitch.padEnd(11)} | Avg 1st inn: ${(runsSum / N).toFixed(1)}/${(wktsSum / N).toFixed(1)} | ${N} matches in ${dt}ms`);
}

// 2. Verify skill advantage (90 vs 72)
let hiWins = 0;
const M = 40;
for (let i = 0; i < M; i++) {
  const hi = mkTeam('HI', 90, 90, 86);
  const lo = mkTeam('LO', 72, 72, 72);
  const state = computeInitialMatchState({
    matchId: 100 + i,
    homeTeam: hi.team,
    awayTeam: lo.team,
    homePlayers: hi.players,
    awayPlayers: lo.players,
    homeLineup: hi.lineup,
    awayLineup: lo.lineup,
    pitchType: 'Flat',
    weather: { temperature: 30, humidity: 50, wind: 12, cloudCover: 25, dew: 0.4 },
    toss: { winnerCode: i % 2 === 0 ? 'HI' : 'LO', decision: 'bat' },
  });
  simulateRestOfMatch(state);
  if (state.winnerCode === 'HI') hiWins++;
}
console.log(`Skill test (90 vs 72): Higher-rated team won ${hiWins}/${M} (${((hiWins / M) * 100).toFixed(1)}%)`);
if (hiWins <= M * 0.6) {
  throw new Error('Expected stronger team to win clearly more than 60%!');
}
console.log('ALL ENGINE INVARIANTS PASSED!');
