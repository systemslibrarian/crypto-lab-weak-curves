/**
 * The INDEPENDENT pairing checks of Exhibit 7: bilinearity, non-degeneracy and
 * order, for the reduced Tate pairing and the Weil pairing on y² = x³ + a4·x,
 * p ≡ 3 (mod 4), with the distortion map φ(x, y) = (−x, i·y).
 *
 * Like src/check/verify.ts, this module imports nothing from src/attack/ (a
 * source test asserts it) and carries its own arithmetic, so a defect in the
 * lab's pairing code cannot make a check pass by agreeing with itself. It also
 * takes a DIFFERENT ROUTE to every pairing value:
 *
 *   - F_{p²} elements are pairs [a, b] and inverses go through Fermat's little
 *     theorem on the norm, not the extended Euclidean algorithm of fp2.ts;
 *   - the Miller chain is run once over F_p, and each line is evaluated at the
 *     distorted point by a closed formula: at φ(Q) = (−x_Q, i·y_Q) the line
 *     y − y_T − λ(x − x_T) is (λ(x_Q + x_T) − y_T) + y_Q·i;
 *   - the Tate pairing drops every vertical, as Barreto, Kim, Lynn and Scott
 *     (CRYPTO 2002, Theorem 3) allow, so it is a different function
 *     representative from the one the lab's loop computes;
 *   - the final exponent (p² − 1)/n = ((p + 1)/n)·(p − 1) is split, and the
 *     power p − 1 is taken with Frobenius: w^p = w̄ when p ≡ 3 (mod 4), so
 *     w^(p−1) = w̄ / w;
 *   - the Weil pairing's second function f_{n,φ(Q)} is evaluated from the F_p
 *     chain of Q by the twisted formulas (φ maps the slope λ to −i·λ), never by
 *     adding points over F_{p²}.
 *
 * A check is a comparison of two values this module computed. A verdict
 * anywhere in Exhibit 7 that says a check holds is this module's `ok`.
 */
import type { AffinePoint } from '../ec/curve';

/** a + b·i in F_p[i]/(i² + 1). */
export type E2 = readonly [bigint, bigint];

interface Ctx {
  readonly p: bigint;
  readonly a4: bigint;
}

function md(a: bigint, p: bigint): bigint {
  const r = a % p;
  return r < 0n ? r + p : r;
}

function powp(b: bigint, e: bigint, p: bigint): bigint {
  let r = 1n;
  let x = md(b, p);
  while (e > 0n) {
    if (e & 1n) r = (r * x) % p;
    x = (x * x) % p;
    e >>= 1n;
  }
  return r;
}

/** Inverse in F_p by Fermat: a^(p−2). */
function invp(a: bigint, p: bigint): bigint {
  if (md(a, p) === 0n) throw new RangeError('division by zero in F_p');
  return powp(a, p - 2n, p);
}

const e2mul = (x: E2, y: E2, p: bigint): E2 => [md(x[0] * y[0] - x[1] * y[1], p), md(x[0] * y[1] + x[1] * y[0], p)];
const e2conj = (x: E2, p: bigint): E2 => [x[0], md(-x[1], p)];
const e2neg = (x: E2, p: bigint): E2 => [md(-x[0], p), md(-x[1], p)];
function e2inv(x: E2, p: bigint): E2 {
  const ni = invp(x[0] * x[0] + x[1] * x[1], p);
  return [md(x[0] * ni, p), md(-x[1] * ni, p)];
}
function e2pow(x: E2, e: bigint, p: bigint): E2 {
  let r: E2 = [1n, 0n];
  let b = x;
  while (e > 0n) {
    if (e & 1n) r = e2mul(r, b, p);
    b = e2mul(b, b, p);
    e >>= 1n;
  }
  return r;
}
export const e2eq = (x: E2, y: E2): boolean => x[0] === y[0] && x[1] === y[1];
const isOne = (x: E2): boolean => x[0] === 1n && x[1] === 0n;

type Pt = AffinePoint | null;

function padd(c: Ctx, P: Pt, Q: Pt): Pt {
  if (P === null) return Q;
  if (Q === null) return P;
  const { p } = c;
  let l: bigint;
  if (P.x === Q.x) {
    if (md(P.y + Q.y, p) === 0n) return null;
    l = md((3n * P.x * P.x + c.a4) * invp(2n * P.y, p), p);
  } else {
    l = md((Q.y - P.y) * invp(Q.x - P.x, p), p);
  }
  const x = md(l * l - P.x - Q.x, p);
  return { x, y: md(l * (P.x - x) - P.y, p) };
}

/** k·P, right to left. */
export function checkerMultiply(c: Ctx, k: bigint, P: Pt): Pt {
  let r: Pt = null;
  let a = P;
  while (k > 0n) {
    if (k & 1n) r = padd(c, r, a);
    a = padd(c, a, a);
    k >>= 1n;
  }
  return r;
}

/** One step of the F_p chain for n·P: the line drawn at T (through S), its slope, and T + S. */
interface Link {
  readonly T: AffinePoint;
  readonly slope: bigint | null;
  readonly sum: Pt;
  readonly square: boolean;
}

function chain(c: Ctx, n: bigint, P: AffinePoint): Link[] {
  const { p } = c;
  const out: Link[] = [];
  let T: Pt = P;
  const link = (S: AffinePoint, square: boolean): void => {
    if (T === null) throw new RangeError('the chain reached O early: P does not have order n');
    let slope: bigint | null;
    if (T.x === S.x && md(T.y + S.y, p) === 0n) slope = null;
    else if (T.x === S.x) slope = md((3n * T.x * T.x + c.a4) * invp(2n * T.y, p), p);
    else slope = md((S.y - T.y) * invp(S.x - T.x, p), p);
    const sum = padd(c, T, S);
    out.push({ T, slope, sum, square });
    T = sum;
  };
  const bits = n.toString(2);
  for (let i = 1; i < bits.length; i++) {
    link(T as AffinePoint, true);
    if (bits[i] === '1') link(P, false);
  }
  if (T !== null) throw new RangeError('n·P ≠ O: P does not have order n');
  return out;
}

/** An evaluation point in E(F_{p²}) as two F_{p²} coordinates. */
interface At {
  readonly x: E2;
  readonly y: E2;
}

const at = (P: AffinePoint): At => ({ x: [P.x, 0n], y: [P.y, 0n] });
const distorted = (P: AffinePoint, p: bigint): At => ({ x: [md(-P.x, p), 0n], y: [0n, P.y] });

/**
 * Miller's function for the chain of P, evaluated at X. `twisted` evaluates
 * instead the function of φ(P), whose chain is φ of this one: the line through
 * φ(T) is y − i·y_T + i·λ·(x + x_T), and the vertical through φ(U) is x + x_U.
 */
function millerValue(c: Ctx, links: Link[], X: At, opts: { verticals: boolean; twisted: boolean }): E2 {
  const { p } = c;
  let f: E2 = [1n, 0n];
  for (const k of links) {
    const xT = opts.twisted ? md(-k.T.x, p) : k.T.x;
    let line: E2;
    if (k.slope === null) {
      line = [md(X.x[0] - xT, p), X.x[1]];
    } else if (!opts.twisted) {
      // y − y_T − λ(x − x_T)
      line = [md(X.y[0] - k.T.y - k.slope * (X.x[0] - xT), p), md(X.y[1] - k.slope * X.x[1], p)];
    } else {
      // y − i·y_T + i·λ·(x + x_T): the twisted slope is −i·λ.
      const iLam: E2 = [0n, k.slope];
      const tail = e2mul(iLam, [md(X.x[0] - xT, p), X.x[1]], p);
      line = [md(X.y[0] + tail[0], p), md(X.y[1] - k.T.y + tail[1], p)];
    }
    let factor = line;
    if (opts.verticals && k.sum !== null) {
      const xU = opts.twisted ? md(-k.sum.x, p) : k.sum.x;
      factor = e2mul(line, e2inv([md(X.x[0] - xU, p), X.x[1]], p), p);
    }
    f = e2mul(k.square ? e2mul(f, f, p) : f, factor, p);
  }
  return f;
}

/** w^((p² − 1)/n) as (w^((p+1)/n))^(p−1), the power p − 1 taken as w̄ / w. */
function finalPower(w: E2, p: bigint, n: bigint): E2 {
  const t = e2pow(w, (p + 1n) / n, p);
  return e2mul(e2conj(t, p), e2inv(t, p), p);
}

export interface PairingInstance {
  readonly p: bigint;
  readonly n: bigint;
  readonly P: AffinePoint;
}

const ctxOf = (inst: PairingInstance): Ctx => ({ p: inst.p, a4: 1n });

/** t(A, φ(B)) for A, B in the order-n subgroup of E(F_p): denominator-free Miller loop, then the final power. */
export function checkerTate(inst: PairingInstance, A: AffinePoint, B: AffinePoint): { readonly unreduced: E2; readonly value: E2 } {
  const c = ctxOf(inst);
  const unreduced = millerValue(c, chain(c, inst.n, A), distorted(B, inst.p), { verticals: false, twisted: false });
  return { unreduced, value: finalPower(unreduced, inst.p, inst.n) };
}

/** The auxiliary point of the divisor (B + R) − (R): the 2-torsion point (0, 0), which no multiple of P equals. */
const AUX: AffinePoint = { x: 0n, y: 0n };

/**
 * t(A, B) WITHOUT the distortion map, for A, B both in the order-n subgroup of
 * E(F_p). B lies in the support of f_{n,A}, so the function is evaluated at the
 * divisor (B + R) − (R) with R = (0, 0).
 */
export function checkerTateUndistorted(inst: PairingInstance, A: AffinePoint, B: AffinePoint): { readonly unreduced: E2; readonly value: E2 } {
  const c = ctxOf(inst);
  const links = chain(c, inst.n, A);
  const shifted = padd(c, B, AUX);
  if (shifted === null) throw new RangeError('B + R = O');
  const num = millerValue(c, links, at(shifted), { verticals: true, twisted: false });
  const den = millerValue(c, links, at(AUX), { verticals: true, twisted: false });
  const unreduced = e2mul(num, e2inv(den, inst.p), inst.p);
  return { unreduced, value: finalPower(unreduced, inst.p, inst.n) };
}

/** e_n(A, φ(B)) = (−1)^n f_{n,A}(φ(B)) / f_{n,φ(B)}(A), both with their verticals. */
export function checkerWeil(inst: PairingInstance, A: AffinePoint, B: AffinePoint): { readonly fA: E2; readonly fB: E2; readonly value: E2 } {
  const c = ctxOf(inst);
  const { p, n } = inst;
  const fA = millerValue(c, chain(c, n, A), distorted(B, p), { verticals: true, twisted: false });
  const fB = millerValue(c, chain(c, n, B), at(A), { verticals: true, twisted: true });
  const ratio = e2mul(fA, e2inv(fB, p), p);
  return { fA, fB, value: n % 2n === 0n ? ratio : e2neg(ratio, p) };
}

export interface PairingCheck {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  /** The two sides compared (for non-degeneracy: the value and 1). */
  readonly left: E2;
  readonly right: E2;
}

export interface CheckInput extends PairingInstance {
  /** Scalars for bilinearity, and c for additivity in the first argument (P′ = c·P). */
  readonly a: bigint;
  readonly b: bigint;
  readonly c: bigint;
  /** true: pair against φ(·); false: pair the subgroup against itself (the Exhibit 7 fixture). */
  readonly distortion: boolean;
}

export type CheckReport =
  | { readonly ok: false; readonly refused: string }
  | {
      readonly ok: true;
      readonly checks: PairingCheck[];
      /** e(P, P) or e(P, φ(P)) as this module computed it, before and after the final power. */
      readonly base: { readonly unreduced: E2; readonly value: E2 };
      readonly weil: E2 | null;
    };

function refuseReason(input: CheckInput): string | null {
  const { p, n, P, a, b, c } = input;
  if (p % 4n !== 3n) return `p ≡ ${p % 4n} (mod 4): the checks need p ≡ 3 (mod 4)`;
  if (n < 3n || (p + 1n) % n !== 0n) return `n = ${n} does not divide p + 1`;
  if (md(P.y * P.y - P.x * P.x * P.x - P.x, p) !== 0n) return 'P is not on y² = x³ + x';
  if (checkerMultiply({ p, a4: 1n }, n, P) !== null) return 'n·P ≠ O: P does not have order n';
  for (const [name, v] of [['a', a], ['b', b], ['c', c]] as const) {
    if (v < 1n || v >= n) return `${name} = ${v} is outside 1 … n − 1`;
  }
  return null;
}

/**
 * Run every check on one instance. With `distortion` the pairing is
 * e(X, φ(Y)); without it, t(X, Y) on the subgroup itself, where the checks
 * still hold and the value is 1.
 */
export function checkPairing(input: CheckInput): CheckReport {
  const problem = refuseReason(input);
  if (problem !== null) return { ok: false, refused: problem };
  const { p, n, P, a, b, c } = input;
  const ctx: Ctx = { p, a4: 1n };
  const mulP = (k: bigint): AffinePoint => checkerMultiply(ctx, k, P) as AffinePoint;
  const aP = mulP(a);
  const bP = mulP(b);
  const cP = mulP(c);
  const sum = padd(ctx, P, cP);
  const tate = (X: AffinePoint, Y: AffinePoint): E2 =>
    (input.distortion ? checkerTate(input, X, Y) : checkerTateUndistorted(input, X, Y)).value;
  const base = input.distortion ? checkerTate(input, P, P) : checkerTateUndistorted(input, P, P);
  const e = base.value;
  const one: E2 = [1n, 0n];
  const checks: PairingCheck[] = [];
  const push = (id: string, label: string, left: E2, right: E2): void => {
    checks.push({ id, label, ok: e2eq(left, right), left, right });
  };
  const arg = input.distortion ? 'φ(' : '';
  const close = input.distortion ? ')' : '';
  push('tate-bilinear', `t(aP, ${arg}bP${close}) = t(P, ${arg}P${close})^(ab)`, tate(aP, bP), e2pow(e, a * b, p));
  if (sum === null) throw new RangeError('P + cP = O, which c < n rules out');
  push('tate-additive', `t(P + P′, ${arg}P${close}) = t(P, ${arg}P${close}) · t(P′, ${arg}P${close}) with P′ = cP`, tate(sum, P), e2mul(e, tate(cP, P), p));
  push('tate-order', `t(P, ${arg}P${close})^n = 1`, e2pow(e, n, p), one);
  let weil: E2 | null = null;
  if (input.distortion) {
    checks.push({ id: 'tate-nondegenerate', label: 't(P, φ(P)) ≠ 1', ok: !isOne(e), left: e, right: one });
    const w = checkerWeil(input, P, P).value;
    weil = w;
    push('weil-bilinear', 'e_n(aP, φ(bP)) = e_n(P, φ(P))^(ab)', checkerWeil(input, aP, bP).value, e2pow(w, a * b, p));
    push('weil-order', 'e_n(P, φ(P))^n = 1', e2pow(w, n, p), one);
    checks.push({ id: 'weil-nondegenerate', label: 'e_n(P, φ(P)) ≠ 1', ok: !isOne(w), left: w, right: one });
  }
  return { ok: true, checks, base, weil };
}
