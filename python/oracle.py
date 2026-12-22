"""The Weak Curves game: a secret number m, hidden in the point Q = m*P on a curve of 128 bits.

In the first exercise the curve has exactly p points (it is anomalous), and your job is to find m.
In the second exercise the curve has p + 2 points instead. Run the same program there and see it fail.

Every game makes a new prime p, a new curve, a new point P and a new secret m. Counting the points
of a 128-bit curve one x at a time would take far too long, so the game takes its curves from one
family whose number of points is known in advance: p = (1 + 19*v*v) / 4, and the curves
y^2 = x^3 - 608*c^2*x + 5776*c^3. Each of them has p or p + 2 points, and the game proves which by
multiplying a point.

This file is a separate Python version of the game on the page. It uses only the Python standard
library. It checks an answer by multiplying P, so it never has to solve a logarithm.
"""

import math
import secrets
from collections import namedtuple

EXERCISES = ("smart-lift", "not-anomalous")
INFO_LIMIT = 8
ANSWER_BYTES = 16

CM_DISCRIMINANT = 19
BASE_A4, BASE_A6 = -608, 5776
P_BITS = 128
SMALL_PRIME_BOUND = 1024
MAX_COFACTOR = 2**16
SEC1_BOUND = 99  # SEC 1 checks p^k != 1 (mod n) for 1 <= k < 100, as Exhibit 5 does
PRIME_DRAWS, CURVE_DRAWS = 200_000, 64

Curve = namedtuple("Curve", "p a4 a6")
Target = namedtuple("Target", "exercise curve n h P Q secret")
Result = namedtuple("Result", "won title detail")

_BASES = (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)


def is_probable_prime(n):
    """Miller-Rabin with the first twelve primes as bases."""
    if n < 2:
        return False
    for base in _BASES:
        if n % base == 0:
            return n == base
    d, s = n - 1, 0
    while d % 2 == 0:
        d, s = d // 2, s + 1
    for base in _BASES:
        x = pow(base, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def _v_bounds():
    low, high = 4 * 2 ** (P_BITS - 1), 4 * 2**P_BITS
    v = math.isqrt((low - 1) // CM_DISCRIMINANT)
    while 1 + CM_DISCRIMINANT * v * v < low:  # p >= 2^127
        v += 1
    w = math.isqrt((high - 10) // CM_DISCRIMINANT)
    while 1 + CM_DISCRIMINANT * w * w + 8 >= high:  # p + 2 < 2^128
        w -= 1
    return v | 1, w if w % 2 else w - 1


V_MIN, V_MAX = _v_bounds()


def family_prime(v):
    return (1 + CM_DISCRIMINANT * v * v) // 4


def family_curve(p, c):
    return Curve(p, BASE_A4 * c * c % p, BASE_A6 * c**3 % p)


def split_twist_order(p):
    """p + 2 = h*n with every prime factor of h below 1024, h < 2^16 and n prime, or None."""
    n, h = p + 2, 1
    for d in range(2, SMALL_PRIME_BOUND):
        while n % d == 0:
            n, h = n // d, h * d
    return (h, n) if h < MAX_COFACTOR and is_probable_prime(n) else None


def add(curve, P, Q):
    """P + Q on the curve. None is the point at infinity."""
    if P is None:
        return Q
    if Q is None:
        return P
    p = curve.p
    (x1, y1), (x2, y2) = P, Q
    if x1 == x2:
        if (y1 + y2) % p == 0:
            return None
        slope = (3 * x1 * x1 + curve.a4) * pow(2 * y1, -1, p) % p
    else:
        slope = (y2 - y1) * pow(x2 - x1, -1, p) % p
    x3 = (slope * slope - x1 - x2) % p
    return (x3, (slope * (x1 - x3) - y1) % p)


def multiply(curve, k, P):
    """k*P, from the lowest bit up."""
    result = None
    while k > 0:
        if k & 1:
            result = add(curve, result, P)
        P = add(curve, P, P)
        k >>= 1
    return result


def sqrt_mod(a, p):
    """A square root of a modulo the odd prime p (Tonelli-Shanks), or None."""
    a %= p
    if a == 0:
        return 0
    if pow(a, (p - 1) // 2, p) != 1:
        return None
    q, s = p - 1, 0
    while q % 2 == 0:
        q, s = q // 2, s + 1
    z = 2
    while pow(z, (p - 1) // 2, p) != p - 1:
        z += 1
    m, c, t, r = s, pow(z, q, p), pow(a, q, p), pow(a, (q + 1) // 2, p)
    while t != 1:
        i, square = 0, t
        while square != 1:
            square, i = square * square % p, i + 1
        b = pow(c, 1 << (m - i - 1), p)
        m, c, t, r = i, b * b % p, t * b * b % p, r * b % p
    return r


def random_point(curve):
    """A random point with y != 0: a random x, then a coin for the sign of y."""
    for _ in range(10_000):  # as on the page; about half of all x give a point
        x = secrets.randbelow(curve.p)
        f = (x**3 + curve.a4 * x + curve.a6) % curve.p
        y = sqrt_mod(f, curve.p) if f else None
        if y:
            return (x, y if secrets.randbelow(2) == 0 else curve.p - y)
    raise RuntimeError("no point with y != 0 found in 10000 draws")


def make_target(exercise, curve, R, draw_secret):
    """The game on one curve from one random point R, or None when the curve does not fit the exercise."""
    p = curve.p
    anomalous = multiply(curve, p, R) is None  # p*R = O proves #E = p
    if exercise == "smart-lift":
        if not anomalous:
            return None
        h, n, P = 1, p, R
    else:
        split = split_twist_order(p)
        if anomalous or split is None:
            return None
        h, n = split
        P = multiply(curve, h, R)
        if P is None or multiply(curve, n, P) is not None:  # n*P = O and n > 4*sqrt(p) prove #E = p + 2
            return None
        if any(pow(p, k, n) == 1 for k in range(1, SEC1_BOUND + 1)):
            return None  # the second curve must pass both checks of Exhibit 5
    secret = draw_secret(n)
    if not 1 <= secret < n:
        raise ValueError("the secret must be from 1 to n - 1")
    return Target(exercise, curve, n, h, P, multiply(curve, secret, P), secret)


def draw_target(exercise):
    """A new prime, curve, point and secret. The same limits as on the page, each far above what a game uses."""
    for _ in range(PRIME_DRAWS):
        v = V_MIN + 2 * secrets.randbelow((V_MAX - V_MIN) // 2 + 1)
        p = family_prime(v)
        if not is_probable_prime(p):
            continue
        if exercise == "not-anomalous" and split_twist_order(p) is None:
            continue
        for _ in range(CURVE_DRAWS):
            curve = family_curve(p, 1 + secrets.randbelow(p - 1))
            target = make_target(exercise, curve, random_point(curve), lambda n: 1 + secrets.randbelow(n - 1))
            if target is not None:
                return target
    raise RuntimeError("The game found no curve for this exercise. Start a fresh game.")


def judge(answer, target):
    """Check one answer and name the first thing that went wrong."""
    right_point = multiply(target.curve, answer, target.P) == target.Q
    in_range = answer < target.n
    if target.exercise == "smart-lift":
        this_curve = "this curve has exactly p points, so it fails the check n != p of Exhibit 5"
    else:
        this_curve = "this curve has p + 2 = h*n points, not p, so it passes both checks of Exhibit 5"
    if right_point and in_range:
        return Result(True, "Secret m recovered", f"your number times P is Q; {this_curve}")
    if not right_point:
        detail = "your number times P is a different point"
        if target.exercise == "not-anomalous":
            detail += f"; {this_curve}, and Smart's lift finds no logarithm on such a curve"
        return Result(False, "m·P is not Q", detail)
    return Result(False, "Right point, but the number is too large", "return m mod n, which is smaller than n")


def _describe(value):
    if value is None:
        return "nothing"
    if isinstance(value, bool):
        return "True or False"
    if isinstance(value, (int, float)):
        return "a number"
    if isinstance(value, str):
        return "text"
    if isinstance(value, (list, tuple)):
        return "a list"
    return "a dictionary" if isinstance(value, dict) else type(value).__name__


class Game:
    """One fresh game. In your program, `oracle.info()` calls the method `info` of this object."""

    def __init__(self, exercise, target=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._target = target or draw_target(exercise)
        self._calls = 0

    def info(self, *arguments):
        """The public values. Every number is decimal text, exactly as on the page."""
        self._calls += 1
        if self._calls > INFO_LIMIT:
            raise RuntimeError(f"this game allows at most {INFO_LIMIT} calls to info()")
        if arguments not in ((), (None,), ([],), ((),)):  # an empty argument counts as none, as on the page
            raise TypeError("call oracle.info() with nothing between the parentheses")
        target = self._target
        return {
            "p": str(target.curve.p),
            "a4": str(target.curve.a4),
            "a6": str(target.curve.a6),
            "n": str(target.n),
            "h": str(target.h),
            "P": [str(target.P[0]), str(target.P[1])],
            "Q": [str(target.Q[0]), str(target.Q[1])],
        }

    def finish(self, answer):
        advice = f'use m.to_bytes({ANSWER_BYTES}, "big")'
        if not isinstance(answer, (bytes, bytearray, memoryview)):
            raise TypeError(f"recover(oracle) must return your number m as bytes, not {_describe(answer)}: {advice}")
        answer = bytes(answer)
        if len(answer) != ANSWER_BYTES:
            raise ValueError(f"recover(oracle) must return exactly {ANSWER_BYTES} bytes, not {len(answer)}: {advice}")
        return judge(int.from_bytes(answer, "big"), self._target)


def create_game(exercise):
    return Game(exercise)
