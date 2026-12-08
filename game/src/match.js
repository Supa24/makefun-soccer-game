// match.js — the match state machine for Turf Clash 5v5.
// One job: own the score, the clock (a 3-minute real match shown as 90
// football minutes), the phase flow (title → play → goal celebration →
// half time → full time), kickoff placement and goal detection.

import { CENTER_X, CENTER_Y, inGoalMouth } from './pitch.js';
import { resetBall } from './ball.js';
import { placeKickoff, attackSign, TEAM_HOME, TEAM_AWAY } from './players.js';

export const MATCH_REAL_SECONDS = 180;      // 3 real minutes...
export const MATCH_FOOTBALL_MINUTES = 90;   // ...shown as a full 90:00
export const HALF_AT = MATCH_FOOTBALL_MINUTES / 2;

export function createMatch() {
  return {
    phase: 'title',        // title | play | goal | halftime | fulltime | paused-from handled in main
    score: [0, 0],
    footballMinutes: 0,    // match clock in football minutes
    half: 1,
    phaseTimer: 0,         // seconds left in goal / halftime phases
    lastScorer: -1,
    kickoffTeam: TEAM_AWAY, // crimson kicks off first, so azure holds the ball... see resetKickoff
  };
}

export function clockText(match) {
  const totalSeconds = Math.floor(match.footballMinutes * 60);
  const mm = Math.floor(totalSeconds / 60);
  const ss = totalSeconds % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function resetMatch(match) {
  match.score = [0, 0];
  match.footballMinutes = 0;
  match.half = 1;
  match.lastScorer = -1;
}

export function resetKickoff(match, squads, ball, concedingTeam) {
  placeKickoff(squads, match.half, concedingTeam);
  resetBall(ball, CENTER_X, CENTER_Y);
  ball.lastTouch = concedingTeam;
  match.phase = 'play';
  match.phaseTimer = 0;
}

// Start (or restart) play from the title / full-time screens.
export function startMatch(match, squads, ball) {
  resetMatch(match);
  resetKickoff(match, squads, ball, TEAM_HOME); // crimson takes the first kickoff
}

// Advance the clock and phase flow. Returns events for main to react to
// (sound, confetti, crowd) so this file stays free of presentation code.
export function updateMatch(match, squads, ball, dt) {
  const events = [];

  if (match.phase === 'play') {
    match.footballMinutes += (dt * MATCH_FOOTBALL_MINUTES) / MATCH_REAL_SECONDS;

    // Half time: swap sides, azure kicks off the second half.
    if (match.half === 1 && match.footballMinutes >= HALF_AT) {
      match.footballMinutes = HALF_AT;
      match.half = 2;
      match.phase = 'halftime';
      match.phaseTimer = 3.2;
      events.push({ type: 'whistle', times: 2 });
      return events;
    }
    // Full time.
    if (match.footballMinutes >= MATCH_FOOTBALL_MINUTES) {
      match.footballMinutes = MATCH_FOOTBALL_MINUTES;
      match.phase = 'fulltime';
      events.push({ type: 'whistle', times: 3 });
      return events;
    }

    // Goal detection: the ball crossed a goal line inside the mouth.
    const net = inGoalMouth(ball.x, ball.y);
    if (net !== 0 && ball.z < 60) {
      // net -1 = left goal. In half 1 crimson attacks right, so a ball in the
      // right net (net +1) is a crimson goal. attackSign keeps this correct
      // after the half-time swap.
      const scorer = net === attackSign(TEAM_HOME, match.half) ? TEAM_HOME : TEAM_AWAY;
      match.score[scorer] += 1;
      match.lastScorer = scorer;
      match.phase = 'goal';
      match.phaseTimer = 2.6;
      events.push({ type: 'goal', scorer });
    }
    return events;
  }

  if (match.phase === 'goal') {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      const conceding = 1 - match.lastScorer;
      resetKickoff(match, squads, ball, conceding);
      events.push({ type: 'whistle', times: 1 });
    }
    return events;
  }

  if (match.phase === 'halftime') {
    match.phaseTimer -= dt;
    if (match.phaseTimer <= 0) {
      resetKickoff(match, squads, ball, TEAM_AWAY);
      events.push({ type: 'whistle', times: 1 });
    }
    return events;
  }

  return events;
}

export function resultText(match) {
  const [h, a] = match.score;
  if (h > a) return 'CRIMSON FC WIN!';
  if (a > h) return 'AZURE UNITED WIN!';
  return 'IT ENDS LEVEL — A DRAW';
}
