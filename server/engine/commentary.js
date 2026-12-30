// Dynamic ball-by-ball commentary engine — context-aware, non-repetitive, broadcast quality

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

const PACE_LINES = [
  'back of a length outside off',
  'full and straight on the stumps',
  'good length around fourth stump',
  'short-pitched bumper at the ribs',
  'angled across the left-hander',
  'yorker-length aiming at the toes',
  'hard length on middle and leg',
  'full swinging delivery outside off',
  'slower off-cutter dug into the pitch',
  'nip-backer on a probing length',
];

const SPIN_LINES = [
  'tossed up wide outside off',
  'flat and quick on middle stump',
  'flighted leg-break turning sharply',
  'arm ball darting into the pads',
  'looped delivery dipping outside off',
  'carrom ball skidding off the deck',
  'shortish turning ball on off stump',
  'drifted full into the blockhole',
];

const SHOTS_FOUR = [
  'cracks it cleanly through extra cover',
  'punches it off the back foot past point',
  'threads the gap beautifully through mid-wicket',
  'leans into a glorious cover drive',
  'whips it with wrists of silk to the square-leg fence',
  'cuts ruthlessly behind square off the back foot',
  'lofts it calmly over mid-off and it bounces away',
  'glances it fine past the diving keeper',
  'swats the pull shot racing across the turf',
  'steps down the track and drills it straight past the bowler',
];

const SHOTS_SIX = [
  'launches it towering over long-on! MASSIVE!',
  'clubs it effortlessly into the deep mid-wicket stands!',
  'opens the face and sends it soaring over extra cover!',
  'picks up the length early and dispatches it miles back over square leg!',
  'goes downtown with pure timing—straight into the sightscreen!',
  'makes room and smokes it high over deep point for a colossal maximum!',
  'leans back and deposits it into the second tier over cow corner!',
  'unleashes the lofted sweep and clears the ropes with ease!',
];

const DOT_TEMPLATES = [
  '{bowler} hits {line}, {batter} defends solidly with a straight bat.',
  'Sharp bowling! {line} and {batter} watches it safely through to the keeper.',
  '{batter} punches to cover but straight to the fielder—no run.',
  'Tight stuff from {bowler}—{line}, cramped for room and patted back.',
  'Swing and a miss! {bowler} beats the outside edge on {line}.',
  '{batter} guides it neatly to backward point, sharp stop keeps it a dot.',
  'Played with soft hands into the off side, quick shout of NO keeps them honest.',
  'Good pressure delivery! {batter} looks to force it off the back foot, finds mid-on.',
];

const SINGLE_TEMPLATES = [
  '{batter} taps {line} into the gap at mid-wicket and scampers through for one.',
  'Smart cricket—pushed gently to long-off for a comfortable single.',
  'Worked away behind square on the leg side, easy rotation of strike.',
  'Driven cleanly down to long-on, just a single keeps the board ticking.',
  'Dabbed late down to third man, quick single taken.',
  'Off the inside half to deep square leg for one.',
];

const TWO_TEMPLATES = [
  '{batter} places it delicately into the deep pocket—they hustle hard and come back for two!',
  'Good running between the wickets! Driven past cover, well fielded at the rope to limit it to two.',
  'Whipped through wide mid-wicket, sharp footwork earns a brace.',
  'Clipped into vacant mid-wicket space, fielder sprints in but they make the second easily.',
];

const THREE_TEMPLATES = [
  'Brilliantly timed past extra cover! Deep fielder chases and dives at the rope—they run THREE!',
  'Superb placement in the V! Outfield slows it just short of the cushions, three hard-earned runs.',
];

export function generateCommentary({
  rng,
  outcome,
  dismissalType,
  fielderName,
  striker,
  bowler,
  pitchType,
  weather,
  phase,
  inningsNo,
  isFreeHit,
  batterRunsAfter,
  bowlerWicketsAfter,
  streakDots,
  recentBoundary,
  rrr,
}) {
  const isSpin = bowler.bowlingStyle === 'SPIN';
  const line = pick(isSpin ? SPIN_LINES : PACE_LINES, rng);
  const bName = striker.name;
  const boName = bowler.name;
  const fill = (tpl) =>
    tpl
      .replaceAll('{batter}', bName)
      .replaceAll('{bowler}', boName)
      .replaceAll('{line}', line)
      .replaceAll('{fielder}', fielderName || 'the fielder');

  let extraNote = '';
  if (isFreeHit) extraNote = ' [FREE HIT]';
  else if (weather?.cloudCover >= 65 && !isSpin && rng() < 0.28) extraNote = ' Lovely movement under the overcast skies.';
  else if (weather?.dew >= 0.6 && inningsNo === 2 && rng() < 0.22) extraNote = ' Wet ball making life tricky with the dew.';
  else if (pitchType === 'Dry' && isSpin && rng() < 0.28) extraNote = ' Big grip and turn off the dry surface!';
  else if (pitchType === 'Green' && !isSpin && rng() < 0.25) extraNote = ' Noticeable seam movement off the green deck.';
  else if (pitchType === 'Hard Wicket' && !isSpin && rng() < 0.25) extraNote = ' Zipping through off the hard surface with extra bounce!';

  if (outcome === 'Wd') {
    const msgs = [
      `WIDE! ${boName} strays too far outside off, keeper collects comfortably.`,
      `WIDE! Down the leg side under pressure—umpire stretches both arms.`,
      `WIDE! ${boName} tries the wide yorker in the ${phase.toLowerCase()}, misses the tramline.`,
    ];
    return fill(pick(msgs, rng)) + extraNote;
  }

  if (outcome === 'Nb') {
    return `NO-BALL! ${boName} oversteps the popping crease! Free hit coming up for ${bName}!${extraNote}`;
  }

  if (outcome === 'B' || outcome === 'Lb') {
    const kind = outcome === 'B' ? 'Bye' : 'Leg-bye';
    return `${kind}! ${bName} misses ${line}, deflected into space and they pinch a sneaky run.${extraNote}`;
  }

  if (outcome === 'W') {
    let text = '';
    switch (dismissalType) {
      case 'Bowled':
        text = `OUT! CLEAN BOWLED! ${boName} shatters the timber with ${line}! ${bName} is beaten all ends up!`;
        break;
      case 'LBW':
        text = `OUT! LBW! Huge appeal and the finger goes up! ${line} from ${boName} pins ${bName} plumb in front!`;
        break;
      case 'Caught':
        text = `OUT! MASSIVE BREAKTHROUGH! ${bName} attempts to take on ${boName} off ${line}, skies it and ${fielderName || 'the fielder'} takes a sharp catch!`;
        break;
      case 'Caught & Bowled':
        text = `OUT! CAUGHT & BOWLED! ${boName} reacts swiftly in the follow-through to cling onto a brilliant return catch! ${bName} departs!`;
        break;
      case 'Stumped':
        text = `OUT! STUMPED! ${boName} deceives ${bName} in the flight with ${line}! ${fielderName || 'The keeper'} whips off the bails in a flash!`;
        break;
      case 'Run out':
        text = `OUT! RUN OUT! Disaster between the wickets! Sharp throw from ${fielderName || 'the outfield'} finds ${bName} just short of the crease!`;
        break;
      case 'Hit wicket':
        text = `OUT! HIT WICKET! Unbelievable dismissal! ${bName} steps back too deep against ${line} and brushes the stumps!`;
        break;
      default:
        text = `OUT! ${boName} strikes! ${bName} has to walk back.`;
    }
    if (bowlerWicketsAfter === 3) text += ` That's a 3-wicket haul for ${boName}!`;
    else if (bowlerWicketsAfter >= 5) text += ` FIVE-FOR! Sensational spell from ${boName}!`;
    if (streakDots >= 2) text += ' Relentless dot-ball pressure finally pays off!';
    return text + extraNote;
  }

  if (outcome === '4') {
    let text = `${fill(pick(SHOTS_FOUR, rng))}! FOUR RUNS! ${bName} punishes ${line} from ${boName}.`;
    if (batterRunsAfter >= 50 && batterRunsAfter - 4 < 50) text += ` FIFTY FOR ${bName.toUpperCase()}! Brilliant knock!`;
    else if (batterRunsAfter >= 100 && batterRunsAfter - 4 < 100) text += ` HUNDRED! A MAGNIFICENT CENTURY FROM ${bName.toUpperCase()}!`;
    else if (recentBoundary) text += ' Back-to-back boundaries—momentum firmly with the batting side!';
    return text + extraNote;
  }

  if (outcome === '6') {
    let text = `SIX! ${bName} ${pick(SHOTS_SIX, rng)} ${boName} watches it sail into the crowd!`;
    if (batterRunsAfter >= 50 && batterRunsAfter - 6 < 50) text += ` Brings up a sparkling HALF-CENTURY for ${bName}!`;
    else if (batterRunsAfter >= 100 && batterRunsAfter - 6 < 100) text += ` CENTURY IN STYLE! Take a bow, ${bName}!`;
    else if (rrr && rrr > 10.5) text += ' Exactly the release shot the chase demanded!';
    return text + extraNote;
  }

  if (outcome === '3') return fill(pick(THREE_TEMPLATES, rng)) + extraNote;
  if (outcome === '2') return fill(pick(TWO_TEMPLATES, rng)) + extraNote;
  if (outcome === '1') {
    let text = fill(pick(SINGLE_TEMPLATES, rng));
    if (batterRunsAfter >= 50 && batterRunsAfter - 1 < 50) text += ` Raises the bat—50 for ${bName}!`;
    else if (batterRunsAfter >= 100 && batterRunsAfter - 1 < 100) text += ` A phenomenal 100 for ${bName}!`;
    return text + extraNote;
  }

  // Dot ball
  let text = fill(pick(DOT_TEMPLATES, rng));
  if (streakDots >= 3) text += ` That's ${streakDots} dots in a row—pressure building!`;
  return text + extraNote;
}
