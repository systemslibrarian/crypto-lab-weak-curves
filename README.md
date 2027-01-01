# Weak Curves

**ECDLP · Smart's anomalous-curve attack · MOV pairing reduction**

Two elliptic-curve discrete-logarithm breaks, run live in the browser on real (toy-sized) curves: Smart's lifting attack on a trace-one curve, and the MOV reduction on a supersingular curve. The published worked examples are reproduced, every recovered logarithm is re-checked by an independent scalar multiplication, and the two group orders that make a valid-looking curve worthless are computed rather than asserted. A seventh exhibit opens the pairing itself: every line of Miller's loop, the verticals dropped, the Weil pairing beside the Tate pairing, and bilinearity and non-degeneracy checked by a second implementation.

> **Not production cryptography — a teaching demo.** Everything runs in your browser; nothing is transmitted, there is no backend, and the only thing stored is the dark-theme setting. The curves are toy-sized so the arithmetic stays readable. This page proves nothing about any deployed curve beyond the two checks in Exhibit 5.

## What It Is

A big prime field alone does not establish curve security. **The group and subgroup orders can expose weaknesses.** This lab checks two such conditions.

```
#E(F_p) = p + 1 − t          t is the trace of Frobenius

t = 1   ⇒  #E = p            anomalous   → Smart's attack, linear time
n | p^k − 1 for small k      small embedding degree → MOV/Frey–Rück transfer
```

Two attacks are implemented, both hand-rolled so every intermediate value is inspectable:

- **Smart's attack** on a curve with exactly `p` points. Each point is lifted one level up — from arithmetic modulo `p` to arithmetic modulo `p²` — where the group has a hidden *additive* structure. Multiplying by `p` lands in the formal group, where `ψ(S) = −x(S)/y(S)` is a homomorphism onto `pZ/p²Z`, and the logarithm falls out of a single division. Implemented in [`src/attack/smart.ts`](src/attack/smart.ts), after N. P. Smart, *The Discrete Logarithm Problem on Elliptic Curves of Trace One*, Journal of Cryptology **12**(3) (1999) 193–196, in the form J. Monnerat's tutorial (EPFL technical report IC/2002/49, 2002) presents it. The same attack was found independently and in the same period by Satoh and Araki (*Comment. Math. Univ. St. Pauli* **47** (1998) 81–92) and Semaev (*Math. Comp.* **67** (1998) 353–356); SEC 1 calls it the Semaev–Smart–Satoh–Araki attack. One trap is handled explicitly: if the integer curve used for the lift is the *canonical* lift, `ψ(p·P′) ≡ 0` and the division has nothing to divide by. For curves `y² = x³ + b` (j = 0) the lift on the curve's own coefficients is always canonical, so the attack then re-lifts onto `y² = x³ + a2x² + (a4 + k·p)x + (a6 + k·p)` — the same curve modulo `p` — and the stepper shows which lift it used. The tests include A. Miyaji's 128-bit anomalous curves (AUSCRYPT '92), two of which have j = 0.
- **The MOV reduction** on the supersingular family `y² = x³ + x` over `p ≡ 3 (mod 4)`, where `#E = p + 1` and every prime-order subgroup has embedding degree 2. A pairing carries the logarithm off the curve and into `F_{p²}`, where it is solved by baby-step giant-step. Implemented in [`src/attack/pairing.ts`](src/attack/pairing.ts) and [`src/attack/mov.ts`](src/attack/mov.ts), after A. Menezes, T. Okamoto and S. A. Vanstone, *Reducing elliptic curve logarithms to logarithms in a finite field*, IEEE Transactions on Information Theory **39**(5) (1993) 1639–1646.

**One deliberate difference from the 1991/1993 paper, stated on the page as well as here.** MOV uses the **Weil** pairing with an independent torsion point drawn from the extension field. Exhibit 4 computes the **reduced Tate pairing** `t(P, Q) = f_{n,P}(Q)^((p² − 1)/n)` with the **distortion map** `φ(x, y) = (−x, i·y)` on one fixed supersingular family — the usual modern presentation, needing far less machinery. The transfer demonstrated is the same; the pairing computed is not the same one, and the page says which it computed. Exhibit 7 computes the Weil pairing too, in Miller's form `e_n(P, Q) = (−1)^n f_{n,P}(Q)/f_{n,Q}(P)` with `Q = φ(P)`, beside the Tate pairing on the same instance; the MOV run itself still uses the Tate pairing.

**The Challenge.** In a last tab, students write Smart's attack themselves in Python and run it on fresh 128-bit anomalous curves, where trying every secret is far out of reach. The same program then fails on a curve of the same size with p + 2 points, which passes both checks of Exhibit 5.

**Security model.** The attacker is given `(curve, P, Q)` and nothing else. It returns a *candidate* scalar and never a verdict: whether `m·P = Q` is decided by [`src/check/verify.ts`](src/check/verify.ts), which imports nothing from `src/attack/` and carries its own scalar multiplication so a defect in the shared arithmetic cannot make the attack and its check agree by construction. The pairing checks of Exhibit 7 follow the same rule: [`src/check/bilinear.ts`](src/check/bilinear.ts) imports nothing from `src/attack/` and computes every pairing it compares by its own route. Every secret and every random point comes from `crypto.getRandomValues` through rejection sampling. All arithmetic is exact `BigInt`; there is no floating point in any field, curve or pairing operation, and no cryptographic library — every part is the subject.

## Exhibits

1. **Count the points** — Type a prime and the coefficients of `y² = x³ + a₂x² + a₄x + a₆`, and the page counts the points one `x` at a time. It reports `#E`, the trace `t`, the factorisation of `#E`, the largest prime factor `n`, and the embedding degree `k` — the smallest `k` with `p^k ≡ 1 (mod n)` — with a table of `p^k mod n` and an honest "greater than B" when no such `k` exists below the bound. The curve is labelled anomalous, supersingular or neither **from the computed numbers**, never from the preset's name. Fails closed on `p = 2`, `p = 3`, composite `p`, a singular curve, and `p` above the enumeration cap.
2. **Smart's attack, stepped** — Smart's published example over `F_43` and Monnerat's over `F_1019`, one arithmetic step per press: the Hensel lift digit, the check that the lifted point satisfies the curve modulo `p²`, the multiplication by `p − 1`, the two `ψ` values and the slope they are read from, the division — and then a **compute-both-sides comparison**, showing `m·P` as the independent checker recomputed it beside `Q` as given. A third preset is a curve that is *not* anomalous, so the refusal path is one click away and names the counted order.
3. **Find your own anomalous curve** — Pick a prime (or draw one) and the page searches random curves over that field, counting each, until one has exactly `p` points. Then it draws a random base point and a random secret, hands the attacker only the curve and the two points, and lets the independent check decide. The attack's operation count is printed beside the count a generic square-root method would need.
4. **The MOV reduction, stepped** — Three instance sizes (`n` of about 16, 24 and 32 bits). Each step shows a real value: the preconditions checked rather than assumed, the distorted point, the Miller loop accumulating `f` and the running multiple `T` to `n·P = O`, the final exponentiation, `α` and `β` printed as `a + b·i`, the baby-step giant-step search in `F_{p²}`, and the independent check `l·P = R` back on the curve. The target can be the published point, a freshly drawn secret, or the 2-torsion point — which is outside the subgroup and produces **"no logarithm exists"**, never a wrong number.
5. **Is this curve weak?** — The two cheap checks from SEC 1, run live at full size on **P-256** and **secp256k1** with parameters copied from their primary specifications (`n·G = O` is computed on the page, not asserted), and then on this lab's own weak curves, which fail them.
6. **Valid, and broken** — The whole lesson in one panel. A curve passes every line of the ordinary validation checklist — prime field, non-singular, base point on the curve, prime-order subgroup — each as its own green verdict. One press recovers the secret and verifies it. The verdict reads **`VALID CURVE, PRIME ORDER — AND BROKEN`**. The two checks from Exhibit 5 are missing from that checklist *on purpose*, and the page says so: ordinary validity checks do not include them, which is precisely why the standards had to add them.
7. **Miller lines and bilinearity** — The Miller loop that Exhibit 4 runs as one step, opened line by line on `y² = x³ + x` over `F_43` with `n = 11` (small enough to check by hand) and on Exhibit 4's 16-bit instance. Each row shows `T = jP`, the tangent or chord as an equation over `F_p`, its value at `φ(P)` as `a + b·i`, the vertical through the new point and its value, and the running `f`; the divisor bookkeeping `div f_j = j(P) − (jP) − (j − 1)(O)` ends at `n(P) − n(O)`. The loop is run again **without the verticals**: the unreduced value changes, the reduced pairing does not, because every vertical at `φ(P)` lies in `F_p` and `p − 1` divides `(p² − 1)/n` (Barreto–Kim–Lynn–Scott, CRYPTO 2002, Theorem 3). The **Weil pairing** `(−1)^n f_{n,P}(φ(P))/f_{n,φ(P)}(P)` is shown beside the Tate pairing. Then a second implementation, [`src/check/bilinear.ts`](src/check/bilinear.ts), which shares no code with the pairing module, checks `e(aP, φ(bP)) = e(P, φ(P))^(ab)`, `e(P + P′, φ(P)) = e(P, φ(P))·e(P′, φ(P))`, `e^n = 1` and `e ≠ 1` for both pairings, with fresh random `a`, `b`, `c`. Switch the distortion map off and the same checks all still hold — and `t(P, P) = 1`: **`BILINEAR, ORDER n — AND DEGENERATE`**, the exhibit's negative claim.
8. **Challenge** — Write the attack yourself in Python, inside the page, and measure how often it works. See [Challenge: recover m with Smart's lift](#challenge-recover-m-with-smarts-lift).

Each exhibit carries a one-line "what this isn't" note for every non-goal it borders on.

## Challenge: recover m with Smart's lift

The last tab, **Challenge**, is a Python workspace that runs inside the page (Pyodide, in a worker; nothing is sent anywhere). Two exercises use the same game:

1. **Recover m on a curve with exactly p points (Smart's attack).** Every game makes a new prime p of 128 bits, a new curve y² = x³ + a4·x + a6 with exactly p points, a new point P and a new secret m from 1 to n − 1. The program `def recover(oracle) -> bytes:` calls `oracle.info()` (free, at most 8 calls), which returns p, a4, a6, the prime order n of P, the cofactor h and the points P and Q = m·P, every number as decimal text. It returns m as exactly 16 bytes, most significant byte first.
2. **Run the same program on a curve that is not anomalous.** The same game on the other curve of the same family, which has p + 2 = h·n points (n a prime of at least 112 bits, h < 2^16). This curve passes both checks of Exhibit 5.

A game is won when the number is smaller than n **and** the lab's independent verifier ([`src/check/verify.ts`](src/check/verify.ts)) finds that the number times P is Q. A wrong type, a wrong length, an argument to `info()`, a ninth call, an exception or a timeout ends the run as an error, never as a win.

Counting the points of a 128-bit curve by enumeration is out of reach, so the game takes its curves from one family whose number of points is known in advance: primes p = (1 + 19v²)/4 and the curves y² = x³ − 608c²·x + 5776c³ with j = −884736, which have complex multiplication by the integers of Q(√−19) and therefore p or p + 2 points. Each game proves which one it drew by multiplying a point (p·P = O for the first exercise; h·R ≠ O and n·h·R = O for the second). The lab's own functions test the primes, check the curve, draw the point and the secret, run the two checks of Exhibit 5 and judge the answer. The game is in [`src/challenge/smart-lift.ts`](src/challenge/smart-lift.ts).

Predicted results, from the theory: the worked program (Hensel lift, two multiplications by p − 1 modulo p², one division) wins every game of the first exercise; it fails only if the lift is the canonical one, about 1 chance in p. The starter answers m = 1 and wins with a chance of 1 in n − 1, about 2^-127. The control, the worked program without the Hensel step, puts P and Q on two different lifts and wins no game. On the second curve the same program wins no game, because p·P′ is not the point at infinity modulo p. Baby-step giant-step would need about 2^65 curve operations on the first curve and more than 2^56 on the second.

The take-home **Python kit** (`weak-curves-python-kit.zip`, built from [`python/`](python/)) plays the same two games with the Python standard library only: starters, worked solutions, `run_game.py`, an independent `oracle.py` and its own tests. The expected values in [`python/fixtures/smart-lift.json`](python/fixtures/smart-lift.json) were computed with PARI/GP: Monnerat's published example (m = 123), Miyaji's published 128-bit curve, one PARI-counted game of each exercise and two refused twist orders.

## When to Use It

- **Use** it to see why "256-bit prime field" says nothing on its own about the hardness of a discrete logarithm.
- **Use** it to understand what the two domain-parameter checks in SEC 1 and SP 800-186 are actually defending against, and why they are cheap enough that there is no excuse for skipping them.
- **Do NOT** conclude anything about a deployed curve from this page beyond the two checks in Exhibit 5. Passing them rules out exactly the two attacks shown here. It says nothing about twist security, invalid-curve attacks, side channels, small-subgroup cofactors, or the provenance of the parameters.
- **Do NOT** take any code here as production cryptography. It is optimised for transparency, not constant-time safety, and the curves are toy-sized.

## Live Demo

**https://systemslibrarian.github.io/crypto-lab-weak-curves/**

Count a curve's points and watch it be labelled from the numbers. Step through Smart's attack on the 1999 example and see the published lift digits come out. Search for your own anomalous curve, let the page draw a secret you never see, and watch it come back verified. Step the MOV reduction into `F_{p²}` and back. Then open Exhibit 6, read a checklist that is entirely green, and press one button.

## What Can Go Wrong

- **The toy-size honesty statement.** At the sizes a browser can run, the MOV transfer **buys nothing**: baby-step giant-step in `F_{p²}` costs the same `~2√n` as it would on the curve itself, and the page prints both numbers side by side rather than claiming a speed-up. The reduction can be an attack when a sub-exponential finite-field algorithm makes the target logarithm easier than a generic curve search. That advantage depends on the field size and subgroup order; it is not a claim that every elliptic-curve group resists all such methods. Those finite-field algorithms are **named here and not built**. A toy shows the transfer, not the win.
- **Smart's attack is different, and the page says so.** It is genuinely linear-time at any size. What limits this lab is only that anomalous curves of cryptographic size are produced by the complex-multiplication method, which is out of scope. At `p = 43` the attack's operation count and the square-root count happen to be equal; by `p = 1019` the attack is already half the cost, and the gap grows as `√p / log p`.
- **A number is not a logarithm.** Every attack path can return a value that is wrong — a target outside the subgroup, a curve that does not meet the preconditions. Every one of them is reported as a refusal or as "no logarithm exists", because the verdict is produced by a module that re-multiplies the base point and compares *both* coordinates.
- **Point counting by enumeration caps the lab.** `p` is capped at 20,000 for counting and 4,000 for the curve search. Above that the page refuses with the reason and names Schoof's algorithm, rather than appearing to hang.
- **Validation is not security.** Exhibit 6 is a reachable state in which every check the page performs reports success and the discrete logarithm falls anyway. That is the lab's negative claim, and it is asserted as a test, not written as a disclaimer.
- **Bilinearity is not enough.** Exhibit 7's second negative claim: without the distortion map, the reduced Tate pairing on this curve's own order-`n` subgroup passes every bilinearity and order check and is identically 1 — every Miller value is then in `F_p`, and the final power sends all of `F_p*` to 1. Such a pairing carries no logarithm anywhere. The page reaches that state through its controls and the claims suite asserts it.
- **The unreduced Miller value is not the pairing.** Two loops for the same pairing — with and without the verticals — print different `f` and the same `t(P, φ(P))`. Only the final exponentiation makes the number well defined.

## Real-World Usage

The [MOV paper (1993)](https://doi.org/10.1109/18.259647) and the primary validation standards below support this lab's explanation. The [CEO Economy ECC overview (10 December 2026)](https://ceoeconomy.com/article/elliptic-curve-cryptography-explained-ecdsa-bitcoin-quantum) is secondary reading. Its discussion of undisclosed recent findings is separate from the named historical attacks demonstrated here.

Both curve classes are **excluded by the standards**, in clauses that were read before being cited here:

- **SEC 1 v2.0** (21 May 2009) §3.1.1.2.1, *Elliptic Curve Domain Parameters over Fp Validation Primitive*, **step 8**: *"Check that p^B ≢ 1 (mod n) for all 1 ≤ B < 100, and that n ≠ p."* The same two conditions appear as generation constraints in §3.1.1.1. Annex B.1 records that the bound was raised from `B ≥ 20` to `B ≥ 100` in ANSI X9.62 "to provide a large margin for safety", and names both attack families — Menezes–Okamoto–Vanstone and Frey–Rück for the first condition, Semaev–Smart–Satoh–Araki for the second.
- **NIST SP 800-186** (February 2023) Appendix C.1, criteria 4 and 5: *"Each curve E defined over the finite field GF(q) shall have order |E| ≠ q so as to avoid attacks using additive transfers"* and *"Each curve shall have embedding degrees k ≥ 2^10."* The `2^10` bound is a far larger margin than SEC 1's 100; both exclude every curve on this page.

Exhibit 5 runs exactly those two conditions against P-256 ([SP 800-186 §3.2.1.3](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-186.pdf)) and secp256k1 ([SEC 2 v2.0 §2.4.1](https://www.secg.org/sec2-v2.pdf)), computing `n·G` on the page as a check that the parameters were transcribed correctly.

Pairing-friendly curves invert the second condition deliberately: BLS12-381 and BN curves are *chosen* to have a small embedding degree, because the transfer that breaks a signature curve is the mechanism that makes identity-based encryption and BLS signatures possible. Small `k` is a weakness only relative to what you wanted the curve for.

## How to Run Locally

```bash
npm install
npm run dev              # http://localhost:5173/crypto-lab-weak-curves/
npm run build            # maintenance controls + typecheck + production build
npm test                 # 20 Python kit tests, then 146 unit tests (Vitest)
npm run test:maintenance # 17 repository-structure controls
npm run test:a11y        # WCAG 2.1 AA axe gate (builds first)
npm run test:claims      # the claims suite, incl. the negative claim
npm run test:e2e:all     # all three browser projects (a11y, claims, challenge)
npm run test:mutation    # the §4.1c mutation ledger: 16 patches, applied and restored
npm run test:challenge-mutations  # 53 deliberate mistakes in the Challenge game, each caught by a named test
```

## Build & Verify

**236 tests in total** (146 + 17 + 35 + 20 + 16 + 2), all run in CI before any deploy.

- **146 unit tests** (Vitest, colocated `src/**/*.test.ts`), 8 of them for the Challenge game in [`src/challenge/smart-lift.test.ts`](src/challenge/smart-lift.test.ts).
  - **The published worked examples are the reference values.** [`src/attack/smart.test.ts`](src/attack/smart.test.ts) asserts Smart's lift digits (20 and 40), his `ψ` values (19 and 3) and `m = 16`, and Monnerat's (digits 308 and 561, `ψ` values 367 and 305, `m = 123`) — taken from the papers and independently recomputed twice before this lab was written, never read off this implementation.
  - **The MOV instances were generated for this lab** — no publication prints them — and are **self-certifying**: [`src/attack/mov.test.ts`](src/attack/mov.test.ts) and [`src/attack/pairing.test.ts`](src/attack/pairing.test.ts) assert `l·P = R` by scalar multiplication, which uses no pairing code, alongside `p` prime and `≡ 3 (mod 4)`, `n` prime and dividing `p + 1`, `n·P = O`, `α^n = 1`, `α ≠ 1`, `β = α^l`, and bilinearity `e(aP, φ(P)) = e(P, φ(P))^a` over 20 random `a`.
  - **Exhibit 7's reference values.** The Weil pairing `e_5(P, Q) = 242` on `y² = x³ + 30x + 34` over `F_631` with `P = (36, 60)` and `Q = (121, 387)` is the worked Example 5.43 of Hoffstein, Pipher and Silverman, *An Introduction to Mathematical Cryptography* (2008); [`src/attack/pairing.test.ts`](src/attack/pairing.test.ts) asserts it through the lab's Miller loop. (The inputs and the value were taken from a public SageMath script for that example and from Sage's own `weil_pairing`; the book page itself has not been checked against — see [the decisions record](docs/decisions-miller-lines.md).) Every other expected line value, `f`, Weil and Tate value comes from [`scripts/derive-miller-kat.py`](scripts/derive-miller-kat.py), a separate Python program that shares no code with `src/` and reproduces 242 before it prints anything. [`src/check/bilinear.test.ts`](src/check/bilinear.test.ts) holds the checker to the same values and asserts its import list.
  - **Every fail-closed path is a named test**: each precondition refusal, `p` not prime, `p = 2` or `3`, a singular curve, a point off the curve, `P = O`, a point with `y = 0`, `Q` outside the subgroup, `m = 0`, `m = 1`, `m = p − 1`, an embedding degree above the cap, and `p` above the enumeration cap.
  - **Invariants are tested as invariants**: the verifier's import list is asserted on the source, the attacker is constructed before the secret exists, and a source scan proves the global pseudo-random generator is referenced nowhere in executing code under `src/`.
- **17 repository-structure controls** ([`tests/maintenance-controls.node.mjs`](tests/maintenance-controls.node.mjs)), run by `npm run build` so a drift fails the build rather than the deploy: every action commit-pinned, the Pages credentials confined to the deploy job, the gate the auto-merge runs being the gate the deploy runs, the Playwright port unique and strict, and the mutation ledger still applicable to the source.
- **35 claims tests** ([`e2e/claims.spec.ts`](e2e/claims.spec.ts)) — what the page *says*. Each recomputes the claim from the page's own raw inputs **by a different route than the source takes**: the point count by Euler's criterion rather than the page's residue table, modular inverses by Fermat rather than extended Euclid, the embedding degree by checking that no smaller `k` works, `m·P = Q` by a ladder written out in the spec, `β = α^l` in `F_{p²}`, and both operation counts derived from the binary expansion of `p − 1`. For Exhibit 7 the suite carries a third pairing implementation of its own and recomputes every printed line, vertical and `f`, both unreduced values, the Weil pairing, both sides of every bilinearity check from the printed `a`, `b`, `c`, and the degenerate `t(P, P)` of the negative-claim fixture. Plus evidence retirement, the no-op guard, the `[hidden]` probe, a check that no verdict wording escapes a marker, and a check that no marker id is rendered twice.
- **20 Python kit tests** ([`python/tests/test_kit.py`](python/tests/test_kit.py)), run by `npm test`: the PARI/GP fixture reproduced, the worked solution winning fresh games, the control and the second curve losing, each win condition, the limits and `run_game.py` as a command.
- **16 Challenge browser tests** ([`e2e/challenge.spec.ts`](e2e/challenge.spec.ts)): the last tab and its links, the solution winning 10 of 10 games in the page, the starter, the control and the second curve winning none, every misuse an error, sharing, and axe at three widths. [`scripts/challenge-mutations.mjs`](scripts/challenge-mutations.mjs) lists 53 deliberate mistakes in the game; `npm run test:challenge-mutations` requires each to be caught by its named test.
- **2 accessibility tests** ([`e2e/a11y.spec.ts`](e2e/a11y.spec.ts)) — `@axe-core/playwright` over the **production build**, at desktop and 380px, driven through ~40 real states including every refusal path and the Challenge tab before a run, after a finished batch and after an error. The oracle is wider than axe: `violations` **and** `incomplete`, arithmetic composite-aware contrast (including inside `aria-hidden` subtrees), WCAG 1.4.11 non-text contrast ratcheted against an empty baseline, 1.4.10 reflow, keyboard reachability of the one scroll region, and a reduced-motion end-state check. **Zero violations.**
- **The §4.1c mutation ledger** ([`mutations/registry.json`](mutations/registry.json), [`mutations/run.mjs`](mutations/run.mjs)) — **16 of 16 killed**. Each mutation is a concrete patch, not a sentence describing one, and a kill requires all five of: the unmutated baseline passed in the same run; the patch changed the file; the mutated source still type-checked; the built bundle's hash moved; and the *owning* test failed, not a build error or a dead server. Every `observed` record in that file was written by the runner, never typed. Seven break Exhibit 7's mechanism: the tangent slope without `a4`, a chord evaluated from the wrong point, verticals kept in the loop meant to drop them, the Weil pairing without `(−1)^n`, the checker's Frobenius step, the checker's twisted line, and the fixture evaluated off `F_p`. One exists only to prove the accessibility gate itself bites: it degrades the one token every control boundary on the page draws its edge from, and the 1.4.11 oracle — the only oracle that can see it, since axe has no rule for non-text contrast — catches it.

## Performance

Everything runs in the browser in `BigInt`, with no backend. Exhibits 1 to 6 load as 58 kB of JavaScript (22 kB gzipped) and 13 kB of CSS (3.5 kB gzipped), with no runtime dependencies and no network I/O after that static load. Exhibit 7 fetches its own chunk from this site the first time its tab opens (17 kB of JavaScript, 7 kB gzipped). The Challenge tab fetches its own chunk from this site the first time it opens (82 kB of JavaScript, 27 kB gzipped, and 21 kB of CSS), and the Python runtime, Pyodide, also served from this site, only on the first Run.

Point counting is `O(p)` and capped at `p = 20,000`; the anomalous-curve search is capped at `p = 4,000` because it expects about `2√p` attempts. Smart's attack is two scalar multiplications modulo `p²` and completes instantly at any size this lab allows. The largest MOV instance has a 32-bit `n`, so baby-step giant-step tabulates `⌈√n⌉ = 50,930` field elements — a fraction of a second, and the slowest thing the page does.

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Smart's attack on anomalous curves.** N. P. Smart. The Discrete Logarithm Problem on Elliptic Curves of Trace One. Journal of Cryptology 12(3), 1999, pp. 193-196. [doi:10.1007/s001459900052](https://doi.org/10.1007/s001459900052). Shows that the discrete logarithm on a curve over F_p with exactly p points (trace one) is easy to compute; Exhibit 2 steps through its worked example over F_43, and Exhibits 3 and 6 and the Challenge run the same lift.
- **Independent anomalous-curve attack.** I. A. Semaev. Evaluation of Discrete Logarithms in a Group of p-Torsion Points of an Elliptic Curve in Characteristic p. Mathematics of Computation 67(221), 1998, pp. 353-356. [doi:10.1090/s0025-5718-98-00887-4](https://doi.org/10.1090/s0025-5718-98-00887-4). Shows, independently of Smart, that a logarithm in a subgroup of order p of a curve in characteristic p takes O(ln p) field operations: the case that the check n ≠ p in Exhibit 5 rules out.
- **Original MOV reduction.** Alfred J. Menezes, Tatsuaki Okamoto, Scott A. Vanstone. Reducing Elliptic Curve Logarithms to Logarithms in a Finite Field. Proceedings of the 23rd Annual ACM Symposium on Theory of Computing (STOC '91), 1991, pp. 80-89. [doi:10.1145/103418.103434](https://doi.org/10.1145/103418.103434). Uses the Weil pairing to move an elliptic-curve logarithm into the multiplicative group of an extension field, in probabilistic polynomial time for supersingular curves; Exhibit 4 runs this transfer on a supersingular curve with embedding degree 2.
- **Tate-pairing reduction.** Gerhard Frey, Hans-Georg Rück. A Remark Concerning m-Divisibility and the Discrete Logarithm in the Divisor Class Group of Curves. Mathematics of Computation 62(206), 1994, pp. 865-874. [doi:10.1090/s0025-5718-1994-1218343-6](https://doi.org/10.1090/s0025-5718-1994-1218343-6). Reduces the discrete logarithm in the m-torsion of a curve's divisor class group to a logarithm in a finite field with a variant of the Tate pairing, the pairing that Exhibit 4 computes in its reduced form.
- **Miller's algorithm.** Victor S. Miller. The Weil Pairing, and Its Efficient Calculation. Journal of Cryptology 17(4), 2004, pp. 235-261. [doi:10.1007/s00145-004-0315-8](https://doi.org/10.1007/s00145-004-0315-8). Victor Miller's algorithm for computing the Weil pairing efficiently; the Miller loop in Exhibit 4 applies the same algorithm to the reduced Tate pairing, and Exhibit 7 shows each of its lines and computes the Weil pairing in this paper's form, (−1)^n f_{n,P}(Q)/f_{n,Q}(P).
- **Denominator elimination.** Paulo S. L. M. Barreto, Hae Yong Kim, Ben Lynn, Michael Scott. Efficient Algorithms for Pairing-Based Cryptosystems. Advances in Cryptology – CRYPTO 2002, LNCS 2442, 2002, pp. 354-369. [doi:10.1007/3-540-45708-9_23](https://doi.org/10.1007/3-540-45708-9_23). Shows that the reduced Tate pairing can be evaluated at a point instead of a divisor, and that with a distortion map the vertical lines of Miller's loop can be dropped because they die in the final exponentiation; Exhibit 7 runs the loop with and without them and the independent checker of Exhibit 7 drops them throughout.
- **Worked Weil-pairing example.** Jeffrey Hoffstein, Jill Pipher, Joseph H. Silverman. An Introduction to Mathematical Cryptography. Springer, Undergraduate Texts in Mathematics, 2008. [doi:10.1007/978-0-387-77993-5](https://doi.org/10.1007/978-0-387-77993-5). A textbook introduction to pairings whose worked example of the Weil pairing on y² = x³ + 30x + 34 over F_631 (Example 5.43) is the known-answer test the lab's Miller loop is checked against.
- **Pairing reduction at real size.** Aurore Guillevic, François Morain, Emmanuel Thomé. Solving Discrete Logarithms on a 170-Bit MNT Curve by Pairing Reduction. Selected Areas in Cryptography – SAC 2016, LNCS 10532, 2017, pp. 559-578. [doi:10.1007/978-3-319-69453-5_30](https://doi.org/10.1007/978-3-319-69453-5_30). Solves a discrete logarithm on a 170-bit MNT curve by moving it through a pairing into a finite field and solving it there: the transfer that Exhibit 4 can show only at toy size, carried out on a curve of 170 bits.
- **Curve domain parameters.** Lily Chen, Dustin Moody, Andrew Regenscheid, Angela Robinson, Karen Randall. Recommendations for Discrete Logarithm-based Cryptography: Elliptic Curve Domain Parameters. NIST SP 800-186, 2023. [doi:10.6028/nist.sp.800-186](https://doi.org/10.6028/nist.sp.800-186). The published curve-domain-parameter reference for comparison with the small teaching models.

<!-- END GENERATED FURTHER READING -->

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [Twist Trap](https://systemslibrarian.github.io/crypto-lab-twist-trap/)
- [Pairing Gate](https://systemslibrarian.github.io/crypto-lab-pairing-gate/)
- [Log Forge](https://systemslibrarian.github.io/crypto-lab-log-forge/)
- [Isogeny Gate](https://systemslibrarian.github.io/crypto-lab-isogeny-gate/)
- [Key Exchange](https://systemslibrarian.github.io/crypto-lab-key-exchange/)

<!-- END GENERATED RELATED DEMOS -->

The page and these two lists share `src/reading.json` and `src/related.json`. Run `npm run reading:write` after editing either; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

---

*One of the browser demos in the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*
