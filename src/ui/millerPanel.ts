/**
 * Exhibit 7 — Miller lines and bilinearity.
 *
 * Opens the Miller loop that Exhibit 4 ran as one step: every tangent and
 * chord as an equation over F_p, its value at φ(P), the vertical it divides
 * by, the divisor bookkeeping, the verticals dropped (same reduced pairing,
 * different unreduced value), the Weil pairing beside the Tate pairing, and
 * then the pairing checks — run by src/check/bilinear.ts, which shares no code
 * with src/attack/pairing.ts. The fixture of the exhibit's negative claim is
 * the same checks run WITHOUT the distortion map: all of them hold, and the
 * pairing is 1.
 */
import { distort, embed, finalExponent, millerLoop, reducedTate, reducedTateAtDivisor, weilPairing, type MillerRow } from '../attack/pairing';
import { checkPairing, e2eq, type E2 } from '../check/bilinear';
import type { Fp2, Fp2Field } from '../ec/fp2';
import { makeFp2 } from '../ec/fp2';
import { MILLER_SMALL, MOV_INSTANCES } from '../data/published';
import { randomScalar } from '../secret/random';
import { button, claim, controls, field, group, h, nonGoal, note, panelIntro, row, stepper, verdict } from './dom';
import { resultSlot } from './retire';

type Size = 'small' | '16';
type Pairing = 'phi' | 'plain';

export const MILLER_NEGATIVE_CLAIM =
  'Bilinearity alone does not make a pairing useful: without the distortion map, the reduced Tate pairing on this curve’s own order-n subgroup passes every check above and is identically 1, so it carries no logarithm into F_{p²}.';

const INSTANCES: Record<Size, { readonly p: bigint; readonly n: bigint; readonly P: { readonly x: bigint; readonly y: bigint } }> = {
  small: MILLER_SMALL,
  '16': MOV_INSTANCES[0],
};

const e2text = (x: E2): string => `${x[0]} + ${x[1]}·i`;
const e2key = (x: E2): string => `${x[0]},${x[1]}`;

export function renderMillerPanel(root: HTMLElement): void {
  root.append(
    panelIntro(
      '7 · Miller lines and bilinearity',
      'Exhibit 4 used the pairing as a single step. This exhibit opens it. A pairing is built out of straight lines: the double-and-add chain that computes n·P draws one line on the curve at every step — the tangent when it doubles, the chord when it adds — and multiplies that line’s value at a second point into a running number f. When the chain reaches n·P = O, f is a function with a zero of order n at P and a pole of order n at infinity, and one final power turns its value into the pairing.',
      'Then a second, independent program checks the properties the MOV transfer relies on: bilinearity, which carries the logarithm across, and non-degeneracy, without which there is nothing to carry. Switch the distortion map off to see why the second one is not automatic.',
    ),
  );

  let size: Size = 'small';
  let pairing: Pairing = 'phi';
  const key = (): string => `${size}|${pairing}`;

  const sizeButtons = (['small', '16'] as const).map((s) =>
    h('label', { class: 'radio' },
      h('input', { type: 'radio', name: 'miller-size', value: s, id: `miller-size-${s}`, checked: s === size,
        onchange: () => { size = s; slot.sync(key()); } }),
      s === 'small' ? ' p = 43, n = 11 (small enough to check by hand)' : ' the 16-bit instance of Exhibit 4'),
  );
  const pairButtons = (['phi', 'plain'] as const).map((m) =>
    h('label', { class: 'radio' },
      h('input', { type: 'radio', name: 'miller-pair', value: m, id: `miller-pair-${m}`, checked: m === pairing,
        onchange: () => { pairing = m; slot.sync(key()); } }),
      m === 'phi' ? ' pair P with φ(P) (the distortion map)' : ' pair P with P itself (no distortion map)'),
  );
  const run = button('Run the loop and the checks', { id: 'miller-run', primary: true, onclick: () => compute() });

  root.append(
    controls(
      group('Instance', ...sizeButtons),
      group('Pairing the checks run on', ...pairButtons),
      row(run),
    ),
  );

  const slot = resultSlot(root, 'The Miller loop and the checks were retired because the instance or the pairing changed. Run again.');

  root.append(
    nonGoal('an efficient pairing. The loop here is the plain double-and-add Miller loop in affine coordinates, one inversion per step, with no loop shortening (ate, optimal ate), no projective coordinates and no fast final exponentiation.'),
    nonGoal('the general Miller algorithm on arbitrary divisors. The function is evaluated at a point, which Barreto, Kim, Lynn and Scott showed is enough for the reduced Tate pairing; only P paired with P itself needs the divisor (P + R) − (R).'),
    nonGoal('a statement about how the Weil and Tate pairings relate. Both are computed and both are checked; their values differ and the page does not derive one from the other.'),
  );

  function compute(): void {
    const out = h('div', { class: 'output' });
    const inst = INSTANCES[size];
    const { p, n, P } = inst;
    const F = makeFp2(p);
    const c = { p, a4: 1n };
    const phi = distort(F, P)!;
    const kept = millerLoop(F, c, n, embed(F, P), phi);
    const dropped = millerLoop(F, c, n, embed(F, P), phi, { verticals: false });
    const z = finalExponent(p, n);
    const alphaKept = F.pow(kept.f, z);
    const alphaDropped = F.pow(dropped.f, z);
    const weil = weilPairing(F, c, n, embed(F, P)!, phi);
    const lab = reducedTate(F, c, n, P, phi).value;
    const labPlain = reducedTateAtDivisor(F, c, n, P, embed(F, P), embed(F, { x: 0n, y: 0n })!);

    const a = randomScalar(n);
    const b = randomScalar(n);
    let cc = randomScalar(n);
    while (cc === n - 1n) cc = randomScalar(n); // P + (n − 1)P = O has no pairing value
    const report = checkPairing({ p, n, P, a, b, c: cc, distortion: pairing === 'phi' });

    out.append(
      field('Curve', `y² = x³ + x over F_${p} (p ≡ 3 mod 4), subgroup order n = ${n}, P = (${P.x}, ${P.y})`),
      field('φ(P) = (−x, i·y)', `(${F.format(phi.x)}, ${F.format(phi.y)})`),
    );

    const lines: HTMLElement[] = [
      chainStep(n, kept.rows),
      linesStep(F, p, P, kept.rows, dropped.rows),
      divisorStep(n, kept.rows),
      dropStep(F, p, n, z, kept, dropped, alphaKept, alphaDropped),
      weilStep(F, n, weil, alphaKept),
      checksStep(n, a, b, cc, pairing, report, lab, labPlain),
    ];
    const labels = ['THE CHAIN', 'THE LINES', 'THE DIVISOR', 'DROP THE VERTICALS', 'WEIL BESIDE TATE', 'INDEPENDENT CHECKS'];
    out.append(stepper('miller', lines, labels).element);
    slot.show(out, key());
  }

  root.append(note('info', 'The small instance was generated for this lab and certifies itself (11·P = O is asserted by scalar multiplication); the 16-bit instance is Exhibit 4’s. Every row, f value and pairing value on this page is also produced by a separate Python program in the repository (scripts/derive-miller-kat.py), and the unit tests compare the two.'));
  compute();
}

function chainStep(n: bigint, rows: MillerRow[]): HTMLElement {
  const js = ['1', ...rows.map((r) => String(r.jAfter))];
  return h('div', {},
    h('p', {}, `n = ${n} is ${n.toString(2)} in binary. Miller’s loop reads the bits after the leading 1: every bit doubles the running multiple j, and every 1 bit then adds P once more. The running point is T = jP, and the chain ends at n·P = O.`),
    claim('miller-chain', 'Multiples of P the chain passes through', js.join(' → '), { raw: js.join(',') }),
    field('Steps', `${rows.filter((r) => r.kind === 'double').length} doublings and ${rows.filter((r) => r.kind === 'add').length} additions`));
}

function lineEquation(r: MillerRow): string {
  const T = r.before!;
  if (r.slope === null) return `x = ${T.x.a}   (T = −P: the chord is vertical)`;
  const where = r.kind === 'double' ? 'tangent at T' : 'chord through T and P';
  return `y − ${T.y.a} = ${r.slope.a}·(x − ${T.x.a})   (${where})`;
}

function verticalEquation(r: MillerRow): string {
  if (r.vertical === null || r.T === null) return 'none: T + S = O';
  return `x = ${r.T.x.a}`;
}

function linesStep(F: Fp2Field, p: bigint, P: { x: bigint; y: bigint }, rows: MillerRow[], dropped: MillerRow[]): HTMLElement {
  const table = h('table', { class: 'rows-table miller-lines', 'data-claim': 'miller-lines', 'data-value': String(rows.length) },
    h('caption', {}, `Each step over F_${p}: the line, its value at φ(P), the vertical through the new point, and f after the step`),
    h('thead', {}, h('tr', {},
      ...['#', 'step', 'T = jP', 'line l (over F_p)', 'l(φ(P))', 'vertical v', 'v(φ(P))', 'f after the step'].map((t) => h('th', { scope: 'col' }, t)))),
    h('tbody', {}, ...rows.map((r, i) => h('tr', {
      'data-kind': r.kind,
      'data-j': `${r.jBefore},${r.jAfter}`,
      'data-t': r.before === null ? 'O' : `${r.before.x.a},${r.before.y.a}`,
      'data-slope': r.slope === null ? 'none' : F.key(r.slope),
      'data-line': F.key(r.line),
      'data-vertical': r.vertical === null ? 'none' : F.key(r.vertical),
      'data-f': F.key(r.f),
      'data-g': F.key(dropped[i].f),
    },
      h('td', {}, String(r.index)),
      h('td', {}, `${r.kind} (j: ${r.jBefore} → ${r.jAfter})`),
      h('td', {}, r.before === null ? 'O' : `(${r.before.x.a}, ${r.before.y.a})`),
      h('td', {}, lineEquation(r)),
      h('td', {}, F.format(r.line)),
      h('td', {}, verticalEquation(r)),
      h('td', {}, r.vertical === null ? '—' : F.format(r.vertical)),
      h('td', {}, F.format(r.f))))));
  return h('div', {},
    h('p', {}, `A line through two points of the curve meets it in a third. The tangent at T (slope (3x_T² + 1)/(2y_T)) and the chord through T and P (slope (y_P − y_T)/(x_P − x_T)) both have F_${p} coefficients, because every T is a multiple of P. Each is evaluated at φ(P) = (−${P.x}, ${P.y}·i), which is not on any of them, so no value is 0. The vertical x = x_{T+S} through the new point is divided out: f ← f² · l / v at a doubling, f ← f · l / v at an addition.`),
    h('div', { class: 'table-wrap', tabindex: '0', role: 'region', 'aria-label': 'Miller loop lines, verticals and running f' }, table));
}

function divisorStep(n: bigint, rows: MillerRow[]): HTMLElement {
  const items = rows.map((r) => {
    const j = r.jAfter;
    const text = j === n
      ? `f_${j}: ${j}(P) − (O) − ${j - 1n}(O) = ${j}(P) − ${j}(O), since ${j}P = O`
      : `f_${j}: ${j}(P) − (${j}P) − ${j - 1n}(O)`;
    return h('li', { role: 'listitem' }, h('code', {}, text));
  });
  return h('div', {},
    h('p', {}, 'Bookkeeping with divisors, which list a function’s zeros and poles with their orders. The tangent at T has divisor 2(T) + (−2T) − 3(O); the vertical through 2T has (2T) + (−2T) − 2(O); their quotient is 2(T) − (2T) − (O). The chord through T and P and the vertical through T + P give (T) + (P) − (T + P) − (O). So each step keeps f_j with divisor j(P) − (jP) − (j − 1)(O):'),
    h('ol', { class: 'miller-divisors', role: 'list' }, ...items),
    claim('miller-divisor', 'Divisor of f_{n,P} when the chain ends', `${n}(P) − ${n}(O)`, { raw: String(rows.at(-1)?.jAfter ?? 0n) }));
}

function dropStep(
  F: Fp2Field, p: bigint, n: bigint, z: bigint,
  kept: { f: Fp2; rows: MillerRow[] }, dropped: { f: Fp2 },
  alphaKept: Fp2, alphaDropped: Fp2,
): HTMLElement {
  const verticals = kept.rows.filter((r) => r.vertical !== null);
  const inFp = verticals.filter((r) => r.vertical!.b === 0n).length;
  const differ = !F.eq(kept.f, dropped.f);
  const agree = F.eq(alphaKept, alphaDropped);
  return h('div', {},
    h('p', {}, `Now run the same loop again and never divide by a vertical. Each vertical at φ(P) is −x_P − x_{T+S}: both x’s are in F_${p}, so the value is in F_${p}. The final exponent (p² − 1)/n = (p − 1)·(p + 1)/n is a multiple of p − 1, and every non-zero u in F_${p} has u^(p−1) = 1. So the verticals change f and vanish in the pairing (Barreto, Kim, Lynn and Scott, CRYPTO 2002, Theorem 3).`),
    claim('miller-verticals-fp', 'Verticals whose value at φ(P) lies in F_p', `${inFp} of ${verticals.length}`, { raw: `${inFp}/${verticals.length}` }),
    claim('miller-f-kept', 'f_{n,P}(φ(P)) with the verticals', F.format(kept.f), { raw: F.key(kept.f) }),
    claim('miller-f-dropped', 'The same loop with every vertical dropped', F.format(dropped.f), { raw: F.key(dropped.f) }),
    differ
      ? verdict('miller-unreduced', 'info', 'UNREDUCED VALUES DIFFER — f is not yet the pairing', 'Two functions with the same divisor up to F_p factors give two different numbers. Neither number is the pairing.')
      : verdict('miller-unreduced', 'fail', 'UNREDUCED VALUES EQUAL — the verticals were not dropped', 'The two loops produced the same number, so the second one did not leave out the verticals.'),
    field('Final exponent (p² − 1)/n', `${z} = (p − 1) · ${z / (p - 1n)}`),
    claim('miller-alpha-kept', 'With the verticals, raised to (p² − 1)/n', F.format(alphaKept), { raw: F.key(alphaKept) }),
    claim('miller-alpha-dropped', 'Without them, raised to (p² − 1)/n', F.format(alphaDropped), { raw: F.key(alphaDropped) }),
    agree && F.isOne(F.pow(alphaKept, n))
      ? verdict('miller-reduced', 'pass', 'REDUCED VALUES AGREE — the verticals died in the final power', `Both are the same n-th root of unity, t(P, φ(P)), the α of Exhibit 4.`)
      : verdict('miller-reduced', 'fail', 'REDUCED VALUES DISAGREE', 'Dropping the verticals changed the pairing, which the argument above says cannot happen.'),
  );
}

function weilStep(F: Fp2Field, n: bigint, weil: ReturnType<typeof weilPairing>, tate: Fp2): HTMLElement {
  return h('div', {},
    h('p', {}, `The 1991 MOV paper used the Weil pairing. In Miller’s form it is e_n(P, Q) = (−1)^n · f_{n,P}(Q) / f_{n,Q}(P): two Miller loops, one from each side, with the verticals kept, because there is no final power to kill them. Here Q = φ(P); the second loop runs along the chain of φ(P), in F_{p²}.`),
    field('f_{n,P}(φ(P))', F.format(weil.fP)),
    field('f_{n,φ(P)}(P)', F.format(weil.fQ)),
    field('(−1)^n', `${weil.sign} (n = ${n} is ${n % 2n === 0n ? 'even' : 'odd'})`),
    claim('miller-weil', 'Weil pairing e_n(P, φ(P))', F.format(weil.value), { raw: F.key(weil.value) }),
    claim('miller-tate', 'Reduced Tate pairing t(P, φ(P)), for comparison', F.format(tate), { raw: F.key(tate) }),
    field('e_n^n and t^n', `${F.format(F.pow(weil.value, n))} and ${F.format(F.pow(tate, n))}`),
    h('p', {}, 'Both are n-th roots of unity other than 1 — both carry the logarithm into F_{p²} — but they are different numbers from different maps. The checks in the next step test each one on its own terms.'));
}

function checksStep(
  n: bigint, a: bigint, b: bigint, c: bigint, pairing: Pairing,
  report: ReturnType<typeof checkPairing>, lab: Fp2, labPlain: ReturnType<typeof reducedTateAtDivisor>,
): HTMLElement {
  const box = h('div', {},
    h('p', {}, 'These checks are run by a second program (src/check/bilinear.ts) that imports nothing from the pairing code above. It takes another route to every value: the Miller chain over F_p with each line evaluated at φ(Q) by a closed formula, no verticals at all, and the power p − 1 taken as w̄ / w. Each check compares two numbers it computed itself.'),
    claim('miller-a', 'a (drawn with crypto.getRandomValues)', String(a), { raw: String(a) }),
    claim('miller-b', 'b', String(b), { raw: String(b) }),
    claim('miller-c', 'c, for P′ = cP', String(c), { raw: String(c) }),
  );
  if (!report.ok) {
    box.append(verdict('miller-checks', 'fail', 'CHECKS NOT RUN — the input was rejected', report.refused));
    return box;
  }
  for (const k of report.checks) {
    box.append(verdict(`miller-check-${k.id}`, k.ok ? 'pass' : 'fail', `${k.ok ? 'HOLDS' : 'DOES NOT HOLD'}: ${k.label}`,
      h('p', { class: 'verdict-detail' }, h('code', {}, `${e2text(k.left)}  ${k.id.endsWith('nondegenerate') ? 'vs' : '='}  ${e2text(k.right)}`))));
  }
  const checker = report.base.value;
  const labValue: E2 = pairing === 'phi' ? [lab.a, lab.b] : [labPlain.value.a, labPlain.value.b];
  box.append(
    claim('miller-checker-base', pairing === 'phi' ? 't(P, φ(P)) as the checker computed it' : 't(P, P) as the checker computed it', e2text(checker), { raw: e2key(checker) }),
    claim('miller-checker-unreduced', 'The checker’s value before the final power', e2text(report.base.unreduced), { raw: e2key(report.base.unreduced) }),
    e2eq(labValue, checker)
      ? verdict('miller-agree', 'pass', 'TWO IMPLEMENTATIONS AGREE', `The pairing code of this exhibit gives ${e2text(labValue)} for the same pairing.`)
      : verdict('miller-agree', 'fail', 'THE TWO IMPLEMENTATIONS DISAGREE', `The pairing code gives ${e2text(labValue)}; the checker gives ${e2text(checker)}.`),
  );
  if (pairing === 'plain') {
    const allHold = report.checks.every((k) => k.ok);
    const degenerate = checker[0] === 1n && checker[1] === 0n;
    box.append(
      h('p', {}, `Without φ both arguments lie in the curve’s own order-${n} subgroup, and P is in the support of f_{n,P}, so the function is evaluated at the divisor (P + R) − (R) with R = (0, 0). Every line and vertical is then evaluated at an F_p point, so the unreduced value lies in F_p, and the final power sends every element of F_p* to 1.`),
      allHold && degenerate
        ? verdict('miller-degenerate', 'alarm', `BILINEAR, ORDER ${n} — AND DEGENERATE: t(P, P) = 1`,
            'Every check the page runs holds, and the pairing is useless for the MOV transfer: α = 1 generates nothing, so β = α^l has no l to find.')
        : verdict('miller-degenerate', 'fail', 'NOT THE FIXTURE — a check failed or the pairing is not 1', 'Without the distortion map the checks should all hold and the value should be 1.'),
      h('p', { id: 'negative-claim-miller', class: 'negative-claim' }, MILLER_NEGATIVE_CLAIM),
    );
  } else {
    box.append(h('p', { class: 'help' }, 'Now choose “pair P with P itself” and run again: the same checks, without the distortion map.'));
  }
  return box;
}
