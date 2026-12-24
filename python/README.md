# Weak Curves Python kit

This kit plays the same games as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-weak-curves/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

## Start here

1. Open `starters/smart_lift.py` and read it. It already reads the public values for you, and it has
   `add` and `mul` for points on the curve.
2. Run it. It answers m = 1, so it wins no games yet.

   ```sh
   python3 run_game.py starters/smart_lift.py
   ```

3. Change the program until it wins. Then run your program on the second exercise:

   ```sh
   python3 run_game.py your_program.py --exercise not-anomalous
   ```

On Windows, type `py` instead of `python3`.

## The game

Every game makes a new prime p of 128 bits, a new curve y² = x³ + a4·x + a6 modulo p, a new point P
and a new secret m from 1 to n − 1, and computes Q = m·P. Your program calls `oracle.info()` with
nothing between the parentheses. It returns a dictionary:

| Key | What it is |
| --- | --- |
| `"p"`, `"a4"`, `"a6"` | the curve y² = x³ + a4·x + a6 modulo p |
| `"n"` | the order of P, a prime |
| `"h"` | the cofactor: the curve has h·n points |
| `"P"`, `"Q"` | two points, each a list `[x, y]` |

Every number is decimal text, so write `int(...)` to use it. You may call `oracle.info()` up to 8
times per game. Return m as exactly 16 bytes, with the most significant byte first:
`m.to_bytes(16, "big")`. You win a game when your number is smaller than n and your number times P
is Q.

`pow(d, -1, M)` is the inverse of d modulo M. It stops with an error when d has no inverse, for
example when d is a multiple of p and M is p².

## The two exercises

| File | Name on the page | The curve | It must return |
| --- | --- | --- | --- |
| `smart_lift.py` | Recover m on a curve with exactly p points (Smart's attack) | exactly p points: n = p and h = 1, so the curve is anomalous | m |
| `not_anomalous.py` | Run the same program on a curve that is not anomalous | p + 2 = h·n points, with n a prime of at least 112 bits and h small | m |

The second exercise is a control experiment. Even a correct program from the first exercise wins no
game there. Find out which step of the attack goes wrong.

Counting the points of a 128-bit curve one x at a time would take far too long. So the game takes
its curves from one special family whose number of points is known in advance: p = (1 + 19·v²)/4,
and the curves y² = x³ − 608·c²·x + 5776·c³. Each of them has p or p + 2 points. You do not need
this to solve the exercises.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

As on the page, your program runs in its own Python process and gets only the methods of the oracle.
The secret values stay in the other process. Your program may use 4 seconds for each game. An error, a
broken rule or more time than that ends the whole run, and the stopped game is not a win and not a loss.

## What is in the kit

- `starters/`: programs for you to finish.
- `solutions/`: one worked answer for each exercise. Try it yourself first.
- `oracle.py`: the curves and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: small helper functions. You do not need to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`. The values in `fixtures/` were computed with PARI/GP.

The curves here are toys for this lab, made weak on purpose. Real systems use curves whose number of
points has been checked, as Exhibit 5 of the page does.
