// Tournament manager: Fixtures, Exact IPL NRR Points Table, Playoffs & Stats Aggregation

export function generateLeagueFixtures(franchiseCodes, format = 'SINGLE_RR') {
  // Circle method for balanced round-robin scheduling
  const teams = franchiseCodes.slice();
  if (teams.length % 2 === 1) teams.push(null);
  const n = teams.length;
  const rounds = n - 1;
  const firstLeg = [];

  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const t1 = teams[i];
      const t2 = teams[n - 1 - i];
      if (!t1 || !t2) continue;
      // Alternate home/away fairly
      const home = (r + i) % 2 === 0 ? t1 : t2;
      const away = home === t1 ? t2 : t1;
      firstLeg.push({ homeCode: home, awayCode: away });
    }
    // Rotate keeping teams[0] fixed
    const last = teams.pop();
    teams.splice(1, 0, last);
  }

  let fixtures = firstLeg.slice();
  if (format === 'DOUBLE_RR') {
    const secondLeg = firstLeg.map((f) => ({ homeCode: f.awayCode, awayCode: f.homeCode }));
    fixtures = [...firstLeg, ...secondLeg];
  } else if (format === 'IPL_70') {
    // 14 games per team = 70 matches (single RR 45 + 25 reverse fixtures)
    const extra = firstLeg.slice(0, 25).map((f) => ({ homeCode: f.awayCode, awayCode: f.homeCode }));
    fixtures = [...firstLeg, ...extra];
  }

  return fixtures.map((f, idx) => ({ matchNo: idx + 1, stage: 'LEAGUE', ...f }));
}

export function computeStandings(franchises, matches) {
  const table = new Map();
  for (const f of franchises) {
    table.set(f.code, {
      code: f.code,
      name: f.name,
      primaryColor: f.primaryColor,
      accentColor: f.accentColor,
      played: 0,
      won: 0,
      lost: 0,
      tied: 0,
      points: 0,
      runsFor: 0,
      oversFaced: 0,
      runsAgainst: 0,
      oversBowled: 0,
      nrr: 0,
      form: [],
    });
  }

  const leagueCompleted = matches
    .filter((m) => m.stage === 'LEAGUE' && m.status === 'COMPLETED' && m.state)
    .sort((a, b) => (a.matchNo || a.id) - (b.matchNo || b.id));

  for (const m of leagueCompleted) {
    const st = m.state;
    const inn1 = st.innings1;
    const inn2 = st.innings2;
    if (!inn1 || !inn2) continue;

    const t1 = table.get(inn1.battingCode);
    const t2 = table.get(inn2.battingCode);
    if (!t1 || !t2) continue;

    t1.played += 1;
    t2.played += 1;

    // Cricket Law NRR: if bowled out (10 wkts), count full allocated overs!
    const ov1 = inn1.wickets >= 10 ? inn1.totalOvers : inn1.legalBalls / 6;
    const ov2 = inn2.wickets >= 10 ? inn2.totalOvers : inn2.legalBalls / 6;

    t1.runsFor += inn1.runs;
    t1.oversFaced += ov1;
    t1.runsAgainst += inn2.runs;
    t1.oversBowled += ov2;

    t2.runsFor += inn2.runs;
    t2.oversFaced += ov2;
    t2.runsAgainst += inn1.runs;
    t2.oversBowled += ov1;

    if (st.winnerCode === t1.code) {
      t1.won += 1;
      t1.points += 2;
      t1.form.push('W');
      t2.lost += 1;
      t2.form.push('L');
    } else if (st.winnerCode === t2.code) {
      t2.won += 1;
      t2.points += 2;
      t2.form.push('W');
      t1.lost += 1;
      t1.form.push('L');
    } else {
      t1.tied += 1;
      t2.tied += 1;
      t1.points += 1;
      t2.points += 1;
      t1.form.push('T');
      t2.form.push('T');
    }
  }

  const rows = Array.from(table.values()).map((r) => {
    const rpoFor = r.oversFaced > 0 ? r.runsFor / r.oversFaced : 0;
    const rpoAgainst = r.oversBowled > 0 ? r.runsAgainst / r.oversBowled : 0;
    return {
      ...r,
      nrr: Number((rpoFor - rpoAgainst).toFixed(3)),
      form: r.form.slice(-5),
    };
  });

  rows.sort((a, b) => b.points - a.points || b.nrr - a.nrr || b.won - a.won);
  return rows.map((r, i) => ({ ...r, position: i + 1 }));
}

export function computePlayerStats(matches, playersMap) {
  const stats = new Map();
  const get = (id, fallbackName, teamCode) => {
    if (!stats.has(id)) {
      const p = playersMap.get(id);
      stats.set(id, {
        playerId: id,
        name: p?.name || fallbackName,
        teamCode: teamCode || p?.teamCode || null,
        role: p?.role || 'BAT',
        overseas: Boolean(p?.overseas),
        matches: 0,
        inningsBat: 0,
        runs: 0,
        ballsFaced: 0,
        outs: 0,
        highest: 0,
        highestNotOut: false,
        hundreds: 0,
        fifties: 0,
        fours: 0,
        sixes: 0,
        inningsBowl: 0,
        legalBallsBowled: 0,
        maidens: 0,
        runsConceded: 0,
        wickets: 0,
        bestWkts: 0,
        bestRuns: 999,
        catches: 0,
        potm: 0,
        mvpPoints: 0,
      });
    }
    return stats.get(id);
  };

  for (const m of matches) {
    if (m.status !== 'COMPLETED' || !m.state) continue;
    const st = m.state;
    const seenMatch = new Set();

    if (st.potm?.playerId) {
      const pm = get(st.potm.playerId, st.potm.name, st.potm.teamCode);
      pm.potm += 1;
      pm.mvpPoints += 15;
    }

    for (const inn of [st.innings1, st.innings2].filter(Boolean)) {
      for (const b of inn.battingCard) {
        const s = get(b.playerId, b.name, inn.battingCode);
        if (!seenMatch.has(b.playerId)) {
          s.matches += 1;
          seenMatch.add(b.playerId);
        }
        if (b.didBat) {
          s.inningsBat += 1;
          s.runs += b.runs;
          s.ballsFaced += b.balls;
          s.fours += b.fours;
          s.sixes += b.sixes;
          if (b.out) s.outs += 1;
          if (b.runs > s.highest || (b.runs === s.highest && !b.out && s.highestNotOut)) {
            s.highest = b.runs;
            s.highestNotOut = !b.out;
          }
          if (b.runs >= 100) s.hundreds += 1;
          else if (b.runs >= 50) s.fifties += 1;
          s.mvpPoints += b.runs * 1.0 + b.fours * 1.2 + b.sixes * 2.5 + (b.runs >= 50 ? 6 : 0) + (b.runs >= 100 ? 12 : 0);
        }
        // Credit catches from dismissal strings
        if (b.dismissalType === 'Caught' && b.fielderName) {
          const fielder = inn.bowlingCard.find((x) => x.name === b.fielderName);
          if (fielder) {
            const fs = get(fielder.playerId, fielder.name, inn.bowlingCode);
            fs.catches += 1;
            fs.mvpPoints += 4;
          }
        }
      }

      for (const bo of inn.bowlingCard) {
        const s = get(bo.playerId, bo.name, inn.bowlingCode);
        if (!seenMatch.has(bo.playerId)) {
          s.matches += 1;
          seenMatch.add(bo.playerId);
        }
        if (bo.legalBalls > 0) {
          s.inningsBowl += 1;
          s.legalBallsBowled += bo.legalBalls;
          s.maidens += bo.maidens;
          s.runsConceded += bo.runs;
          s.wickets += bo.wickets;
          if (bo.wickets > s.bestWkts || (bo.wickets === s.bestWkts && bo.runs < s.bestRuns)) {
            s.bestWkts = bo.wickets;
            s.bestRuns = bo.runs;
          }
          s.mvpPoints += bo.wickets * 22 + bo.maidens * 8 + bo.dots * 0.5;
        }
      }
    }
  }

  return Array.from(stats.values()).map((s) => ({
    ...s,
    batAvg: s.outs > 0 ? Number((s.runs / s.outs).toFixed(2)) : s.runs > 0 ? Number(s.runs.toFixed(2)) : 0,
    strikeRate: s.ballsFaced > 0 ? Number(((s.runs * 100) / s.ballsFaced).toFixed(2)) : 0,
    highestStr: `${s.highest}${s.highestNotOut && s.highest > 0 ? '*' : ''}`,
    oversBowled: `${Math.floor(s.legalBallsBowled / 6)}.${s.legalBallsBowled % 6}`,
    bowlAvg: s.wickets > 0 ? Number((s.runsConceded / s.wickets).toFixed(2)) : 0,
    economy: s.legalBallsBowled > 0 ? Number((s.runsConceded / (s.legalBallsBowled / 6)).toFixed(2)) : 0,
    bowlSr: s.wickets > 0 ? Number((s.legalBallsBowled / s.wickets).toFixed(1)) : 0,
    bestBowling: s.wickets > 0 || s.bestWkts > 0 ? `${s.bestWkts}/${s.bestRuns === 999 ? 0 : s.bestRuns}` : '-',
    mvpPoints: Number(s.mvpPoints.toFixed(1)),
  }));
}

export function computeSeasonAwards(playerStats) {
  const orangeCap = playerStats.slice().filter((p) => p.runs > 0).sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate)[0] || null;
  const purpleCap = playerStats.slice().filter((p) => p.wickets > 0).sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0] || null;
  const mostSixes = playerStats.slice().filter((p) => p.sixes > 0).sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)[0] || null;
  const mvp = playerStats.slice().filter((p) => p.mvpPoints > 0).sort((a, b) => b.mvpPoints - a.mvpPoints)[0] || null;
  return { orangeCap, purpleCap, mostSixes, mvp };
}
