/**
 * Miller's algorithm and the reduced Tate pairing on E: y² = x³ + a4·x over
 * F_p, p ≡ 3 (mod 4), evaluated at points of E(F_{p²}).
 *
 * What is computed, precisely:
 *
 *   t(P, Q) = f_{n,P}(Q) ^ ((p² − 1) / n)
 *
 * where f_{n,P} is the Miller function with divisor n(P) − n(O), built
 * incrementally from the lines of the double-and-add chain for n·P, and Q is
 * the image of a point of E(F_p) under the distortion map φ(x, y) = (−x, i·y).
 * This is the REDUCED TATE PAIRING WITH A DISTORTION MAP, not the Weil pairing
 * of the 1991 paper; the page says so. Both are bilinear, both are
 * non-degenerate on the pairs used here, and the transfer of the logarithm is
 * identical. Exhibit 7 also computes the Weil pairing, in Miller's form
 * (`weilPairing` below), beside it.
 *
 * Vertical-line factors are kept in the Miller loop so `f` is the genuine
 * function value. With Q = φ(P) every vertical factor lies in F_p (both x's
 * are F_p-rational), and the final exponent (p² − 1)/n is a multiple of p − 1,
 * so the final exponentiation kills them; the tests check the F_p claim.
 */
import type { Point } from '../ec/curve';
import type { Fp2, Fp2Field } from '../ec/fp2';

/** y² = x³ + a4·x over F_p; a2 = a6 = 0 is what makes the distortion map work. */
export interface PairingCurve {
  readonly p: bigint;
  readonly a4: bigint;
}

export interface Fp2Affine {
  readonly x: Fp2;
  readonly y: Fp2;
}

export type Fp2Point = Fp2Affine | null;

export function embed(F: Fp2Field, P: Point): Fp2Point {
  return P === null ? null : { x: F.el(P.x, 0n), y: F.el(P.y, 0n) };
}

// [extension] point — the pairing interface. `weilPairing` below is the
// quotient of two Miller functions; a MOV run on it would swap it in for
// `reducedTate` in mov.ts, and everything above that layer (the panel)
// consumes only (α, β).
/** φ(x, y) = (−x, i·y): maps E(F_p) into E(F_{p²}) off the F_p-rational subgroup. */
export function distort(F: Fp2Field, P: Point): Fp2Point {
  if (P === null) return null;
  return { x: F.el(-P.x, 0n), y: F.el(0n, P.y) };
}

export function isOnCurveFp2(F: Fp2Field, c: PairingCurve, P: Fp2Point): boolean {
  if (P === null) return true;
  const lhs = F.sqr(P.y);
  const rhs = F.add(F.mul(F.sqr(P.x), P.x), F.mul(F.el(c.a4, 0n), P.x));
  return F.eq(lhs, rhs);
}

export function addFp2(F: Fp2Field, c: PairingCurve, P: Fp2Point, Q: Fp2Point): Fp2Point {
  if (P === null) return Q;
  if (Q === null) return P;
  let lambda: Fp2;
  if (F.eq(P.x, Q.x)) {
    if (F.isZero(F.add(P.y, Q.y))) return null;
    lambda = F.mul(F.add(F.mul(F.el(3n, 0n), F.sqr(P.x)), F.el(c.a4, 0n)), F.inv(F.mul(F.el(2n, 0n), P.y)));
  } else {
    lambda = F.mul(F.sub(Q.y, P.y), F.inv(F.sub(Q.x, P.x)));
  }
  const x3 = F.sub(F.sub(F.sqr(lambda), P.x), Q.x);
  const y3 = F.sub(F.mul(lambda, F.sub(P.x, x3)), P.y);
  return { x: x3, y: y3 };
}

export function mulFp2(F: Fp2Field, c: PairingCurve, k: bigint, P: Fp2Point): Fp2Point {
  let result: Fp2Point = null;
  for (const bit of k.toString(2)) {
    result = addFp2(F, c, result, result);
    if (bit === '1') result = addFp2(F, c, result, P);
  }
  return result;
}

export interface MillerRow {
  readonly index: number;
  readonly kind: 'double' | 'add';
  /** The accumulated f after this step. */
  readonly f: Fp2;
  /** The running multiple T of P after this step. */
  readonly T: Fp2Point;
  /** The point the line was drawn at: T before this step (the tangent for a doubling, the chord to P for an addition). */
  readonly before: Fp2Point;
  /** The multiple j of P that `before` is, and j after the step: f after this step has divisor j(P) − (jP) − (j − 1)(O). */
  readonly jBefore: bigint;
  readonly jAfter: bigint;
  /** The slope of the tangent or chord, or null when the line is vertical (T + S = O). */
  readonly slope: Fp2 | null;
  /** The line l_{T,S} evaluated at Q. */
  readonly line: Fp2;
  /** The vertical v_{T+S} evaluated at Q, or null when T + S = O and there is no vertical to divide by. */
  readonly vertical: Fp2 | null;
}

/** One line of Miller's loop: the line through T and S (tangent when T = S), the vertical through T + S, both at Q. */
export interface LineStep {
  readonly slope: Fp2 | null;
  readonly line: Fp2;
  readonly vertical: Fp2 | null;
  readonly sum: Fp2Point;
}

/**
 * The line l_{T,S} and the vertical v_{T+S}, evaluated at Q. l is
 * y − y_T − λ(x − x_T) with λ the tangent slope (3x_T² + a4)/(2y_T) when
 * T = S and the chord slope (y_S − y_T)/(x_S − x_T) otherwise; v is x − x_{T+S}.
 * The degenerate shape S = −T has the vertical line x − x_T as its "line" and
 * T + S = O, so there is no vertical to divide by.
 */
export function lineStep(F: Fp2Field, c: PairingCurve, T: Fp2Affine, S: Fp2Affine, Q: Fp2Affine): LineStep {
  if (F.eq(T.x, S.x) && F.isZero(F.add(T.y, S.y))) {
    return { slope: null, line: F.sub(Q.x, T.x), vertical: null, sum: null };
  }
  let lambda: Fp2;
  if (F.eq(T.x, S.x)) {
    lambda = F.mul(F.add(F.mul(F.el(3n, 0n), F.sqr(T.x)), F.el(c.a4, 0n)), F.inv(F.mul(F.el(2n, 0n), T.y)));
  } else {
    lambda = F.mul(F.sub(S.y, T.y), F.inv(F.sub(S.x, T.x)));
  }
  const line = F.sub(F.sub(Q.y, T.y), F.mul(lambda, F.sub(Q.x, T.x)));
  const x3 = F.sub(F.sub(F.sqr(lambda), T.x), S.x);
  const y3 = F.sub(F.mul(lambda, F.sub(T.x, x3)), T.y);
  return { slope: lambda, line, vertical: F.sub(Q.x, x3), sum: { x: x3, y: y3 } };
}

export interface MillerOptions {
  /**
   * Keep the vertical denominators v_{T+S}(Q) (the default, so f is the genuine
   * Miller function value). With `false` they are dropped, as Barreto, Kim,
   * Lynn and Scott (CRYPTO 2002, Theorem 3) showed is allowed when Q = φ(P'):
   * each vertical is then in F_p and dies under the final exponentiation. The
   * unreduced value changes; the reduced pairing does not.
   */
  readonly verticals?: boolean;
}

/** f_{n,P}(Q) by Miller's algorithm, with every intermediate value kept for display. */
export function millerLoop(
  F: Fp2Field,
  c: PairingCurve,
  n: bigint,
  P: Fp2Point,
  Q: Fp2Affine,
  options: MillerOptions = {},
): { readonly f: Fp2; readonly rows: MillerRow[] } {
  if (n < 1n) throw new RangeError('n must be positive');
  const keepVerticals = options.verticals ?? true;
  const rows: MillerRow[] = [];
  let f = F.one;
  let T: Fp2Point = P;
  let j = 1n;
  const bits = n.toString(2);
  const apply = (kind: 'double' | 'add', S: Fp2Point, square: boolean): void => {
    // A point whose order divides the chain early (the 2-torsion target of Exhibit 4) reaches O
    // before the last bit; from there a doubling stays at O and an addition restarts at P, and
    // neither contributes a line (the function 1).
    const step: LineStep = T === null || S === null
      ? { slope: null, line: F.one, vertical: null, sum: T === null ? S : T }
      : lineStep(F, c, T, S, Q);
    const factor = keepVerticals && step.vertical !== null ? F.mul(step.line, F.inv(step.vertical)) : step.line;
    f = F.mul(square ? F.sqr(f) : f, factor);
    const jAfter = square ? 2n * j : j + 1n;
    rows.push({ index: rows.length + 1, kind, f, T: step.sum, before: T, jBefore: j, jAfter, slope: step.slope, line: step.line, vertical: step.vertical });
    T = step.sum;
    j = jAfter;
  };
  for (let i = 1; i < bits.length; i++) {
    apply('double', T, true);
    if (bits[i] === '1') apply('add', P, false);
  }
  return { f, rows };
}

/** (p² − 1) / n — requires n | p² − 1, which n | p + 1 guarantees. */
export function finalExponent(p: bigint, n: bigint): bigint {
  const order = p * p - 1n;
  if (order % n !== 0n) throw new RangeError(`n = ${n} does not divide p² − 1`);
  return order / n;
}

export interface TateResult {
  readonly miller: { readonly f: Fp2; readonly rows: MillerRow[] };
  readonly exponent: bigint;
  /** f_{n,P}(Q) ^ ((p² − 1)/n): an n-th root of unity in F_{p²}. */
  readonly value: Fp2;
}

/** The reduced Tate pairing t(P, Q) for P ∈ E(F_p)[n] and Q ∈ E(F_{p²}). */
export function reducedTate(F: Fp2Field, c: PairingCurve, n: bigint, P: Point, Q: Fp2Affine): TateResult {
  const miller = millerLoop(F, c, n, embed(F, P), Q);
  const exponent = finalExponent(c.p, n);
  const value = F.pow(miller.f, exponent);
  return { miller, exponent, value };
}

/**
 * The reduced Tate pairing evaluated at a divisor D_Q = (Q + R) − (R) instead
 * of at the point Q, for when Q lies in the support of f_{n,P} (Q = P, or any
 * multiple of P): t(P, Q) = (f_{n,P}(Q + R) / f_{n,P}(R)) ^ ((p² − 1)/n).
 * R is an auxiliary point outside the order-n subgroup; the value does not
 * depend on which one.
 */
export function reducedTateAtDivisor(
  F: Fp2Field,
  c: PairingCurve,
  n: bigint,
  P: Point,
  Q: Fp2Point,
  R: Fp2Affine,
): { readonly numerator: Fp2; readonly denominator: Fp2; readonly unreduced: Fp2; readonly exponent: bigint; readonly value: Fp2 } {
  const shifted = addFp2(F, c, Q, R);
  if (shifted === null) throw new RangeError('Q + R = O: choose another auxiliary point');
  const numerator = millerLoop(F, c, n, embed(F, P), shifted).f;
  const denominator = millerLoop(F, c, n, embed(F, P), R).f;
  const unreduced = F.mul(numerator, F.inv(denominator));
  const exponent = finalExponent(c.p, n);
  return { numerator, denominator, unreduced, exponent, value: F.pow(unreduced, exponent) };
}

export interface WeilResult {
  /** f_{n,P}(Q) and f_{n,Q}(P), both with their verticals (the Weil pairing has no final exponentiation to kill them). */
  readonly fP: Fp2;
  readonly fQ: Fp2;
  readonly sign: 1 | -1;
  /** e_n(P, Q) = (−1)^n · f_{n,P}(Q) / f_{n,Q}(P): an n-th root of unity. */
  readonly value: Fp2;
}

/**
 * The Weil pairing in Miller's form (J. Cryptology 17(4), 2004):
 * e_n(P, Q) = (−1)^n f_{n,P}(Q) / f_{n,Q}(P), with f the normalised Miller
 * functions, for P, Q of order n with P ≠ Q and neither a multiple of the other.
 */
export function weilPairing(F: Fp2Field, c: PairingCurve, n: bigint, P: Fp2Affine, Q: Fp2Affine): WeilResult {
  const fP = millerLoop(F, c, n, P, Q).f;
  const fQ = millerLoop(F, c, n, Q, P).f;
  const sign: 1 | -1 = n % 2n === 0n ? 1 : -1;
  const ratio = F.mul(fP, F.inv(fQ));
  return { fP, fQ, sign, value: sign === 1 ? ratio : F.neg(ratio) };
}
