/**
 * The expected α and β below are a reference table computed OUTSIDE this
 * repository, with a separate implementation of the reduced Tate pairing and
 * the distortion map φ(x, y) = (−x, i·y), and written (a, b) for a + b·i.
 *
 * No publication prints these instances, so the table alone would be a weak
 * oracle — it could only say this code still agrees with one other program.
 * What makes them trustworthy is the SELF-CERTIFYING checks beside it: l·P = R
 * by scalar multiplication, n·P = O, α^n = 1, α ≠ 1, β = α^l and bilinearity,
 * none of which depends on the table being right.
 */
import { describe, expect, it } from 'vitest';
import { distort, embed, finalExponent, isOnCurveFp2, millerLoop, mulFp2, reducedTate, reducedTateAtDivisor, weilPairing } from './pairing';
import { mul } from '../ec/curve';
import { isProbablePrime } from '../ec/field';
import { makeFp2 } from '../ec/fp2';
import { HPS_WEIL_EXAMPLE, MILLER_SMALL, MOV_INSTANCES } from '../data/published';
import { randomScalar } from '../secret/random';
import { seededSource } from '../testing/seeded';

const EXPECTED = {
  16: { alpha: [27820n, 160710n], beta: [55878n, 188177n] },
  24: { alpha: [38899672n, 2644463n], beta: [20380735n, 43044064n] },
  32: { alpha: [9379033143n, 15056693963n], beta: [33616345526n, 4406022279n] },
} as const;

describe('the reduced Tate pairing with the distortion map', () => {
  for (const instance of MOV_INSTANCES) {
    const { bits, p, n, P, R, secret } = instance;
    const curve = { p, a4: 1n };
    const weierstrass = { p, a2: 0n, a4: 1n, a6: 0n };

    describe(`n of ${bits} bits: p = ${p}, n = ${n}`, () => {
      it('p is prime and ≡ 3 (mod 4); n is prime and divides p + 1 with the stated cofactor', () => {
        expect(isProbablePrime(p)).toBe(true);
        expect(p % 4n).toBe(3n);
        expect(isProbablePrime(n)).toBe(true);
        expect((p + 1n) % n).toBe(0n);
        expect((p + 1n) / n).toBe(bits === 32 ? 28n : 4n);
      });

      it('n·P = O and l·P = R by scalar multiplication (the self-certifying check)', () => {
        expect(mul(weierstrass, n, P).point).toBeNull();
        expect(mul(weierstrass, secret, P).point).toEqual(R);
      });

      it('φ(P) is on the curve over F_{p²} and has order n', () => {
        const F = makeFp2(p);
        const phi = distort(F, P);
        expect(isOnCurveFp2(F, curve, phi)).toBe(true);
        expect(mulFp2(F, curve, n, phi)).toBeNull();
        expect(mulFp2(F, curve, 1n, phi)).not.toBeNull();
      });

      it(`α = t(P, φ(P)) and β = t(R, φ(P)) match the reference table`, () => {
        const F = makeFp2(p);
        const phi = distort(F, P)!;
        const alpha = reducedTate(F, curve, n, P, phi).value;
        const beta = reducedTate(F, curve, n, R, phi).value;
        expect([alpha.a, alpha.b]).toEqual(EXPECTED[bits].alpha);
        expect([beta.a, beta.b]).toEqual(EXPECTED[bits].beta);
      });

      it('α^n = 1, α ≠ 1, and β = α^l', () => {
        const F = makeFp2(p);
        const phi = distort(F, P)!;
        const alpha = reducedTate(F, curve, n, P, phi).value;
        const beta = reducedTate(F, curve, n, R, phi).value;
        expect(F.isOne(F.pow(alpha, n))).toBe(true);
        expect(F.isOne(alpha)).toBe(false);
        expect(F.eq(F.pow(alpha, secret), beta)).toBe(true);
      });

      it('the final exponent is (p² − 1)/n and the Miller loop has one row per bit plus one per set bit', () => {
        const F = makeFp2(p);
        const phi = distort(F, P)!;
        const result = reducedTate(F, curve, n, P, phi);
        expect(result.exponent).toBe((p * p - 1n) / n);
        const bitString = n.toString(2);
        const ones = bitString.slice(1).split('').filter((b) => b === '1').length;
        expect(result.miller.rows).toHaveLength(bitString.length - 1 + ones);
        expect(result.miller.rows.at(-1)!.T).toBeNull(); // the chain ends at n·P = O
      });
    });
  }

  it('is bilinear: t(aP, φ(P)) = t(P, φ(P))^a for twenty seeded random a on the 16-bit instance', () => {
    const { p, n, P } = MOV_INSTANCES[0];
    const curve = { p, a4: 1n };
    const weierstrass = { p, a2: 0n, a4: 1n, a6: 0n };
    const F = makeFp2(p);
    const phi = distort(F, P)!;
    const alpha = reducedTate(F, curve, n, P, phi).value;
    const source = seededSource(99);
    for (let i = 0; i < 20; i++) {
      const a = randomScalar(n, source);
      const aP = mul(weierstrass, a, P).point;
      const left = reducedTate(F, curve, n, aP, phi).value;
      expect(F.eq(left, F.pow(alpha, a)), `a = ${a}`).toBe(true);
    }
  });

  it('with Q = φ(P) every intermediate x-coordinate of the Miller chain is F_p-rational, so vertical factors lie in F_p', () => {
    const { p, n, P } = MOV_INSTANCES[0];
    const F = makeFp2(p);
    const phi = distort(F, P)!;
    const { rows } = millerLoop(F, { p, a4: 1n }, n, embed(F, P), phi);
    for (const row of rows) {
      if (row.T !== null) {
        expect(row.T.x.b).toBe(0n);
        expect(row.T.y.b).toBe(0n);
      }
    }
    expect(finalExponent(p, n) % (p - 1n)).toBe(0n);
  });

  it('makeFp2 refuses p ≡ 1 (mod 4), where i² + 1 is reducible', () => {
    expect(() => makeFp2(1009n)).toThrow(/p ≡ 3/);
  });
});

/**
 * Exhibit 7 — the lines of the Miller loop, the denominators, the Weil pairing.
 *
 * Reference values: the Weil pairing of Hoffstein, Pipher and Silverman,
 * An Introduction to Mathematical Cryptography (2008), Example 5.43, is 242; the
 * rest come from scripts/derive-miller-kat.py, a separate Python program that
 * shares no code with src/ and reproduces 242 itself before it prints anything.
 */
describe('Exhibit 7: Miller lines, denominator elimination and the Weil pairing', () => {
  const pair = (x: { a: bigint; b: bigint }): bigint[] => [x.a, x.b];

  it('HPS Example 5.43: e_5(P, Q) = 242 on y² = x³ + 30x + 34 over F_631, in Miller’s form (−1)^n f_{n,P}(Q)/f_{n,Q}(P)', () => {
    const { p, a4, n, P, Q, value } = HPS_WEIL_EXAMPLE;
    const F = makeFp2(p);
    const c = { p, a4 };
    const Pe = embed(F, P)!;
    const Qe = embed(F, Q)!;
    expect(mulFp2(F, c, n, Pe)).toBeNull();
    expect(mulFp2(F, c, n, Qe)).toBeNull();
    const e = weilPairing(F, c, n, Pe, Qe);
    expect(e.sign).toBe(-1);
    expect(pair(e.value)).toEqual([value, 0n]);
    // Bilinearity on the same example: 3P = (617, 5), 4Q = (121, 244), and e_5(3P, 4Q) = 242^12 = 512 (derivation script).
    const P3 = mulFp2(F, c, 3n, Pe)!;
    const Q4 = mulFp2(F, c, 4n, Qe)!;
    expect([P3.x.a, P3.y.a, Q4.x.a, Q4.y.a]).toEqual([617n, 5n, 121n, 244n]);
    expect(pair(weilPairing(F, c, n, P3, Q4).value)).toEqual([512n, 0n]);
    expect(pair(F.pow(e.value, 12n))).toEqual([512n, 0n]);
  });

  it('the small instance: every row of the loop for f_{11,P}(φ(P)) — slope, line, vertical, f with and without verticals', () => {
    const { p, n, P } = MILLER_SMALL;
    const F = makeFp2(p);
    const c = { p, a4: 1n };
    const phi = distort(F, P)!;
    const kept = millerLoop(F, c, n, embed(F, P), phi);
    const dropped = millerLoop(F, c, n, embed(F, P), phi, { verticals: false });
    // [kind, T (the point the line is drawn at), slope, line(φP), vertical(φP), f kept, f dropped] from the derivation script.
    const EXPECTED_ROWS = [
      ['double', [31n, 18n], [18n, 0n], [23n, 18n], [8n, 0n], [19n, 13n], [23n, 18n]],
      ['double', [4n, 38n], [8n, 0n], [27n, 18n], [42n, 0n], [10n, 19n], [5n, 31n]],
      ['add', [13n, 19n], [31n, 0n], [12n, 18n], [41n, 0n], [25n, 11n], [18n, 32n]],
      ['double', [14n, 36n], [4n, 0n], [15n, 18n], [24n, 0n], [10n, 23n], [25n, 36n]],
      ['add', [31n, 25n], null, [24n, 0n], null, [25n, 36n], [41n, 4n]],
    ] as const;
    expect(kept.rows).toHaveLength(EXPECTED_ROWS.length);
    kept.rows.forEach((row, i) => {
      const [kind, T, slope, line, vertical, f, g] = EXPECTED_ROWS[i];
      expect(row.kind).toBe(kind);
      expect([row.before!.x.a, row.before!.y.a]).toEqual(T);
      expect(row.slope === null ? null : pair(row.slope)).toEqual(slope);
      expect(pair(row.line)).toEqual(line);
      expect(row.vertical === null ? null : pair(row.vertical)).toEqual(vertical);
      expect(pair(row.f)).toEqual(f);
      expect(pair(dropped.rows[i].f)).toEqual(g);
    });
    // The running multiple: 1 → 2 → 4 → 5 → 10 → 11, the bits of 11 = 1011₂.
    expect(kept.rows.map((r) => r.jAfter)).toEqual([2n, 4n, 5n, 10n, 11n]);
  });

  for (const [name, inst, f, g, alpha, weil] of [
    ['small', MILLER_SMALL, [25n, 36n], [41n, 4n], [7n, 9n], [18n, 8n]],
    ['16-bit', MOV_INSTANCES[0], [4198n, 82500n], [67133n, 132203n], [27820n, 160710n], [109519n, 93597n]],
  ] as const) {
    it(`${name} instance: the unreduced Miller value differs with and without the verticals, and the reduced pairing agrees`, () => {
      const { p, n, P } = inst;
      const F = makeFp2(p);
      const c = { p, a4: 1n };
      const phi = distort(F, P)!;
      const kept = millerLoop(F, c, n, embed(F, P), phi);
      const dropped = millerLoop(F, c, n, embed(F, P), phi, { verticals: false });
      expect(pair(kept.f)).toEqual(f);
      expect(pair(dropped.f)).toEqual(g);
      expect(F.eq(kept.f, dropped.f)).toBe(false);
      const z = finalExponent(p, n);
      expect(pair(F.pow(kept.f, z))).toEqual(alpha);
      expect(pair(F.pow(dropped.f, z))).toEqual(alpha);
      // Why: every vertical evaluated at φ(P) lies in F_p, and p − 1 divides the final exponent.
      for (const row of kept.rows) if (row.vertical !== null) expect(row.vertical.b).toBe(0n);
      expect(z % (p - 1n)).toBe(0n);
    });

    it(`${name} instance: the Weil pairing e_n(P, φ(P)) matches the derivation script, is an n-th root of unity and is not 1`, () => {
      const { p, n, P } = inst;
      const F = makeFp2(p);
      const c = { p, a4: 1n };
      const e = weilPairing(F, c, n, embed(F, P)!, distort(F, P)!);
      expect(pair(e.value)).toEqual(weil);
      expect(F.isOne(F.pow(e.value, n))).toBe(true);
      expect(F.isOne(e.value)).toBe(false);
    });

    it(`${name} instance: without the distortion map t(P, P) = 1 — the unreduced value is in F_p and the final power kills it`, () => {
      const { p, n, P } = inst;
      const F = makeFp2(p);
      const c = { p, a4: 1n };
      const result = reducedTateAtDivisor(F, c, n, P, embed(F, P), embed(F, { x: 0n, y: 0n })!);
      expect(result.unreduced.b).toBe(0n);
      expect(F.isOne(result.unreduced)).toBe(false);
      expect(F.isOne(result.value)).toBe(true);
    });
  }

  it('the divisor form agrees with the point form when Q is off the subgroup: t(P, φ(P)) both ways', () => {
    const { p, n, P } = MILLER_SMALL;
    const F = makeFp2(p);
    const c = { p, a4: 1n };
    const phi = distort(F, P)!;
    const direct = reducedTate(F, c, n, P, phi).value;
    const viaDivisor = reducedTateAtDivisor(F, c, n, P, phi, embed(F, { x: 0n, y: 0n })!).value;
    expect(F.eq(direct, viaDivisor)).toBe(true);
  });
});
