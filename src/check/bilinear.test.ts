/**
 * The independent pairing checker of Exhibit 7.
 *
 * Expected values come from scripts/derive-miller-kat.py, a separate Python
 * program that shares no code with src/ (run `python3 -I
 * scripts/derive-miller-kat.py`); α on the 16-bit instance is also the value
 * src/attack/pairing.test.ts pins from a third implementation. None is read off
 * this module.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkerTate, checkerTateUndistorted, checkerWeil, checkPairing, checkerMultiply, type E2 } from './bilinear';
import { MILLER_SMALL, MOV_INSTANCES } from '../data/published';

const SMALL = MILLER_SMALL;
const MOV16 = MOV_INSTANCES[0];

const KAT = {
  small: { alpha: [7n, 9n], unreducedSelf: [24n, 0n], weil: [18n, 8n] },
  mov16: { alpha: [27820n, 160710n], unreducedSelf: [87015n, 0n], weil: [109519n, 93597n] },
} as const;

const asPair = (x: E2): bigint[] => [x[0], x[1]];

describe('the independent pairing checker', () => {
  it('imports nothing from src/attack/ (the separation rule of src/check/verify.ts, applied here)', () => {
    const source = readFileSync(new URL('./bilinear.ts', import.meta.url), 'utf8');
    const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
    expect(imports).toEqual(['../ec/curve']);
  });

  it('11·P = O on the small instance (y² = x³ + x over F_43), so the instance certifies itself', () => {
    expect(checkerMultiply({ p: SMALL.p, a4: 1n }, SMALL.n, SMALL.P)).toBeNull();
    expect(checkerMultiply({ p: SMALL.p, a4: 1n }, 1n, SMALL.P)).not.toBeNull();
    expect((SMALL.p + 1n) % SMALL.n).toBe(0n);
  });

  for (const [name, inst, kat] of [['small', SMALL, KAT.small], ['16-bit', MOV16, KAT.mov16]] as const) {
    describe(`${name} instance: p = ${inst.p}, n = ${inst.n}`, () => {
      it('t(P, φ(P)) with every vertical dropped equals the reference value from the Python derivation', () => {
        expect(asPair(checkerTate(inst, inst.P, inst.P).value)).toEqual(kat.alpha);
      });

      it('e_n(P, φ(P)) in Miller’s form equals the reference value from the Python derivation', () => {
        expect(asPair(checkerWeil(inst, inst.P, inst.P).value)).toEqual(kat.weil);
      });

      it('without the distortion map t(P, P) is 1, from an unreduced value that lies in F_p and is not 1', () => {
        const { unreduced, value } = checkerTateUndistorted(inst, inst.P, inst.P);
        expect(asPair(unreduced)).toEqual(kat.unreducedSelf);
        expect(asPair(value)).toEqual([1n, 0n]);
      });

      it('every check holds with the distortion map, for several (a, b, c)', () => {
        for (const [a, b, c] of [[2n, 3n, 4n], [5n, 7n, 9n], [inst.n - 1n, inst.n - 2n, 1n]]) {
          const report = checkPairing({ ...inst, a, b, c, distortion: true });
          expect(report.ok).toBe(true);
          if (!report.ok) return;
          expect(report.checks.map((k) => k.id)).toEqual([
            'tate-bilinear', 'tate-additive', 'tate-order', 'tate-nondegenerate', 'weil-bilinear', 'weil-order', 'weil-nondegenerate',
          ]);
          for (const k of report.checks) expect(k.ok, `${k.id} with a = ${a}, b = ${b}, c = ${c}`).toBe(true);
        }
      });

      it('without the distortion map every check it runs still holds, and the pairing is 1 (the fixture)', () => {
        const report = checkPairing({ ...inst, a: 3n, b: 5n, c: 2n, distortion: false });
        expect(report.ok).toBe(true);
        if (!report.ok) return;
        expect(report.checks.map((k) => k.id)).toEqual(['tate-bilinear', 'tate-additive', 'tate-order']);
        for (const k of report.checks) expect(k.ok, k.id).toBe(true);
        expect(asPair(report.base.value)).toEqual([1n, 0n]);
        expect(report.weil).toBeNull();
      });
    });
  }

  it('the bilinearity check bites: the wrong exponent (a instead of ab) is a failed comparison, not a pass', () => {
    const inst = SMALL;
    const e = checkerTate(inst, inst.P, inst.P).value;
    const a = 3n;
    const b = 4n;
    const aP = checkerMultiply({ p: inst.p, a4: 1n }, a, inst.P)!;
    const bP = checkerMultiply({ p: inst.p, a4: 1n }, b, inst.P)!;
    const left = checkerTate(inst, aP, bP).value;
    let wrong: E2 = [1n, 0n];
    for (let i = 0n; i < a; i++) wrong = [(wrong[0] * e[0] - wrong[1] * e[1]) % inst.p, (wrong[0] * e[1] + wrong[1] * e[0]) % inst.p];
    wrong = [((wrong[0] % inst.p) + inst.p) % inst.p, ((wrong[1] % inst.p) + inst.p) % inst.p];
    expect(left).not.toEqual(wrong);
    const report = checkPairing({ ...inst, a, b, c: 2n, distortion: true });
    expect(report.ok && report.checks[0].ok).toBe(true);
  });

  describe('fails closed', () => {
    it('refuses p ≡ 1 (mod 4)', () => {
      expect(checkPairing({ p: 41n, n: 7n, P: { x: 1n, y: 1n }, a: 1n, b: 1n, c: 1n, distortion: true })).toMatchObject({ ok: false, refused: expect.stringMatching(/p ≡ 1/) });
    });
    it('refuses an n that does not divide p + 1', () => {
      expect(checkPairing({ ...SMALL, n: 7n, a: 1n, b: 1n, c: 1n, distortion: true })).toMatchObject({ ok: false, refused: expect.stringMatching(/does not divide/) });
    });
    it('refuses a point off the curve', () => {
      expect(checkPairing({ ...SMALL, P: { x: 1n, y: 1n }, a: 1n, b: 1n, c: 1n, distortion: true })).toMatchObject({ ok: false, refused: expect.stringMatching(/not on/) });
    });
    it('refuses a point whose order is not n', () => {
      // (0, 0) is on every y² = x³ + x and has order 2.
      expect(checkPairing({ ...SMALL, P: { x: 0n, y: 0n }, a: 1n, b: 1n, c: 1n, distortion: true })).toMatchObject({ ok: false, refused: expect.stringMatching(/order n/) });
    });
    it('refuses a scalar of 0 or n', () => {
      expect(checkPairing({ ...SMALL, a: 0n, b: 1n, c: 1n, distortion: true })).toMatchObject({ ok: false, refused: expect.stringMatching(/a = 0/) });
      expect(checkPairing({ ...SMALL, a: 1n, b: SMALL.n, c: 1n, distortion: true })).toMatchObject({ ok: false, refused: expect.stringMatching(/b = 11/) });
    });
  });
});
