# Exhibit 7 — Miller lines and bilinearity: decisions

Roadmap row: *Weak Curves | Miller-loop line functions and bilinearity checks | replaces Miller Loop (46 papers).*
This is an extension of the live lab, not a rebuild. It adds one tab and leaves Exhibits 1–6 and the
Challenge as they were, apart from the Challenge's strip number (07 → 08).

## Baseline before any change (2027-01-01, commit e89042c, port 4787, workers = 1)

| Suite | Result |
|---|---|
| Vitest | 119 passed, 13 files |
| Python kit, `python3` and CPython 3.14 | 20 + 20 passed |
| Maintenance controls | 17 passed |
| Playwright (a11y + claims + challenge) | 45 passed (2 + 27 + 16) |
| `mutations/run.mjs` | 9 / 9 killed |
| `scripts/check-challenge-mutations.mjs` | 53 / 53 caught |
| `reading:check`, `npm run build` | pass |

Nothing was red before the change. The lab has no size budget file; the first-paint JavaScript was 56.9 kB
(21.9 kB gzipped).

**One infrastructure change came before the baseline.** The Playwright port was a literal 4236 in three
slots, and a maintenance control pinned the literal. A shared machine needed the preview on 4787, so
`playwright.config.ts` now reads `const PORT = process.env.LAB_PORT ?? '4236'` and uses it in every slot,
and the control asserts that form (default 4236, `--strictPort`, never 4173). CI never sets `LAB_PORT`,
so CI and every default run stay on 4236. This follows crypto-lab-lll-break, which already does the same.

## Final run after the change (same machine, port 4787, workers = 1)

| Suite | Baseline | After |
|---|---|---|
| Vitest | 119 (13 files) | 146 (14 files) |
| Python kit, `python3` and CPython 3.14 | 20 + 20 | 20 + 20 |
| Maintenance controls | 17 | 17 |
| Playwright a11y / claims / challenge | 2 / 27 / 16 = 45 | 2 / 35 / 16 = 53 |
| `mutations/run.mjs` | 9 / 9 | 16 / 16 |
| Challenge mutations | 53 / 53 | 53 / 53 |
| `reading:check`, build | pass | pass |

Every test that existed before still passes. Three existing tests had to follow the new tab. The
arrival gate now counts 8 tabs and lists `miller` among the unrendered panels. The Challenge tab test
expects "08 Challenge", and ArrowLeft from the Challenge now lands on `#tab-miller`. The a11y walk scans
five new Exhibit 7 states before it reaches the Challenge.

## What the panel shows

Exhibit 7 ("Miller lines") opens the Miller loop that Exhibit 4 runs as a single step, on two instances:
y² = x³ + x over F_43 with n = 11 (generated for this lab, small enough to check by hand) and the 16-bit
instance of Exhibit 4. Six steps:

1. **The chain**: the bits of n and the multiples j of P the double-and-add chain passes through.
2. **The lines**: one table row per step with T = jP, the tangent or chord as an equation over F_p, its
   value at φ(P) as a + b·i, the vertical x = x_{T+S} and its value at φ(P), and f after the step.
3. **The divisor**: div f_j = j(P) − (jP) − (j − 1)(O) for every j, ending at n(P) − n(O).
4. **Drop the verticals**: the loop again without the denominators. The unreduced values differ; both reduce to
   the same α. Every vertical at φ(P) is shown to lie in F_p, and the exponent is shown as (p − 1) times an integer.
5. **Weil beside Tate**: e_n(P, φ(P)) = (−1)^n f_{n,P}(φ(P)) / f_{n,φ(P)}(P) beside t(P, φ(P)).
6. **Independent checks**: run by `src/check/bilinear.ts`, not by the pairing code.

## Decisions

- **The verticals are kept in the lab's loop and dropped in a second run of it**, not removed. The lab's
  loop has always kept them, so f is the real value of the Miller function, and Exhibit 4 still shows that
  value. `millerLoop(..., { verticals: false })` is the denominator-free run. The claim is scoped to this
  curve family and this distortion map: each vertical at φ(P) is −x_P − x_{T+S}, which is in F_p, and
  (p² − 1)/n = (p − 1)(p + 1)/n. This is the argument of Barreto, Kim, Lynn and Scott (CRYPTO 2002,
  §5.1, Theorem 3). There it is stated for the curves of their Table 2, and the same argument applies
  word for word to y² = x³ + x with φ(x, y) = (−x, i·y). The page states the argument and does not
  attribute it to a table row that does not list this curve.
- **The negative claim is degeneracy, not denominator elimination.** The brief offered "the unreduced Miller
  value differs and yet the reduced pairing agrees" as a candidate. That sentence is true, and the page shows it
  with a verdict, but it describes the construction working rather than a property it fails to provide. The
  §4.1d shape needs a state where every check is green and a property is still missing. Pairing the subgroup
  with itself, without φ, is exactly that: bilinearity, additivity and t^n = 1 all hold, the two
  implementations agree, and t(P, P) = 1, so the pairing carries no logarithm. The sentence is scoped to this
  curve's own order-n subgroup and this pairing. The denominator observation stays as a claim with its own
  verdict (`miller-unreduced`, tone info) and its own mutation.
- **t(P, P) is computed at the divisor (P + R) − (R) with R = (0, 0).** P lies in the support of f_{n,P}, so
  the point form cannot evaluate it. R has order 2 and n is odd, so no multiple of P equals R or −(P + R)
  and no factor vanishes. The unreduced value is shown, and it is in F_p but not 1, so the 1 comes from
  the final power and not from a loop that never ran.
- **Checks are a separate implementation** (`src/check/bilinear.ts`). It imports only a type from
  `src/ec/curve` (a unit test and a maintenance control assert this), and it takes a different route to
  every value: F_{p²} as pairs with Fermat inversion, the Miller chain over F_p with closed-form line values at
  φ(Q), no verticals in the Tate loop, the power p − 1 taken as w̄/w, and the Weil pairing's second function
  evaluated from the twisted F_p chain rather than from F_{p²} point additions. The panel also compares the
  checker's value with the pairing code's (`miller-agree`). The e2e claims suite carries a third
  implementation (generic F_{p²} points, textbook Miller loop with verticals) and recomputes every line,
  every f, the Weil pairing, the bilinearity sides and the fixture.
- **The Weil pairing is included** (item 3 of the row). It stays small because it reuses the existing Miller
  loop: `weilPairing` is ten lines in `src/attack/pairing.ts`. The checker verifies its bilinearity, order and
  non-degeneracy. The page computes both pairings and states that they are different maps. It does not claim any
  relation between them.
- **Exhibit 7 is lazy-loaded** in its own chunk, like the Challenge. First-paint JavaScript grew only by
  the shared pairing functions (56.9 → 58.2 kB, 21.9 → 22.3 kB gzipped). The panel chunk is 16.7 kB
  (7.1 kB gzipped). No limit was raised; the lab has none.
- **The tab goes after Exhibit 6**, as 07, with the Challenge moving to 08. Putting it after Exhibit 4 would
  have renumbered Exhibits 5 and 6. Those numbers are cited throughout the README, the Challenge text, the
  Python kit and the claims titles, and the roadmap row asks for no such change.
- **Random a, b, c** are drawn with `crypto.getRandomValues` (through `src/secret/random.ts`) and printed.
  The claims suite recomputes both sides from the printed values. c is redrawn if it is n − 1, because
  P + (n − 1)P = O has no pairing value.

## Known-answer values and their sources

- **Published:** the Weil pairing e_5(P, Q) = 242 on y² = x³ + 30x + 34 over F_631 with P = (36, 60) and
  Q = (121, 387). This is the worked example Example 5.43 of Hoffstein, Pipher and Silverman, *An
  Introduction to Mathematical Cryptography* (Springer, 2008, doi:10.1007/978-0-387-77993-5). **I did not
  read the book page.** A title search of the owner's Drive paper library found no copy of it, nor of Washington's
  *Elliptic Curves* or of Menezes's *Elliptic Curve Public Key Cryptosystems*. The inputs and the label "Example 5.43 in IMC" come from a
  public SageMath example script and a sage-support thread. In that thread John Cremona reports that Sage's
  own `weil_pairing` returns 242 for these inputs. The lab's Miller-form Weil pairing and the independent
  Python script both return 242. Someone with the book should confirm the page number and the printed value.
  Until then the value is used only in a unit test, never on the page.
- **Derived independently:** every other expected value: the five line rows of the small instance; f with and
  without verticals; α, the Weil pairing and the unreduced t(P, P) on both instances; and e_5(3P, 4Q) = 512 on
  the same F_631 curve. They come from `scripts/derive-miller-kat.py`, plain Python that shares no code with
  `src/` and refuses to print unless it reproduces 242 first. The 16-bit α it derives equals the value that
  `src/attack/pairing.test.ts` already pinned from a third, earlier implementation.

## Mutations added (all in `mutations/registry.json`, driven by `mutations/run.mjs`)

| id | file | owning test |
|---|---|---|
| miller-slope-drops-a4 | src/attack/pairing.ts | Vitest: HPS Example 5.43 (e_5 = 242) |
| miller-line-evaluated-from-wrong-point | src/attack/pairing.ts | claims: each Miller line on screen… |
| verticals-survive-elimination | src/attack/pairing.ts | claims: the unreduced Miller values differ… |
| weil-sign-dropped | src/attack/pairing.ts | claims: the Weil pairing on screen is… |
| checker-frobenius-dropped | src/check/bilinear.ts | Vitest: t(P, φ(P)) with every vertical dropped… |
| checker-twist-sign | src/check/bilinear.ts | Vitest: e_n(P, φ(P)) in Miller's form… |
| fixture-evaluates-off-fp | src/check/bilinear.ts | claims: negative claim, Exhibit 7, fixture |

## Not done

- The HPS page citation is unverified, as described above.
- The optimal-ate and other shortened loops, projective coordinates and fast final exponentiation are named as
  non-goals on the page and not built.
