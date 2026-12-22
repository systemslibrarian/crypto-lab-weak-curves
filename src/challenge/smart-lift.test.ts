import { readFileSync } from 'node:fs';
import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import { liftPoint, psiOverP, smartAttack } from '../attack/smart';
import { weakCurveChecks } from '../check/weak';
import type { PointCount } from '../ec/count';
import { isOnCurve, mul, type AffinePoint, type Curve } from '../ec/curve';
import { isProbablePrime, isqrt, mod, modInv } from '../ec/field';
import { seededSource } from '../testing/seeded';
import {
  ANSWER_BYTES,
  BASE_A4,
  BASE_A6,
  CM_DISCRIMINANT,
  INFO_LIMIT,
  MAX_COFACTOR,
  P_BITS,
  SMALL_PRIME_BOUND,
  V_MAX,
  V_MIN,
  createSmartLiftChallenge,
  drawTarget,
  evaluateAnswer,
  explainAnswer,
  familyCurve,
  familyPrime,
  makeTarget,
  splitTwistOrder,
  type CurveExercise,
  type Target,
} from './smart-lift';

type Pair = [string, string];
type Info = { p: string; a4: string; a6: string; n: string; h: string; P: Pair; Q: Pair };
type Example = Info & { m: string };
type Game = Example & { exercise: CurveExercise; v: string; c: string; points: string; R: Pair; answer_hex: string };

/** Values computed with PARI/GP, which also counted the points of every curve; see the file's "computed_with". */
const fixture = JSON.parse(
  readFileSync(new URL('../../python/fixtures/smart-lift.json', import.meta.url), 'utf8'),
) as {
  monnerat_2002: Example & { lift_digits: Pair; psi_over_p: Pair };
  miyaji_d11: Example;
  games: Game[];
  twist_orders_refused: Record<'large-cofactor' | 'two-large-primes', { v: string; p: string; h: string }>;
};

const EXERCISES: readonly CurveExercise[] = ['smart-lift', 'not-anomalous'];
const big = (text: string): bigint => BigInt(text);
const pointOf = ([x, y]: Pair): AffinePoint => ({ x: big(x), y: big(y) });
const toBytes = (m: bigint): Uint8Array =>
  Uint8Array.from(m.toString(16).padStart(2 * ANSWER_BYTES, '0').match(/../g)!, (pair) => parseInt(pair, 16));
const fromHex = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
const info = async (game: StudentGame<bigint>): Promise<Info> => await game.oracles.info(null) as unknown as Info;

/** A target from published numbers or from a PARI/GP game, without any drawing. */
function targetOf(exercise: CurveExercise, line: Example): Target {
  const curve: Curve = { p: big(line.p), a2: 0n, a4: big(line.a4), a6: big(line.a6) };
  const n = big(line.n);
  return {
    exercise, curve, n, h: big(line.h), P: pointOf(line.P), Q: pointOf(line.Q), secret: big(line.m),
    checks: weakCurveChecks(curve.p, n, 99),
  };
}

const game = (exercise: CurveExercise): Game => fixture.games.find((line) => line.exercise === exercise)!;

/** Smart's attack as the lab runs it. The certificate is proved by p·P = O, as in the lab's test of Miyaji's curves. */
function smartAnswer(target: Target): bigint {
  const { curve, P, Q } = target;
  expect(mul(curve, curve.p, P).point).toBeNull();
  const certificate: PointCount = { kind: 'point-count', curve, order: curve.p, trace: 1n };
  const result = smartAttack(curve, P, Q, certificate);
  if (!result.ok) throw new Error(result.reason);
  return result.candidate;
}

/** The control: Smart's division without the Hensel step, so y stays as it was. */
function unliftedAnswer({ curve, P, Q }: Target): bigint {
  return mod(psiOverP(curve, Q).psiOverP * modInv(psiOverP(curve, P).psiOverP, curve.p), curve.p);
}

describe('Smart lift Challenge', () => {
  it('pins the limits, the family and the values that info() discloses', async () => {
    expect([INFO_LIMIT, ANSWER_BYTES, P_BITS]).toEqual([8, 16, 128]);
    expect([CM_DISCRIMINANT, BASE_A4, BASE_A6, SMALL_PRIME_BOUND, MAX_COFACTOR]).toEqual([19n, -608n, 5776n, 1024n, 65536n]);
    // y² = x³ − 608x + 5776 has j = 1728 · 4a³ / (4a³ + 27b²) = −884736 = −96³.
    expect((1728n * 4n * BASE_A4 ** 3n) / (4n * BASE_A4 ** 3n + 27n * BASE_A6 ** 2n)).toBe(-884736n);
    expect((1728n * 4n * BASE_A4 ** 3n) % (4n * BASE_A4 ** 3n + 27n * BASE_A6 ** 2n)).toBe(0n);
    // Every p has exactly 128 bits, and p + 2 does too: the odd v from V_MIN to V_MAX and no further.
    expect([V_MIN % 2n, V_MAX % 2n]).toEqual([1n, 1n]);
    expect(familyPrime(V_MIN) >= 1n << 127n && familyPrime(V_MIN - 2n) < 1n << 127n).toBe(true);
    expect(familyPrime(V_MAX) + 2n < 1n << 128n && familyPrime(V_MAX + 2n) + 2n >= 1n << 128n).toBe(true);

    for (const exercise of EXERCISES) {
      const line = game(exercise);
      const { p, a4, a6, n, h, P, Q, m } = line;
      const given = await info(createSmartLiftChallenge(exercise, { target: targetOf(exercise, line) }));
      expect(given).toEqual({ p, a4, a6, n, h, P, Q });
      expect(JSON.stringify(given)).not.toContain(m);
    }
  });

  it('reproduces the PARI/GP games and the published examples', async () => {
    for (const line of fixture.games) {
      const p = familyPrime(big(line.v));
      expect(String(p)).toBe(line.p);
      expect(big(line.v) >= V_MIN && big(line.v) <= V_MAX).toBe(true);
      const curve = familyCurve(p, big(line.c));
      expect([String(curve.a4), String(curve.a6)]).toEqual([line.a4, line.a6]);
      const split = splitTwistOrder(p);
      if (line.exercise === 'not-anomalous') {
        expect(split && [String(split.h), String(split.n)]).toEqual([line.h, line.n]);
        expect(String(big(line.h) * big(line.n))).toBe(line.points);
      }
      expect(line.points).toBe(line.exercise === 'smart-lift' ? line.p : String(p + 2n));
      const target = makeTarget(line.exercise, curve, pointOf(line.R), () => big(line.m))!;
      expect([String(target.n), String(target.h)]).toEqual([line.n, line.h]);
      expect([target.P, target.Q]).toEqual([pointOf(line.P), pointOf(line.Q)]);
      const played = createSmartLiftChallenge(line.exercise, { target });
      expect((await played.finish(played.parseResult(fromHex(line.answer_hex)))).won).toBe(true);
    }
    // Two primes of the family whose p + 2 the second exercise refuses, factored by PARI/GP.
    for (const refused of Object.values(fixture.twist_orders_refused)) {
      expect(String(familyPrime(big(refused.v)))).toBe(refused.p);
      expect(splitTwistOrder(big(refused.p))).toBeNull();
    }

    // The published worked examples are judged the same way, and the lab's attack finds their m.
    const monnerat = fixture.monnerat_2002;
    const small = targetOf('smart-lift', monnerat);
    expect(liftPoint(small.curve, small.P).digit).toBe(308n);
    expect(liftPoint(small.curve, small.Q).digit).toBe(561n);
    expect(smartAnswer(small)).toBe(123n);
    for (const [exercise, line] of [['smart-lift', monnerat], ['smart-lift', fixture.miyaji_d11], ['smart-lift', game('smart-lift')]] as const) {
      const target = targetOf(exercise, line);
      expect(smartAnswer(target)).toBe(big(line.m));
      expect(evaluateAnswer(big(line.m), target).won).toBe(true);
    }
  });

  it('is won by Smart’s attack in fresh games and never without the Hensel step', async () => {
    for (let trial = 0; trial < 3; trial += 1) {
      const played = createSmartLiftChallenge('smart-lift');
      const given = await info(played);
      const target = targetOf('smart-lift', { ...given, m: '1' });
      const outcome = await played.finish(played.parseResult(toBytes(smartAnswer(target))));
      expect(outcome).toMatchObject({ won: true, title: 'Secret m recovered' });

      const control = createSmartLiftChallenge('smart-lift');
      const answer = unliftedAnswer(targetOf('smart-lift', { ...(await info(control)), m: '1' }));
      expect(await control.finish(control.parseResult(toBytes(answer)))).toMatchObject({ won: false, title: 'm·P is not Q' });
    }
    // A fresh game of the second exercise has a curve with p + 2 = h·n points.
    const second = await info(createSmartLiftChallenge('not-anomalous'));
    expect(big(second.h) * big(second.n)).toBe(big(second.p) + 2n);
    // On the second curve the lab's own attack refuses, and an answer from an anomalous game does not fit.
    const twist = targetOf('not-anomalous', game('not-anomalous'));
    expect(() => psiOverP(twist.curve, liftPoint(twist.curve, twist.P).lifted)).toThrow(/does not have order p/);
    const certificate: PointCount = { kind: 'point-count', curve: twist.curve, order: twist.curve.p + 2n, trace: -1n };
    expect(smartAttack(twist.curve, twist.P, twist.Q, certificate)).toMatchObject({ ok: false, kind: 'refused' });
    expect(evaluateAnswer(big(game('smart-lift').m), twist).won).toBe(false);
  });

  it('draws a new prime, curve, point and secret for every game', () => {
    for (const exercise of EXERCISES) {
      const targets = Array.from({ length: 20 }, () => drawTarget(exercise));
      for (const field of ['p', 'a4', 'a6'] as const) {
        expect(new Set(targets.map(({ curve }) => curve[field])).size).toBe(20);
      }
      expect(new Set(targets.map(({ P }) => `${P.x},${P.y}`)).size).toBe(20);
      expect(new Set(targets.map(({ secret }) => secret)).size).toBe(20);
      // m comes from the whole range 1 … n − 1. Each line fails by accident once in 2^20 runs.
      expect(targets.some(({ secret, n }) => secret < n / 2n)).toBe(true);
      expect(targets.some(({ secret, n }) => secret >= n / 2n)).toBe(true);
      for (const { curve, n } of targets) {
        // c is new too: c² = a4 / (−608) is a random number modulo p, never a small square.
        expect(mod(curve.a4 * modInv(BASE_A4, curve.p), curve.p) > 1n << 64n).toBe(true);
        expect(isProbablePrime(n)).toBe(true);
      }
      for (const { curve, n, h, P, Q, secret, checks } of targets.slice(0, 4)) {
        expect(curve.p >= 1n << 127n && curve.p + 2n < 1n << 128n).toBe(true);
        expect(isProbablePrime(curve.p) && isProbablePrime(n)).toBe(true);
        expect(isOnCurve(curve, P) && isOnCurve(curve, Q)).toBe(true);
        expect(mul(curve, n, P).point).toBeNull();
        expect(mul(curve, secret, P).point).toEqual(Q);
        expect(secret >= 1n && secret < n).toBe(true);
        // The family: 4p = 1 + 19v² for an odd v, and the curve has j = −884736.
        const v = isqrt((4n * curve.p - 1n) / 19n);
        expect([1n + 19n * v * v, v % 2n]).toEqual([4n * curve.p, 1n]);
        const a3 = 4n * curve.a4 ** 3n;
        expect(mod(1728n * a3 + 884736n * (a3 + 27n * curve.a6 ** 2n), curve.p)).toBe(0n);
        if (exercise === 'smart-lift') {
          expect([n, h, checks.anomalous, checks.passesBoth]).toEqual([curve.p, 1n, true, false]);
        } else {
          expect(h * n).toBe(curve.p + 2n);
          expect(h < MAX_COFACTOR && n > 1n << 111n).toBe(true);
          expect([checks.anomalous, checks.passesBoth]).toEqual([false, true]);
          expect(mul(curve, curve.p, P).point).not.toBeNull();
        }
      }
    }
    // The lab's random source decides every draw: the same seed gives the same game.
    expect(drawTarget('smart-lift', seededSource(7))).toEqual(drawTarget('smart-lift', seededSource(7)));
  });

  it('needs the right point and a number in range, each on its own', () => {
    const conditions = (answer: bigint, target: Target): unknown => {
      const { rightPoint, inRange, won } = evaluateAnswer(answer, target);
      return { rightPoint, inRange, won };
    };
    for (const exercise of EXERCISES) {
      const target = targetOf(exercise, game(exercise));
      const { secret, n } = target;
      expect(conditions(secret, target)).toEqual({ rightPoint: true, inRange: true, won: true });
      expect(conditions(secret + n, target)).toEqual({ rightPoint: true, inRange: false, won: false });
      expect(conditions(secret + 1n, target)).toEqual({ rightPoint: false, inRange: true, won: false });
      expect(conditions(n - secret, target)).toEqual({ rightPoint: false, inRange: true, won: false });
      expect(conditions(secret + n + 1n, target)).toEqual({ rightPoint: false, inRange: false, won: false });
      expect(conditions(0n, target)).toEqual({ rightPoint: false, inRange: true, won: false });
      // The limits of the range: n − 1 is the largest number that can win, and n never does.
      const top = targetOf(exercise, { ...game(exercise), m: String(n - 1n), Q: [game(exercise).P[0], String(target.curve.p - big(game(exercise).P[1]))] });
      expect(conditions(n - 1n, top)).toEqual({ rightPoint: true, inRange: true, won: true });
      expect(conditions(n, target)).toEqual({ rightPoint: false, inRange: false, won: false });
    }
  });

  it('names the first thing that went wrong in plain words', () => {
    const explain = (answer: bigint, target: Target): string => {
      const { title, detail } = explainAnswer(evaluateAnswer(answer, target), target);
      return `${title}: ${detail}`;
    };
    const first = targetOf('smart-lift', game('smart-lift'));
    const second = targetOf('not-anomalous', game('not-anomalous'));
    expect(explain(first.secret, first)).toBe(
      'Secret m recovered: Your number times P is Q, and it is smaller than n. This curve has exactly p points, so it fails the check n ≠ p of Exhibit 5.');
    expect(explain(second.secret, second)).toBe(
      'Secret m recovered: Your number times P is Q, and it is smaller than n. This curve has p + 2 = h·n points, not p, so it passes both checks of Exhibit 5.');
    expect(explain(first.secret + 1n, first)).toBe(
      'm·P is not Q: The lab’s independent verifier multiplied P by your number and got a different point.');
    expect(explain(second.secret + 1n, second)).toBe(
      'm·P is not Q: The lab’s independent verifier multiplied P by your number and got a different point. This curve has p + 2 = h·n points, not p, so it passes both checks of Exhibit 5. Smart’s lift finds no logarithm on such a curve.');
    for (const target of [first, second]) {
      expect(explain(target.secret + target.n, target)).toBe(
        'Right point, but the number is too large: Your number times P is Q, but the number is not smaller than n. Return m mod n, which is smaller than n.');
      // A number that is both wrong and too large is called wrong.
      expect(explain(target.secret + target.n + 1n, target)).toMatch(/^m·P is not Q/);
    }
  });

  it('stops the game on a wrong return type, a wrong length, an argument to info() or too many calls', async () => {
    const target = targetOf('smart-lift', game('smart-lift'));
    const played = createSmartLiftChallenge('smart-lift', { target });
    expect(played.parseResult(toBytes(258n))).toBe(258n);
    expect(played.parseResult(fromHex(game('smart-lift').answer_hex))).toBe(target.secret);
    const kinds: [unknown, string][] = [
      [7, 'a number'], ['7', 'text'], [true, 'True or False'], [[1, 2], 'a list'], [{ m: 7 }, 'a dictionary'], [null, 'nothing'],
    ];
    for (const [wrong, said] of kinds) {
      expect(() => played.parseResult(wrong)).toThrow(`must return your number m as bytes, but it returned ${said}. Use m.to_bytes(16, "big").`);
    }
    for (const length of [0, 15, 17, 32]) {
      expect(() => played.parseResult(new Uint8Array(length))).toThrow(`exactly 16 bytes, but it returned ${length}. Use m.to_bytes(16, "big").`);
    }
    // A call with nothing between the parentheses arrives as an empty list.
    for (const empty of [[], null, undefined]) expect(await played.oracles.info(empty)).toMatchObject({ h: '1' });
    for (const argument of ['p', 0, false, [[]], {}, new Uint8Array()]) {
      const strict = createSmartLiftChallenge('smart-lift', { target });
      await expect(strict.oracles.info(argument)).rejects.toThrow(/nothing between the parentheses/);
      await expect(strict.oracles.info(null)).rejects.toThrow(/ended/);
    }
    // The call limit comes first, and then the argument, as in the kit.
    for (const ninthCall of [null, 'p']) {
      const busy = createSmartLiftChallenge('smart-lift', { target });
      for (let call = 0; call < INFO_LIMIT; call += 1) await busy.oracles.info(null);
      await expect(busy.oracles.info(ninthCall)).rejects.toThrow(/at most 8 calls/);
    }
  });

  it('records the secret, the answer and both checks of Exhibit 5 after the game', async () => {
    for (const exercise of EXERCISES) {
      const line = game(exercise);
      const { p, a4, a6, n, h, P, Q, m } = line;
      const facts = {
        exercise, p, a4, a6, n, h, P, Q, secret_m: m,
        anomalous_n_equals_p: exercise === 'smart-lift',
        passes_both_checks_of_exhibit_5: exercise === 'not-anomalous',
      };
      const won = createSmartLiftChallenge(exercise, { target: targetOf(exercise, line) });
      expect((await won.finish(won.parseResult(fromHex(line.answer_hex)))).record).toEqual({
        ...facts, returned_number: m, right_point: true, in_range: true,
      });
      const lost = createSmartLiftChallenge(exercise, { target: targetOf(exercise, line) });
      const outcome = await lost.finish(big(m) + big(n));
      // The right point with a number that is too large is a loss in the game itself, not only in the record.
      expect(outcome).toMatchObject({ won: false, title: 'Right point, but the number is too large' });
      expect(outcome.record).toEqual({
        ...facts, returned_number: String(big(m) + big(n)), right_point: true, in_range: false,
      });
    }
  });
});
