// IPL Universe — Probability-Based Delivery-by-Delivery Cricket Simulation Engine
// Strictly enforces:
//   - Batting approaches: EXACTLY 3 ('Defensive', 'Balanced', 'Aggressive')
//   - Bowling approaches: EXACTLY 3 ('Defensive', 'Balanced', 'Attacking')
//   - Pitch types:        EXACTLY 4 ('Flat', 'Green', 'Dry', 'Hard Wicket')

import { generateCommentary } from './commentary.js';

export const BATTING_APPROACHES = ['Defensive', 'Balanced', 'Aggressive'];
export const BOWLING_APPROACHES = ['Defensive', 'Balanced', 'Attacking'];
export const PITCH_TYPES = ['Flat', 'Green', 'Dry', 'Hard Wicket'];

export const BATTING_MODS = {
  Defensive:  { dot: 1.38, single: 1.15, double: 0.90, four: 0.56, six: 0.34, wicket: 0.62, runOut: 0.75 },
  Balanced:   { dot: 1.00, single: 1.00, double: 1.00, four: 1.00, six: 1.00, wicket: 1.00, runOut: 1.00 },
  Aggressive: { dot: 0.78, single: 0.85, double: 1.05, four: 1.44, six: 1.88, wicket: 1.50, runOut: 1.28 },
};

export const BOWLING_MODS = {
  Defensive: { dot: 1.05, single: 1.18, double: 1.10, four: 0.78, six: 0.72, wicket: 0.76, wide: 1.18 },
  Balanced:  { dot: 1.00, single: 1.00, double: 1.00, four: 1.00, six: 1.00, wicket: 1.00, wide: 1.00 },
  Attacking: { dot: 1.14, single: 0.86, double: 0.94, four: 1.22, six: 1.24, wicket: 1.36, wide: 1.15 },
};

export const PITCH_MODS = {
  Flat:          { paceWkt: 0.84, spinWkt: 0.82, boundary: 1.20, six: 1.22, dot: 0.82 },
  Green:         { paceWkt: 1.24, spinWkt: 0.88, boundary: 0.92, six: 0.88, dot: 1.10 },
  Dry:           { paceWkt: 0.92, spinWkt: 1.26, boundary: 0.94, six: 0.88, dot: 1.07 },
  'Hard Wicket': { paceWkt: 1.12, spinWkt: 0.90, boundary: 1.14, six: 1.18, dot: 0.94 },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function oversString(legalBalls) {
  const o = Math.floor(legalBalls / 6);
  const b = legalBalls % 6;
  return `${o}.${b}`;
}

export function maxOversPerBowler(totalOvers) {
  return Math.max(1, Math.ceil(totalOvers / 5));
}

// DLS-inspired par-score target adjuster for rain-reduced matches
export function calculateDlsTarget(firstInningsScore, origOvers, revisedOvers, wicketsLostFirst = 0) {
  if (revisedOvers >= origOvers) return firstInningsScore + 1;
  // Smooth T20 resource curve calibrated to DLS proportions
  const res = (ov) => {
    const frac = Math.max(0.1, Math.min(1, ov / 20));
    return Math.pow(frac, 0.72);
  };
  const r1 = res(origOvers);
  const r2 = res(revisedOvers);
  const scaled = Math.round(firstInningsScore * (r2 / r1) * (1 - wicketsLostFirst * 0.005));
  return Math.max(20, scaled + 1);
}

export function computeInitialMatchState({
  matchId,
  homeTeam,
  awayTeam,
  homePlayers,
  awayPlayers,
  homeLineup,
  awayLineup,
  pitchType,
  weather,
  scheduledOvers = 20,
  toss,
}) {
  const validPitch = PITCH_TYPES.includes(pitchType) ? pitchType : 'Flat';
  const effectiveOvers = weather?.rainReducedOvers && weather.rainReducedOvers < scheduledOvers
    ? Math.max(5, Math.min(scheduledOvers, weather.rainReducedOvers))
    : scheduledOvers;

  const battingFirstCode = toss.decision === 'bat' ? toss.winnerCode : (toss.winnerCode === homeTeam.code ? awayTeam.code : homeTeam.code);
  const bowlingFirstCode = battingFirstCode === homeTeam.code ? awayTeam.code : homeTeam.code;

  const createInnings = (battingCode, bowlingCode, target = null, inningsNo = 1) => {
    const batLineup = battingCode === homeTeam.code ? homeLineup : awayLineup;
    const bowlLineup = bowlingCode === homeTeam.code ? homeLineup : awayLineup;
    const batAll = battingCode === homeTeam.code ? homePlayers : awayPlayers;
    const bowlAll = bowlingCode === homeTeam.code ? homePlayers : awayPlayers;

    const batXi = (batLineup.battingOrder || batLineup.playingXi)
      .map((id) => batAll.find((p) => p.id === id))
      .filter(Boolean);
    const bowlXi = bowlLineup.playingXi
      .map((id) => bowlAll.find((p) => p.id === id))
      .filter(Boolean);

    const batTactics = {};
    for (const p of batXi) {
      const t = batLineup.battingTactics?.[p.id];
      batTactics[p.id] = BATTING_APPROACHES.includes(t) ? t : 'Balanced';
    }
    const bowlTactics = {};
    for (const p of bowlXi) {
      const t = bowlLineup.bowlingTactics?.[p.id];
      bowlTactics[p.id] = BOWLING_APPROACHES.includes(t) ? t : 'Balanced';
    }

    const battingCard = batXi.map((p, idx) => ({
      playerId: p.id,
      name: p.name,
      role: p.role,
      overseas: Boolean(p.overseas),
      batRating: p.bat,
      bowlRating: p.bowl,
      fieldRating: p.field,
      bowlingStyle: p.bowlingStyle,
      order: idx + 1,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
      dismissal: idx < 2 ? 'not out' : '',
      bowlerName: null,
      fielderName: null,
      dismissalType: null,
      didBat: idx < 2,
      form: 0.94 + Math.random() * 0.14,
    }));

    const bowlingCard = bowlXi.map((p) => ({
      playerId: p.id,
      name: p.name,
      role: p.role,
      overseas: Boolean(p.overseas),
      bowlRating: p.bowl,
      bowlingStyle: p.bowlingStyle,
      legalBalls: 0,
      maidens: 0,
      runs: 0,
      wickets: 0,
      wides: 0,
      noBalls: 0,
      dots: 0,
      form: 0.94 + Math.random() * 0.14,
    }));

    // Choose initial opening bowler (highest BOWL rating, preferring pace for over 1 unless Dry pitch)
    const eligibleOpeners = bowlXi.slice().sort((a, b) => {
      const aBoost = validPitch === 'Dry' && a.bowlingStyle === 'SPIN' ? 4 : validPitch !== 'Dry' && a.bowlingStyle === 'PACE' ? 4 : 0;
      const bBoost = validPitch === 'Dry' && b.bowlingStyle === 'SPIN' ? 4 : validPitch !== 'Dry' && b.bowlingStyle === 'PACE' ? 4 : 0;
      return (b.bowl + bBoost) - (a.bowl + aBoost);
    });
    const openerId = eligibleOpeners[0]?.id || bowlXi[0]?.id;

    return {
      inningsNo,
      battingCode,
      bowlingCode,
      totalOvers: effectiveOvers,
      target,
      runs: 0,
      wickets: 0,
      legalBalls: 0,
      extras: { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 },
      strikerIdx: 0,
      nonStrikerIdx: 1,
      nextBatterIdx: 2,
      currentBowlerId: openerId,
      lastBowlerId: null,
      currentBowlingApproach: bowlTactics[openerId] || 'Balanced',
      currentOverRuns: 0,
      currentOverWickets: 0,
      currentOverBalls: [],
      overHistory: [], // { overNo, runs, wickets, balls, cumulativeRuns, bowlerName }
      phaseStats: {
        POWERPLAY: { runs: 0, wickets: 0, balls: 0 },
        MIDDLE: { runs: 0, wickets: 0, balls: 0 },
        DEATH: { runs: 0, wickets: 0, balls: 0 },
      },
      fallOfWickets: [],
      partnerships: [
        {
          wicketNo: 0,
          batter1: battingCard[0]?.name || '',
          batter2: battingCard[1]?.name || '',
          runs: 0,
          balls: 0,
        },
      ],
      battingCard,
      bowlingCard,
      batTactics,
      bowlTactics,
      bowlingPlan: bowlLineup.bowlingPlan || {},
      wkId: bowlLineup.wicketkeeperId || bowlXi.find((p) => p.role === 'WK')?.id || bowlXi[0]?.id,
      impactUsedBat: false,
      impactUsedBowl: false,
      batImpactId: batLineup.impactPlayerId || null,
      bowlImpactId: bowlLineup.impactPlayerId || null,
      freeHit: false,
      streakDots: 0,
      recentBoundary: false,
      completed: false,
      awaitingOverTactics: false,
      pendingTactics: null,
      recentDeliveries: [],
      winProbHome: 50,
    };
  };

  const inn1 = createInnings(battingFirstCode, bowlingFirstCode, null, 1);

  return {
    matchId,
    homeCode: homeTeam.code,
    awayCode: awayTeam.code,
    homeName: homeTeam.name,
    awayName: awayTeam.name,
    pitchType: validPitch,
    weather: {
      temperature: weather?.temperature ?? 31,
      humidity: weather?.humidity ?? 55,
      wind: weather?.wind ?? 13,
      cloudCover: weather?.cloudCover ?? 25,
      rain: Boolean(weather?.rain),
      rainReducedOvers: weather?.rainReducedOvers ?? null,
      dew: weather?.dew ?? 0.45,
    },
    scheduledOvers,
    effectiveOvers,
    toss,
    currentInningsNo: 1,
    innings1: inn1,
    innings2: null,
    homeLineup,
    awayLineup,
    homePlayersMeta: Object.fromEntries(homePlayers.map((p) => [p.id, p])),
    awayPlayersMeta: Object.fromEntries(awayPlayers.map((p) => [p.id, p])),
    seed: Math.floor(Math.random() * 2147483647),
    ballCounter: 0,
    status: 'LIVE',
    resultSummary: null,
    winnerCode: null,
    marginText: null,
    potm: null,
  };
}

export function getActiveInnings(state) {
  return state.currentInningsNo === 2 && state.innings2 ? state.innings2 : state.innings1;
}

export function getPhase(overNo, totalOvers) {
  const ppEnd = Math.max(2, Math.round(totalOvers * 0.3));
  const deathStart = Math.max(ppEnd + 1, Math.round(totalOvers * 0.75));
  if (overNo <= ppEnd) return 'POWERPLAY';
  if (overNo > deathStart) return 'DEATH';
  return 'MIDDLE';
}

export function getEligibleBowlers(inn) {
  const maxBalls = maxOversPerBowler(inn.totalOvers) * 6;
  return inn.bowlingCard
    .filter((b) => b.legalBalls < maxBalls && b.playerId !== inn.lastBowlerId)
    .sort((a, b) => b.bowlRating - a.bowlRating);
}

function chooseAutoNextBowler(inn, pitchType) {
  const eligible = getEligibleBowlers(inn);
  if (!eligible.length) {
    // Fallback if somehow constrained (e.g., short reduced overs): anyone under max
    const maxBalls = maxOversPerBowler(inn.totalOvers) * 6;
    const any = inn.bowlingCard.filter((b) => b.legalBalls < maxBalls);
    return any[0]?.playerId || inn.bowlingCard[0]?.playerId;
  }
  const overNo = Math.floor(inn.legalBalls / 6) + 1;
  const phase = getPhase(overNo, inn.totalOvers);
  const scored = eligible.map((b) => {
    let s = b.bowlRating;
    if (b.bowlRating >= 75) s += 8;
    else if (b.bowlRating >= 60) s += 3;
    else s -= 25;
    if (inn.bowlingPlan?.[b.playerId] === phase) s += 10;
    if (phase === 'POWERPLAY' && b.bowlingStyle === 'PACE' && pitchType !== 'Dry') s += 4;
    if (phase === 'MIDDLE' && b.bowlingStyle === 'SPIN') s += 5;
    if (pitchType === 'Dry' && b.bowlingStyle === 'SPIN') s += 6;
    if (phase === 'DEATH' && b.bowlingStyle === 'PACE') s += 4;
    // Slight preference to bowlers with more quota remaining
    const maxBalls = maxOversPerBowler(inn.totalOvers) * 6;
    s += (maxBalls - b.legalBalls) * 0.25;
    return { id: b.playerId, score: s };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].id;
}

function weightedPick(weights, rng) {
  let total = 0;
  for (const [, w] of weights) total += Math.max(0, w);
  let r = rng() * total;
  for (const [key, w] of weights) {
    r -= Math.max(0, w);
    if (r <= 0) return key;
  }
  return weights[0][0];
}

function estimateHomeWinProb(state) {
  const inn = getActiveInnings(state);
  const isHomeBat = inn.battingCode === state.homeCode;
  let batProb = 50;
  const ballsLeft = inn.totalOvers * 6 - inn.legalBalls;
  const wicketsLeft = 10 - inn.wickets;

  if (inn.completed && state.currentInningsNo === 2) {
    if (inn.runs >= inn.target) batProb = 100;
    else if (inn.runs === inn.target - 1) batProb = 50;
    else batProb = 0;
  } else if (state.currentInningsNo === 1) {
    const crr = inn.legalBalls > 0 ? (inn.runs * 6) / inn.legalBalls : 8.4;
    const projected = crr * inn.totalOvers * (0.85 + wicketsLeft * 0.025);
    const par = state.pitchType === 'Flat' ? 186 : state.pitchType === 'Hard Wicket' ? 178 : 166;
    batProb = 50 + (projected - par) * 0.72;
  } else {
    const need = inn.target - inn.runs;
    if (need <= 0) batProb = 100;
    else if (wicketsLeft <= 0 || ballsLeft <= 0) batProb = 0;
    else {
      const rrr = (need * 6) / Math.max(1, ballsLeft);
      const resourceFactor = (wicketsLeft / 10) * 1.15;
      batProb = 50 + (8.6 - rrr) * 9.5 + (wicketsLeft - 5) * 4.2 + (resourceFactor - 0.65) * 12;
      if (need <= 12 && ballsLeft >= 6 && wicketsLeft >= 2) batProb = Math.max(batProb, 82);
    }
  }
  batProb = Math.max(2, Math.min(98, batProb));
  return Math.round(isHomeBat ? batProb : 100 - batProb);
}

function buildSecondInnings(state) {
  const inn1 = state.innings1;
  const battingCode = inn1.bowlingCode;
  const bowlingCode = inn1.battingCode;
  const target = state.weather?.rainReducedOvers && state.weather.rainReducedOvers < state.scheduledOvers
    ? calculateDlsTarget(inn1.runs, state.effectiveOvers, state.effectiveOvers, inn1.wickets)
    : inn1.runs + 1;

  const batLineup = battingCode === state.homeCode ? state.homeLineup : state.awayLineup;
  const bowlLineup = bowlingCode === state.homeCode ? state.homeLineup : state.awayLineup;
  const batMeta = battingCode === state.homeCode ? state.homePlayersMeta : state.awayPlayersMeta;
  const bowlMeta = bowlingCode === state.homeCode ? state.homePlayersMeta : state.awayPlayersMeta;

  const batXi = (batLineup.battingOrder || batLineup.playingXi).map((id) => batMeta[id]).filter(Boolean);
  const bowlXi = bowlLineup.playingXi.map((id) => bowlMeta[id]).filter(Boolean);

  const batTactics = {};
  for (const p of batXi) {
    const t = batLineup.battingTactics?.[p.id];
    batTactics[p.id] = BATTING_APPROACHES.includes(t) ? t : 'Balanced';
  }
  const bowlTactics = {};
  for (const p of bowlXi) {
    const t = bowlLineup.bowlingTactics?.[p.id];
    bowlTactics[p.id] = BOWLING_APPROACHES.includes(t) ? t : 'Balanced';
  }

  const battingCard = batXi.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    role: p.role,
    overseas: Boolean(p.overseas),
    batRating: p.bat,
    bowlRating: p.bowl,
    fieldRating: p.field,
    bowlingStyle: p.bowlingStyle,
    order: idx + 1,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    out: false,
    dismissal: idx < 2 ? 'not out' : '',
    bowlerName: null,
    fielderName: null,
    dismissalType: null,
    didBat: idx < 2,
    form: 0.94 + Math.random() * 0.14,
  }));

  const bowlingCard = bowlXi.map((p) => ({
    playerId: p.id,
    name: p.name,
    role: p.role,
    overseas: Boolean(p.overseas),
    bowlRating: p.bowl,
    bowlingStyle: p.bowlingStyle,
    legalBalls: 0,
    maidens: 0,
    runs: 0,
    wickets: 0,
    wides: 0,
    noBalls: 0,
    dots: 0,
    form: 0.94 + Math.random() * 0.14,
  }));

  const openers = bowlXi.slice().sort((a, b) => {
    const aBoost = state.pitchType === 'Dry' && a.bowlingStyle === 'SPIN' ? 4 : state.pitchType !== 'Dry' && a.bowlingStyle === 'PACE' ? 4 : 0;
    const bBoost = state.pitchType === 'Dry' && b.bowlingStyle === 'SPIN' ? 4 : state.pitchType !== 'Dry' && b.bowlingStyle === 'PACE' ? 4 : 0;
    return (b.bowl + bBoost) - (a.bowl + aBoost);
  });
  const openerId = openers[0]?.id || bowlXi[0]?.id;

  return {
    inningsNo: 2,
    battingCode,
    bowlingCode,
    totalOvers: state.effectiveOvers,
    target,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 },
    strikerIdx: 0,
    nonStrikerIdx: 1,
    nextBatterIdx: 2,
    currentBowlerId: openerId,
    lastBowlerId: null,
    currentBowlingApproach: bowlTactics[openerId] || 'Balanced',
    currentOverRuns: 0,
    currentOverWickets: 0,
    currentOverBalls: [],
    overHistory: [],
    phaseStats: {
      POWERPLAY: { runs: 0, wickets: 0, balls: 0 },
      MIDDLE: { runs: 0, wickets: 0, balls: 0 },
      DEATH: { runs: 0, wickets: 0, balls: 0 },
    },
    fallOfWickets: [],
    partnerships: [
      {
        wicketNo: 0,
        batter1: battingCard[0]?.name || '',
        batter2: battingCard[1]?.name || '',
        runs: 0,
        balls: 0,
      },
    ],
    battingCard,
    bowlingCard,
    batTactics,
    bowlTactics,
    bowlingPlan: bowlLineup.bowlingPlan || {},
    wkId: bowlLineup.wicketkeeperId || bowlXi.find((p) => p.role === 'WK')?.id || bowlXi[0]?.id,
    impactUsedBat: false,
    impactUsedBowl: false,
    batImpactId: batLineup.impactPlayerId || null,
    bowlImpactId: bowlLineup.impactPlayerId || null,
    freeHit: false,
    streakDots: 0,
    recentBoundary: false,
    completed: false,
    awaitingOverTactics: false,
    pendingTactics: null,
    recentDeliveries: [],
    winProbHome: estimateHomeWinProb(state),
  };
}

export function startSecondInnings(state) {
  if (!state.innings2) {
    state.innings2 = buildSecondInnings(state);
  }
  state.currentInningsNo = 2;
  state.status = 'LIVE';
  state.innings2.winProbHome = estimateHomeWinProb(state);
  return state;
}

export function computePotm(state) {
  const candidates = new Map();
  const add = (id, name, team, pts) => {
    const prev = candidates.get(id) || { playerId: id, name, teamCode: team, points: 0, batLine: '', bowlLine: '' };
    prev.points += pts;
    candidates.set(id, prev);
  };

  for (const inn of [state.innings1, state.innings2].filter(Boolean)) {
    const batWinBonus = inn.battingCode === state.winnerCode ? 12 : 0;
    const bowlWinBonus = inn.bowlingCode === state.winnerCode ? 12 : 0;
    for (const b of inn.battingCard) {
      if (!b.didBat && b.runs === 0) continue;
      const srBonus = b.balls >= 12 ? ((b.runs * 100) / b.balls - 125) * 0.25 : 0;
      const pts = b.runs * 1.0 + b.fours * 1.0 + b.sixes * 2.0 + srBonus + (b.runs >= 50 ? 10 : 0) + (b.runs >= 100 ? 18 : 0) + (b.runs > 0 ? batWinBonus : 0);
      add(b.playerId, b.name, inn.battingCode, pts);
      const entry = candidates.get(b.playerId);
      entry.batLine = `${b.runs}${b.out ? '' : '*'} (${b.balls})`;
    }
    for (const bo of inn.bowlingCard) {
      if (bo.legalBalls === 0) continue;
      const econ = bo.runs / (bo.legalBalls / 6);
      const econBonus = bo.legalBalls >= 12 ? (8.5 - econ) * 4.2 : 0;
      const pts = bo.wickets * 24 + bo.maidens * 10 + econBonus + (bo.wickets >= 3 ? 12 : 0) + (bo.wickets >= 5 ? 20 : 0) + bowlWinBonus;
      add(bo.playerId, bo.name, inn.bowlingCode, pts);
      const entry = candidates.get(bo.playerId);
      entry.bowlLine = `${bo.wickets}/${bo.runs} (${oversString(bo.legalBalls)})`;
    }
  }

  const ranked = Array.from(candidates.values()).sort((a, b) => b.points - a.points);
  const top = ranked[0];
  if (!top) return null;
  return {
    playerId: top.playerId,
    name: top.name,
    teamCode: top.teamCode,
    points: Math.round(top.points * 10) / 10,
    summary: [top.batLine, top.bowlLine].filter(Boolean).join(' & '),
  };
}

export function finalizeMatch(state) {
  const inn1 = state.innings1;
  const inn2 = state.innings2;
  if (!inn1 || !inn2) return state;

  if (inn2.runs >= inn2.target) {
    const wktsLeft = 10 - inn2.wickets;
    state.winnerCode = inn2.battingCode;
    state.marginText = `${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'}`;
    const ballsRem = inn2.totalOvers * 6 - inn2.legalBalls;
    state.resultSummary = `${inn2.battingCode} won by ${wktsLeft} wicket${wktsLeft === 1 ? '' : 's'} (${ballsRem} balls left)`;
  } else if (inn2.runs === inn1.runs) {
    // Super-clean tiebreak record (could add super over later)
    state.winnerCode = 'TIE';
    state.marginText = 'Match Tied';
    state.resultSummary = `Match tied between ${inn1.battingCode} and ${inn2.battingCode}!`;
  } else {
    const runDiff = inn1.runs - inn2.runs;
    state.winnerCode = inn1.battingCode;
    state.marginText = `${runDiff} run${runDiff === 1 ? '' : 's'}`;
    state.resultSummary = `${inn1.battingCode} won by ${runDiff} run${runDiff === 1 ? '' : 's'}`;
  }
  state.status = 'COMPLETED';
  state.potm = computePotm(state);
  inn2.winProbHome = estimateHomeWinProb(state);
  return state;
}

export function applyTeamTactics(state, teamCode, payload, { immediate = false } = {}) {
  const inn = getActiveInnings(state);
  if (inn.completed) throw new Error('Innings is already completed.');

  const isBatting = inn.battingCode === teamCode;
  const isBowling = inn.bowlingCode === teamCode;
  if (!isBatting && !isBowling) throw new Error(`${teamCode} is not currently playing in this match.`);

  const applyNow = immediate || inn.awaitingOverTactics || inn.legalBalls % 6 === 0;

  if (payload.battingTactics && isBatting) {
    const sanitized = {};
    for (const [pid, approach] of Object.entries(payload.battingTactics)) {
      if (BATTING_APPROACHES.includes(approach)) sanitized[pid] = approach;
    }
    if (applyNow) {
      inn.batTactics = { ...inn.batTactics, ...sanitized };
    } else {
      inn.pendingTactics = inn.pendingTactics || {};
      inn.pendingTactics.batTactics = { ...(inn.pendingTactics.batTactics || {}), ...sanitized };
    }
  }

  if (payload.bowlingApproach && isBowling) {
    if (!BOWLING_APPROACHES.includes(payload.bowlingApproach)) {
      throw new Error(`Invalid bowling approach. Must be one of: ${BOWLING_APPROACHES.join(', ')}`);
    }
    if (applyNow) {
      inn.currentBowlingApproach = payload.bowlingApproach;
      inn.bowlTactics[inn.currentBowlerId] = payload.bowlingApproach;
    } else {
      inn.pendingTactics = inn.pendingTactics || {};
      inn.pendingTactics.bowlingApproach = payload.bowlingApproach;
    }
  }

  if (payload.nextBowlerId && isBowling) {
    const nextId = Number(payload.nextBowlerId);
    const bowler = inn.bowlingCard.find((b) => b.playerId === nextId);
    if (!bowler) throw new Error('Selected bowler is not in the Playing XI.');
    const maxBalls = maxOversPerBowler(inn.totalOvers) * 6;
    if (bowler.legalBalls >= maxBalls) {
      throw new Error(`${bowler.name} has already bowled the maximum ${maxOversPerBowler(inn.totalOvers)} overs.`);
    }
    if (inn.lastBowlerId === nextId && applyNow) {
      throw new Error(`${bowler.name} cannot bowl two consecutive overs.`);
    }
    if (applyNow) {
      inn.currentBowlerId = nextId;
      if (payload.bowlingApproach && BOWLING_APPROACHES.includes(payload.bowlingApproach)) {
        inn.currentBowlingApproach = payload.bowlingApproach;
        inn.bowlTactics[nextId] = payload.bowlingApproach;
      } else {
        inn.currentBowlingApproach = inn.bowlTactics[nextId] || 'Balanced';
      }
    } else {
      inn.pendingTactics = inn.pendingTactics || {};
      inn.pendingTactics.nextBowlerId = nextId;
    }
  }

  if (payload.bowlingTactics && isBowling) {
    for (const [pid, approach] of Object.entries(payload.bowlingTactics)) {
      if (BOWLING_APPROACHES.includes(approach)) {
        inn.bowlTactics[pid] = approach;
      }
    }
  }

  if (payload.bowlingPlan && isBowling) {
    inn.bowlingPlan = { ...inn.bowlingPlan, ...payload.bowlingPlan };
  }

  return { appliedImmediately: applyNow, pending: !applyNow };
}

export function simulateSingleBall(state, { autoContinueOver = true } = {}) {
  if (state.status === 'COMPLETED') return { delivery: null, state, overCompleted: false, inningsCompleted: false };
  if (state.status === 'INNINGS_BREAK') return { delivery: null, state, overCompleted: false, inningsCompleted: true };

  const inn = getActiveInnings(state);
  if (inn.completed) return { delivery: null, state, overCompleted: false, inningsCompleted: true };

  // If awaiting over tactics and autoContinueOver is true, clear pause & pick bowler if needed
  if (inn.awaitingOverTactics) {
    if (!autoContinueOver) {
      return { delivery: null, state, overCompleted: false, awaitingOverTactics: true };
    }
    inn.awaitingOverTactics = false;
  }

  state.ballCounter += 1;
  const rng = mulberry32((state.seed + Math.imul(state.ballCounter, 2654435761)) >>> 0);

  const overNo = Math.floor(inn.legalBalls / 6) + 1;
  const phase = getPhase(overNo, inn.totalOvers);
  const striker = inn.battingCard[inn.strikerIdx];
  const nonStriker = inn.battingCard[inn.nonStrikerIdx];
  let bowler = inn.bowlingCard.find((b) => b.playerId === inn.currentBowlerId);
  if (!bowler) {
    inn.currentBowlerId = chooseAutoNextBowler(inn, state.pitchType);
    bowler = inn.bowlingCard.find((b) => b.playerId === inn.currentBowlerId);
  }

  const batApproach = inn.batTactics[striker.playerId] || 'Balanced';
  const bowlApproach = inn.currentBowlingApproach || inn.bowlTactics[bowler.playerId] || 'Balanced';
  const bMod = BATTING_MODS[batApproach] || BATTING_MODS.Balanced;
  const boMod = BOWLING_MODS[bowlApproach] || BOWLING_MODS.Balanced;
  const pMod = PITCH_MODS[state.pitchType] || PITCH_MODS.Flat;
  const isSpin = bowler.bowlingStyle === 'SPIN';

  // Compute average fielding rating & WK rating
  const avgField = inn.bowlingCard.reduce((s, x) => {
    const meta = (inn.bowlingCode === state.homeCode ? state.homePlayersMeta : state.awayPlayersMeta)[x.playerId];
    return s + (meta?.field ?? 75);
  }, 0) / Math.max(1, inn.bowlingCard.length);
  const wkMeta = (inn.bowlingCode === state.homeCode ? state.homePlayersMeta : state.awayPlayersMeta)[inn.wkId];
  const wkField = wkMeta?.field ?? 80;

  // Skill differential: realistic scaling so 90+ batters & bowlers shine clearly without guarantees!
  const batEff = striker.batRating * striker.form;
  const bowlEff = bowler.bowlRating * bowler.form;
  const skillDelta = (batEff - bowlEff) / 100; // typically -0.7 to +0.7

  // Weather modifiers
  const w = state.weather || {};
  const swingBoost = !isSpin ? ((w.cloudCover || 25) / 100) * 0.14 + ((w.humidity || 55) / 100) * 0.08 : 0;
  const dewPenalty = inn.inningsNo === 2 ? (w.dew || 0.45) * 0.18 : 0; // wet ball hurts bowlers in 2nd inn
  const windSixBoost = (w.wind || 12) >= 18 ? 1.06 : 1.0;

  // Phase modifiers calibrated for realistic ~155–195 IPL T20 totals
  const phaseMod =
    phase === 'POWERPLAY'
      ? { dot: 1.06, four: 1.24, six: 0.92, wkt: 0.96 }
      : phase === 'DEATH'
      ? { dot: 0.72, four: 1.26, six: 1.65, wkt: 1.38 }
      : { dot: 1.00, four: 0.88, six: 0.90, wkt: 0.92 };

  // Situation / chase pressure
  const ballsLeft = inn.totalOvers * 6 - inn.legalBalls;
  const rrr = inn.target ? ((inn.target - inn.runs) * 6) / Math.max(1, ballsLeft) : null;
  const pressure = rrr && rrr > 10.5 ? Math.min(1.3, 1 + (rrr - 10.5) * 0.05) : 1.0;
  const collapseCalm = inn.wickets >= 5 && phase !== 'DEATH' ? 0.88 : 1.0;

  // Base T20 delivery weights (sum ~100 before scaling)
  const pitchWkt = isSpin ? pMod.spinWkt : pMod.paceWkt;
  const wDot = 31.5 * bMod.dot * boMod.dot * pMod.dot * phaseMod.dot * Math.max(0.62, 1 - skillDelta * 0.52) * (1 + swingBoost * 0.55) * (1 - dewPenalty * 0.45);
  const w1   = 34.5 * bMod.single * boMod.single * (1 + Math.max(-0.2, skillDelta * 0.14));
  const w2   = 7.4  * bMod.double * boMod.double * (1 - (avgField - 75) * 0.008);
  const w3   = 0.8  * (1 - (avgField - 75) * 0.01);
  const w4   = 11.4 * bMod.four * boMod.four * pMod.boundary * phaseMod.four * collapseCalm * Math.max(0.45, 1 + skillDelta * 0.62) * (1 + dewPenalty * 0.55) * (1 - (avgField - 75) * 0.008);
  const w6   = 5.0  * bMod.six  * boMod.six  * pMod.six      * phaseMod.six  * collapseCalm * windSixBoost * pressure * Math.max(0.35, 1 + skillDelta * 0.72) * (1 + dewPenalty * 0.5);
  let wWkt   = 4.8  * bMod.wicket * boMod.wicket * pitchWkt * phaseMod.wkt * pressure * Math.max(0.48, 1 - skillDelta * 0.78) * (1 + swingBoost * 0.8) * (1 - dewPenalty * 0.35) * (1 + (avgField - 75) * 0.012);
  if (inn.freeHit) wWkt = 0.25; // Only run out possible on a free hit!

  const wWide = 2.6 * boMod.wide * (1 + dewPenalty * 0.65) * Math.max(0.75, 1 - (bowler.bowlRating - 75) * 0.01);
  const wNb   = 0.6 * (1 + dewPenalty * 0.35);
  const wBye  = 0.5 * Math.max(0.6, 1 - (wkField - 75) * 0.02);
  const wLb   = 1.1;

  const outcome = weightedPick([
    ['0', wDot],
    ['1', w1],
    ['2', w2],
    ['3', w3],
    ['4', w4],
    ['6', w6],
    ['W', wWkt],
    ['Wd', wWide],
    ['Nb', wNb],
    ['B', wBye],
    ['Lb', wLb],
  ], rng);

  let runsBatter = 0;
  let extras = 0;
  let extraType = null;
  let isLegal = true;
  let isWicket = false;
  let dismissalType = null;
  let fielderName = null;
  const partnership = inn.partnerships[inn.partnerships.length - 1];

  if (outcome === 'Wd') {
    isLegal = false;
    extras = 1;
    extraType = 'Wd';
    inn.runs += 1;
    inn.extras.total += 1;
    inn.extras.wides += 1;
    inn.currentOverRuns += 1;
    bowler.runs += 1;
    bowler.wides += 1;
    partnership.runs += 1;
  } else if (outcome === 'Nb') {
    isLegal = false;
    extras = 1;
    extraType = 'Nb';
    inn.runs += 1;
    inn.extras.total += 1;
    inn.extras.noBalls += 1;
    inn.currentOverRuns += 1;
    bowler.runs += 1;
    bowler.noBalls += 1;
    partnership.runs += 1;
    inn.freeHit = true;
  } else {
    // Legal delivery!
    inn.legalBalls += 1;
    inn.phaseStats[phase].balls += 1;
    bowler.legalBalls += 1;
    striker.balls += 1;
    partnership.balls += 1;
    const wasFreeHit = inn.freeHit;
    inn.freeHit = false;

    if (outcome === 'B' || outcome === 'Lb') {
      const r = rng() < 0.85 ? 1 : 2;
      extras = r;
      extraType = outcome;
      inn.runs += r;
      inn.extras.total += r;
      if (outcome === 'B') inn.extras.byes += r;
      else inn.extras.legByes += r;
      inn.currentOverRuns += r;
      inn.phaseStats[phase].runs += r;
      partnership.runs += r;
      inn.streakDots = 0;
      inn.recentBoundary = false;
      if (r % 2 === 1) {
        [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];
      }
    } else if (outcome === 'W') {
      isWicket = true;
      inn.wickets += 1;
      inn.currentOverWickets += 1;
      inn.phaseStats[phase].wickets += 1;
      inn.streakDots += 1;
      inn.recentBoundary = false;

      if (wasFreeHit) {
        dismissalType = 'Run out';
      } else {
        const dtWeights = isSpin
          ? [['Caught', 46], ['Bowled', 18], ['LBW', 16], ['Stumped', 12], ['Run out', 5], ['Caught & Bowled', 3]]
          : [['Caught', 54], ['Bowled', 22], ['LBW', 12], ['Run out', 7], ['Caught & Bowled', 4], ['Hit wicket', 1]];
        dismissalType = weightedPick(dtWeights, rng);
      }

      if (dismissalType !== 'Run out') {
        bowler.wickets += 1;
      }
      if (dismissalType === 'Stumped') {
        const wkObj = inn.bowlingCard.find((x) => x.playerId === inn.wkId);
        fielderName = wkObj?.name || 'WK';
      } else if (dismissalType === 'Caught' || dismissalType === 'Run out') {
        const fieldPool = inn.bowlingCard.filter((x) => x.playerId !== bowler.playerId);
        const picked = fieldPool[Math.floor(rng() * fieldPool.length)] || bowler;
        fielderName = picked.name;
      } else if (dismissalType === 'Caught & Bowled') {
        fielderName = bowler.name;
      }

      striker.out = true;
      striker.dismissalType = dismissalType;
      striker.bowlerName = dismissalType === 'Run out' ? null : bowler.name;
      striker.fielderName = fielderName;
      if (dismissalType === 'Bowled') striker.dismissal = `b ${bowler.name}`;
      else if (dismissalType === 'LBW') striker.dismissal = `lbw b ${bowler.name}`;
      else if (dismissalType === 'Caught') striker.dismissal = `c ${fielderName} b ${bowler.name}`;
      else if (dismissalType === 'Caught & Bowled') striker.dismissal = `c & b ${bowler.name}`;
      else if (dismissalType === 'Stumped') striker.dismissal = `st ${fielderName} b ${bowler.name}`;
      else if (dismissalType === 'Run out') striker.dismissal = `run out (${fielderName})`;
      else striker.dismissal = `hit wicket b ${bowler.name}`;

      inn.fallOfWickets.push({
        wicketNo: inn.wickets,
        runs: inn.runs,
        overs: oversString(inn.legalBalls),
        batterName: striker.name,
        dismissal: striker.dismissal,
      });

      bowler.dots += 1;
      // Bring in next batter
      if (inn.wickets < 10 && inn.nextBatterIdx < inn.battingCard.length) {
        const nextBat = inn.battingCard[inn.nextBatterIdx];
        nextBat.didBat = true;
        nextBat.dismissal = 'not out';
        inn.strikerIdx = inn.nextBatterIdx;
        inn.nextBatterIdx += 1;
        inn.partnerships.push({
          wicketNo: inn.wickets,
          batter1: nextBat.name,
          batter2: nonStriker?.name || '',
          runs: 0,
          balls: 0,
        });
      }
    } else {
      runsBatter = Number(outcome);
      striker.runs += runsBatter;
      inn.runs += runsBatter;
      inn.currentOverRuns += runsBatter;
      inn.phaseStats[phase].runs += runsBatter;
      bowler.runs += runsBatter;
      partnership.runs += runsBatter;
      if (runsBatter === 0) {
        bowler.dots += 1;
        inn.streakDots += 1;
        inn.recentBoundary = false;
      } else {
        inn.streakDots = 0;
        if (runsBatter === 4) {
          striker.fours += 1;
          inn.recentBoundary = true;
        } else if (runsBatter === 6) {
          striker.sixes += 1;
          inn.recentBoundary = true;
        } else {
          inn.recentBoundary = false;
        }
      }
      if (runsBatter % 2 === 1) {
        [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];
      }
    }
  }

  const ballInOver = isLegal ? ((inn.legalBalls - 1) % 6) + 1 : inn.legalBalls % 6;
  const displayToken = outcome === 'W' ? 'W' : outcome === 'Wd' ? 'Wd' : outcome === 'Nb' ? 'Nb' : outcome === 'B' ? `${extras}B` : outcome === 'Lb' ? `${extras}Lb` : String(runsBatter);

  const commentText = generateCommentary({
    rng,
    outcome,
    dismissalType,
    fielderName,
    striker,
    bowler,
    pitchType: state.pitchType,
    weather: state.weather,
    phase,
    inningsNo: inn.inningsNo,
    isFreeHit: outcome === 'Nb' || inn.freeHit,
    batterRunsAfter: striker.runs,
    bowlerWicketsAfter: bowler.wickets,
    streakDots: inn.streakDots,
    recentBoundary: inn.recentBoundary,
    rrr,
  });

  const scoreAfter = `${inn.runs}/${inn.wickets}`;
  const delivery = {
    inningsNo: inn.inningsNo,
    overNo,
    ballInOver,
    legalBallNo: inn.legalBalls,
    overLabel: `${Math.floor(Math.max(0, inn.legalBalls - (isLegal ? 1 : 0)) / 6)}.${isLegal ? ballInOver : ballInOver + 1}`,
    strikerId: striker.playerId,
    strikerName: striker.name,
    nonStrikerId: nonStriker?.playerId || null,
    bowlerId: bowler.playerId,
    bowlerName: bowler.name,
    battingApproach: batApproach,
    bowlingApproach: bowlApproach,
    outcome: displayToken,
    runsBatter,
    extras,
    extraType,
    totalRuns: runsBatter + extras,
    isWicket,
    dismissalType,
    fielderName,
    scoreAfter,
    commentary: commentText,
  };

  inn.currentOverBalls.push(displayToken);
  inn.recentDeliveries = [delivery, ...inn.recentDeliveries.slice(0, 17)];

  // Check if target chased in 2nd innings!
  let inningsCompleted = false;
  let overCompleted = false;
  if (inn.inningsNo === 2 && inn.target && inn.runs >= inn.target) {
    inn.completed = true;
    inningsCompleted = true;
  } else if (inn.wickets >= 10) {
    inn.completed = true;
    inningsCompleted = true;
  } else if (isLegal && inn.legalBalls % 6 === 0) {
    // End of over!
    overCompleted = true;
    if (inn.currentOverRuns === 0) bowler.maidens += 1;
    inn.overHistory.push({
      overNo,
      runs: inn.currentOverRuns,
      wickets: inn.currentOverWickets,
      balls: inn.currentOverBalls.slice(),
      cumulativeRuns: inn.runs,
      bowlerName: bowler.name,
    });
    inn.currentOverRuns = 0;
    inn.currentOverWickets = 0;
    inn.currentOverBalls = [];
    inn.lastBowlerId = bowler.playerId;

    // Swap strike at over end
    [inn.strikerIdx, inn.nonStrikerIdx] = [inn.nonStrikerIdx, inn.strikerIdx];

    if (inn.legalBalls >= inn.totalOvers * 6) {
      inn.completed = true;
      inningsCompleted = true;
    } else {
      // Apply queued pending tactics seamlessly at over completion!
      if (inn.pendingTactics) {
        if (inn.pendingTactics.batTactics) {
          inn.batTactics = { ...inn.batTactics, ...inn.pendingTactics.batTactics };
        }
        if (inn.pendingTactics.nextBowlerId) {
          const nb = inn.bowlingCard.find((b) => b.playerId === inn.pendingTactics.nextBowlerId);
          const maxBalls = maxOversPerBowler(inn.totalOvers) * 6;
          if (nb && nb.legalBalls < maxBalls && nb.playerId !== inn.lastBowlerId) {
            inn.currentBowlerId = nb.playerId;
            inn.currentBowlingApproach = inn.bowlTactics[nb.playerId] || 'Balanced';
          } else {
            inn.currentBowlerId = chooseAutoNextBowler(inn, state.pitchType);
            inn.currentBowlingApproach = inn.bowlTactics[inn.currentBowlerId] || 'Balanced';
          }
        } else {
          inn.currentBowlerId = chooseAutoNextBowler(inn, state.pitchType);
          inn.currentBowlingApproach = inn.bowlTactics[inn.currentBowlerId] || 'Balanced';
        }
        if (inn.pendingTactics.bowlingApproach) {
          inn.currentBowlingApproach = inn.pendingTactics.bowlingApproach;
          inn.bowlTactics[inn.currentBowlerId] = inn.pendingTactics.bowlingApproach;
        }
        inn.pendingTactics = null;
      } else {
        inn.currentBowlerId = chooseAutoNextBowler(inn, state.pitchType);
        inn.currentBowlingApproach = inn.bowlTactics[inn.currentBowlerId] || 'Balanced';
      }

      if (!autoContinueOver) {
        inn.awaitingOverTactics = true;
      }
    }
  }

  // Record final partial over if innings finished mid-over
  if (inningsCompleted && inn.currentOverBalls.length > 0) {
    inn.overHistory.push({
      overNo,
      runs: inn.currentOverRuns,
      wickets: inn.currentOverWickets,
      balls: inn.currentOverBalls.slice(),
      cumulativeRuns: inn.runs,
      bowlerName: bowler.name,
    });
    inn.currentOverBalls = [];
  }

  if (inningsCompleted) {
    if (inn.inningsNo === 1) {
      state.status = 'INNINGS_BREAK';
    } else {
      finalizeMatch(state);
    }
  }

  inn.winProbHome = estimateHomeWinProb(state);
  return { delivery, state, overCompleted, inningsCompleted, awaitingOverTactics: inn.awaitingOverTactics };
}

export function simulateFullOver(state) {
  const deliveries = [];
  const inn = getActiveInnings(state);
  if (inn.awaitingOverTactics) inn.awaitingOverTactics = false;
  let guard = 0;
  while (guard < 30 && state.status === 'LIVE') {
    guard++;
    const res = simulateSingleBall(state, { autoContinueOver: false });
    if (res.delivery) deliveries.push(res.delivery);
    if (res.overCompleted || res.inningsCompleted) break;
  }
  return { deliveries, state };
}

export function simulateRestOfMatch(state) {
  const deliveries = [];
  let guard = 0;
  while (guard < 500 && state.status !== 'COMPLETED') {
    guard++;
    if (state.status === 'INNINGS_BREAK') {
      startSecondInnings(state);
      continue;
    }
    const res = simulateSingleBall(state, { autoContinueOver: true });
    if (res.delivery) deliveries.push(res.delivery);
  }
  return { deliveries, state };
}
