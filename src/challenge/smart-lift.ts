/**
 * Challenge game: recover the secret m from Q = m·P on a 128-bit curve.
 *
 * In the first exercise the curve has exactly p points (it is anomalous), so Smart's lift works.
 * In the second exercise the curve has p + 2 points: the same program must fail there.
 *
 * Counting the points of a 128-bit curve one x at a time is out of reach, so every game takes its
 * curve from one family whose number of points is known in advance. For a prime p with
 * 4p = 1 + 19v², every curve with j-invariant −884736 over F_p has complex multiplication by the
 * integers of Q(√−19) and trace +1 or −1, so it has p or p + 2 points. The curves
 * y² = x³ − 608c²·x + 5776c³ (c ≠ 0) are all of them, and the game proves which one it drew by
 * multiplying a point. Miyaji's published 128-bit anomalous curve (AUSCRYPT '92, in this lab's
 * tests) is a curve of the same kind with D = 11.
 *
 * The lab's own functions test the primes, check the curve, draw the point and the secret,
 * multiply, run the two checks of Exhibit 5 and judge the answer (src/check/verify.ts). Nothing here
 * solves a logarithm.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { verifyLogarithm } from '../check/verify';
import { weakCurveChecks, type WeakCurveReport } from '../check/weak';
import { SEC1_STEP_8 } from '../data/published';
import { mul, validateCurve, type AffinePoint, type Curve } from '../ec/curve';
import { isProbablePrime, isqrt } from '../ec/field';
import { randomBelow, randomPoint, randomScalar, webCryptoSource, type RandomSource } from '../secret/random';

/** The first curve has exactly p points. The second has p + 2 points, so it is not anomalous. */
export type CurveExercise = 'smart-lift' | 'not-anomalous';

/** `oracle.info()` is free and always returns the same values within one game. */
export const INFO_LIMIT = 8;
/** An answer is one number in exactly this many bytes, most significant byte first. */
export const ANSWER_BYTES = 16;

/** The family: 4p = 1 + 19v². */
export const CM_DISCRIMINANT = 19n;
/** y² = x³ − 608x + 5776 has j = −884736 = −96³. Each curve of the game is y² = x³ + a4·x + a6 with a4 = −608c², a6 = 5776c³. */
export const BASE_A4 = -608n;
export const BASE_A6 = 5776n;
/** Every p has exactly 128 bits: 2^127 ≤ p and p + 2 < 2^128, so m and n always fit in 16 bytes. */
export const P_BITS = 128;
/** In the second exercise p + 2 = h·n: h holds the prime factors below this bound, and n must be prime. */
export const SMALL_PRIME_BOUND = 1024n;
/** … and h must be smaller than this, so n has at least 112 bits. */
export const MAX_COFACTOR = 1n << 16n;

const LOW = 1n << BigInt(P_BITS - 1);
const HIGH = 1n << BigInt(P_BITS);
/** The smallest odd v with (1 + 19v²)/4 ≥ 2^127. */
export const V_MIN = ((): bigint => {
  let v = isqrt((4n * LOW - 1n) / CM_DISCRIMINANT);
  while (1n + CM_DISCRIMINANT * v * v < 4n * LOW) v += 1n;
  return v % 2n === 0n ? v + 1n : v;
})();
/** The largest odd v with (1 + 19v²)/4 + 2 < 2^128. */
export const V_MAX = ((): bigint => {
  let v = isqrt((4n * HIGH - 10n) / CM_DISCRIMINANT);
  while (1n + CM_DISCRIMINANT * v * v + 8n >= 4n * HIGH) v -= 1n;
  return v % 2n === 0n ? v - 1n : v;
})();

/** Fresh numbers drawn before a game gives up and reports an error. Each limit is far above what a game uses. */
const PRIME_DRAWS = 200_000;
const CURVE_DRAWS = 64;

/** The prime of the family for one odd v. */
export function familyPrime(v: bigint): bigint {
  return (1n + CM_DISCRIMINANT * v * v) / 4n;
}

/** The curve y² = x³ − 608c²·x + 5776c³ over F_p, checked by the lab (p prime, not singular). */
export function familyCurve(p: bigint, c: bigint): Curve {
  const checked = validateCurve(p, 0n, BASE_A4 * c * c, BASE_A6 * c * c * c);
  if (!checked.ok) throw new Error(checked.detail);
  return checked.curve;
}

/** p + 2 = h·n with every prime factor of h below 1024, h < 2^16 and n prime; otherwise null. */
export function splitTwistOrder(p: bigint): { readonly h: bigint; readonly n: bigint } | null {
  let n = p + 2n;
  let h = 1n;
  for (let d = 2n; d < SMALL_PRIME_BOUND; d += 1n) {
    while (n % d === 0n) {
      n /= d;
      h *= d;
    }
  }
  return h < MAX_COFACTOR && isProbablePrime(n) ? { h, n } : null;
}

/** One game: the curve, the two points, the secret behind them, and the lab's two checks of Exhibit 5. */
export interface Target {
  readonly exercise: CurveExercise;
  /** y² = x³ + a4·x + a6 over F_p, with a2 = 0. */
  readonly curve: Curve;
  /** The prime order of P. */
  readonly n: bigint;
  /** The cofactor: the curve has h·n points. */
  readonly h: bigint;
  readonly P: AffinePoint;
  readonly Q: AffinePoint;
  readonly secret: bigint;
  readonly checks: WeakCurveReport;
}

/**
 * Build the game on one curve from one random point R, or return null when the curve does not fit
 * the exercise. In the first exercise p·R = O proves #E = p (Hasse leaves no other multiple of p).
 * In the second, P = h·R ≠ O and n·P = O prove #E = p + 2, because n > 4√p.
 */
export function makeTarget(
  exercise: CurveExercise,
  curve: Curve,
  R: AffinePoint,
  drawSecret: (n: bigint) => bigint,
): Target | null {
  const { p } = curve;
  const anomalous = mul(curve, p, R).point === null;
  let h = 1n;
  let n = p;
  let P: AffinePoint = R;
  if (exercise === 'smart-lift') {
    if (!anomalous) return null;
  } else {
    if (anomalous) return null;
    const split = splitTwistOrder(p);
    if (split === null) return null;
    ({ h, n } = split);
    const multiple = mul(curve, h, R).point;
    if (multiple === null || mul(curve, n, multiple).point !== null) return null;
    P = multiple;
  }
  const checks = weakCurveChecks(p, n, SEC1_STEP_8.bound);
  if (exercise === 'smart-lift' ? !checks.anomalous : !checks.passesBoth) return null;
  const secret = drawSecret(n);
  if (secret < 1n || secret >= n) throw new RangeError('the secret must be from 1 to n − 1');
  const Q = mul(curve, secret, P).point;
  if (Q === null) throw new Error('Q = m·P is the point at infinity, which cannot happen for 1 ≤ m < n');
  return { exercise, curve, n, h, P, Q, secret, checks };
}

/** A new prime, a new curve, a new point and a new secret, all from the lab's random source. */
export function drawTarget(exercise: CurveExercise, source: RandomSource = webCryptoSource): Target {
  const count = (V_MAX - V_MIN) / 2n + 1n;
  for (let draw = 0; draw < PRIME_DRAWS; draw += 1) {
    const p = familyPrime(V_MIN + 2n * randomBelow(count, source));
    if (!isProbablePrime(p)) continue;
    if (exercise === 'not-anomalous' && splitTwistOrder(p) === null) continue;
    for (let tries = 0; tries < CURVE_DRAWS; tries += 1) {
      const curve = familyCurve(p, 1n + randomBelow(p - 1n, source));
      const R = randomPoint(curve, source);
      if (R === null) continue;
      const target = makeTarget(exercise, curve, R, (n) => randomScalar(n, source));
      if (target !== null) return target;
    }
  }
  throw new Error('The game found no curve for this exercise. Start a fresh game.');
}

export interface AnswerEvaluation {
  /** The lab's independent verifier finds that the number times P is Q. */
  readonly rightPoint: boolean;
  /** The number is smaller than n, the order of P. */
  readonly inRange: boolean;
  readonly won: boolean;
}

/** Run the lab's verifier on one answer and state each win condition separately. */
export function evaluateAnswer(answer: bigint, { curve, n, P, Q }: Target): AnswerEvaluation {
  const rightPoint = verifyLogarithm(curve, P, Q, answer).ok;
  const inRange = answer < n;
  return { rightPoint, inRange, won: rightPoint && inRange };
}

/** Say what happened in plain words, naming the first condition that failed. */
export function explainAnswer(
  result: AnswerEvaluation,
  { exercise }: Target,
): { readonly title: string; readonly detail: string } {
  const thisCurve = exercise === 'smart-lift'
    ? 'This curve has exactly p points, so it fails the check n ≠ p of Exhibit 5.'
    : 'This curve has p + 2 = h·n points, not p, so it passes both checks of Exhibit 5.';
  if (result.won) {
    return { title: 'Secret m recovered', detail: `Your number times P is Q, and it is smaller than n. ${thisCurve}` };
  }
  if (!result.rightPoint) {
    return {
      title: 'm·P is not Q',
      detail: exercise === 'smart-lift'
        ? 'The lab’s independent verifier multiplied P by your number and got a different point.'
        : `The lab’s independent verifier multiplied P by your number and got a different point. ${thisCurve} Smart’s lift finds no logarithm on such a curve.`,
    };
  }
  return {
    title: 'Right point, but the number is too large',
    detail: 'Your number times P is Q, but the number is not smaller than n. Return m mod n, which is smaller than n.',
  };
}

function describe(raw: unknown): string {
  if (typeof raw === 'boolean') return 'True or False';
  if (typeof raw === 'number' || typeof raw === 'bigint') return 'a number';
  if (typeof raw === 'string') return 'text';
  if (Array.isArray(raw)) return 'a list';
  if (raw === null || raw === undefined) return 'nothing';
  return typeof raw === 'object' ? 'a dictionary' : typeof raw;
}

function readNumber(raw: unknown): bigint {
  const advice = `Use m.to_bytes(${ANSWER_BYTES}, "big").`;
  if (!(raw instanceof Uint8Array)) {
    throw new Error(`recover(oracle) must return your number m as bytes, but it returned ${describe(raw)}. ${advice}`);
  }
  if (raw.length !== ANSWER_BYTES) {
    throw new Error(`recover(oracle) must return exactly ${ANSWER_BYTES} bytes, but it returned ${raw.length}. ${advice}`);
  }
  return raw.reduce((number, byte) => number * 256n + BigInt(byte), 0n);
}

const point = ({ x, y }: AffinePoint): string[] => [String(x), String(y)];

export interface SmartLiftChallengeOptions {
  /** A fixed target for tests. Real games always draw a new one. */
  readonly target?: Target;
}

/** One fresh game for the browser Challenge. */
export function createSmartLiftChallenge(
  exercise: CurveExercise,
  options: SmartLiftChallengeOptions = {},
): StudentGame<bigint> {
  const target = options.target ?? drawTarget(exercise);
  const { curve, n, h, P, Q } = target;
  // These numbers are too large for a JSON number, so they travel as decimal text.
  const info: WireValue = {
    p: String(curve.p),
    a4: String(curve.a4),
    a6: String(curve.a6),
    n: String(n),
    h: String(h),
    P: point(P),
    Q: point(Q),
  };

  return createBudgetedGame<bigint>({
    budget: 0,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          const empty = argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);
          if (!empty) throw new Error('Call oracle.info() with nothing between the parentheses.');
          return info;
        },
      },
    },
    parseResult: readNumber,
    judge(answer: bigint): KitJudgement {
      const result = evaluateAnswer(answer, target);
      return {
        won: result.won,
        ...explainAnswer(result, target),
        record: {
          exercise,
          p: String(curve.p),
          a4: String(curve.a4),
          a6: String(curve.a6),
          n: String(n),
          h: String(h),
          P: point(P),
          Q: point(Q),
          secret_m: String(target.secret),
          returned_number: String(answer),
          right_point: result.rightPoint,
          in_range: result.inRange,
          anomalous_n_equals_p: target.checks.anomalous,
          passes_both_checks_of_exhibit_5: target.checks.passesBoth,
        },
      };
    },
  });
}

