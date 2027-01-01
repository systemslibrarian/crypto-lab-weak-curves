#!/usr/bin/env python3
"""
Independent derivation of the expected values for the Miller-lines panel (Exhibit 7).

This script shares no code with src/: it is plain Python integers, written from
the textbook formulas, so the TypeScript tests that pin its numbers compare two
separate programs rather than one program with itself.

  python3 -I scripts/derive-miller-kat.py          # prints the values as JSON

What it derives:
  1. The Weil pairing e_5(P, Q) on y^2 = x^3 + 30x + 34 over F_631 with
     P = (36, 60), Q = (121, 387). This is the worked example in Hoffstein,
     Pipher and Silverman, An Introduction to Mathematical Cryptography
     (Springer, 2008), Example 5.43, where the value printed is 242. The
     script computes it with Miller's normalised functions,
     e_n(P, Q) = (-1)^n f_{n,P}(Q) / f_{n,Q}(P)  (Miller 2004),
     and checks it against 242.
  2. For the two instances of the panel (p = 43, n = 11, and the 16-bit MOV
     instance), every row of the Miller loop for f_{n,P}(phi(P)): the slope of
     the tangent or chord, the line and the vertical evaluated at phi(P), and
     the running f with and without the verticals.
  3. The reduced Tate pairing with and without the verticals (equal), the
     unreduced Miller values (different), the Weil pairing, t(P, P) without the
     distortion map via the divisor (P + R) - (R) with R = (0, 0), and one
     bilinearity sample.
"""
import json
import sys


def fp2(p):
    def add(x, y):
        return ((x[0] + y[0]) % p, (x[1] + y[1]) % p)

    def sub(x, y):
        return ((x[0] - y[0]) % p, (x[1] - y[1]) % p)

    def mul(x, y):
        return ((x[0] * y[0] - x[1] * y[1]) % p, (x[0] * y[1] + x[1] * y[0]) % p)

    def inv(x):
        n = (x[0] * x[0] + x[1] * x[1]) % p
        if n == 0:
            raise ZeroDivisionError("inverse of zero in F_p^2")
        ni = pow(n, p - 2, p)
        return ((x[0] * ni) % p, (-x[1] * ni) % p)

    def pw(x, e):
        r = (1, 0)
        while e:
            if e & 1:
                r = mul(r, x)
            x = mul(x, x)
            e >>= 1
        return r

    return add, sub, mul, inv, pw


def curve_ops(p, a4):
    add, sub, mul, inv, pw = fp2(p)

    def slope(T, S):
        if T[0] == S[0]:
            num = add(mul((3, 0), mul(T[0], T[0])), (a4 % p, 0))
            return mul(num, inv(mul((2, 0), T[1])))
        return mul(sub(S[1], T[1]), inv(sub(S[0], T[0])))

    def padd(T, S):
        if T is None:
            return S
        if S is None:
            return T
        if T[0] == S[0] and add(T[1], S[1]) == (0, 0):
            return None
        lam = slope(T, S)
        x3 = sub(sub(mul(lam, lam), T[0]), S[0])
        y3 = sub(mul(lam, sub(T[0], x3)), T[1])
        return (x3, y3)

    def pmul(k, T):
        r = None
        while k:
            if k & 1:
                r = padd(r, T)
            T = padd(T, T)
            k >>= 1
        return r

    def step(T, S, Q):
        """(slope, line(Q), vertical(Q), T+S); the vertical is None when T+S = O."""
        if T[0] == S[0] and add(T[1], S[1]) == (0, 0):
            return None, sub(Q[0], T[0]), None, None
        lam = slope(T, S)
        line = sub(sub(Q[1], T[1]), mul(lam, sub(Q[0], T[0])))
        U = padd(T, S)
        return lam, line, sub(Q[0], U[0]), U

    def miller(n, P, Q, record=False):
        f = (1, 0)
        g = (1, 0)  # the same loop with every vertical dropped
        T = P
        rows = []
        for bit in bin(n)[3:]:
            lam, line, vert, U = step(T, T, Q)
            f = mul(mul(f, f), line if vert is None else mul(line, inv(vert)))
            g = mul(mul(g, g), line)
            if record:
                rows.append(dict(kind="double", T=T, slope=lam, line=line, vertical=vert, f=f, g=g))
            T = U
            if bit == "1":
                lam, line, vert, U = step(T, P, Q)
                f = mul(f, line if vert is None else mul(line, inv(vert)))
                g = mul(g, line)
                if record:
                    rows.append(dict(kind="add", T=T, slope=lam, line=line, vertical=vert, f=f, g=g))
                T = U
        assert T is None, "the chain must end at n*P = O"
        return f, g, rows

    return dict(add=add, sub=sub, mul=mul, inv=inv, pw=pw, padd=padd, pmul=pmul, miller=miller)


def weil(ops, n, P, Q):
    fP, _, _ = ops["miller"](n, P, Q)
    fQ, _, _ = ops["miller"](n, Q, P)
    v = ops["mul"](fP, ops["inv"](fQ))
    return v if n % 2 == 0 else ops["sub"]((0, 0), v)


def emb(p, pt):
    return ((pt[0] % p, 0), (pt[1] % p, 0))


def phi(p, pt):
    return ((-pt[0] % p, 0), (0, pt[1] % p))


def hps_example():
    p, a4, n = 631, 30, 5
    ops = curve_ops(p, a4)
    P, Q = emb(p, (36, 60)), emb(p, (121, 387))
    assert ops["pmul"](5, P) is None and ops["pmul"](5, Q) is None
    e = weil(ops, n, P, Q)
    # Bilinearity sample printed beside it in the book: 3P and 4Q.
    e2 = weil(ops, n, ops["pmul"](3, P), ops["pmul"](4, Q))
    return dict(weil=e, weil_3P_4Q=e2, three_P=ops["pmul"](3, P), four_Q=ops["pmul"](4, Q))


def first_point_of_order(p, n):
    for x in range(1, p):
        r = (x * x * x + x) % p
        if r == 0 or pow(r, (p - 1) // 2, p) != 1:
            continue
        y = pow(r, (p + 1) // 4, p)
        ops = curve_ops(p, 1)
        P = ops["pmul"]((p + 1) // n, emb(p, (x, y)))
        if P is not None:
            return (P[0][0], P[1][0])
    raise ValueError("no point")


def instance(p, n, P, a, b):
    ops = curve_ops(p, 1)
    mul, pw, inv = ops["mul"], ops["pw"], ops["inv"]
    z = (p * p - 1) // n
    Pe, Q = emb(p, P), phi(p, P)
    f, g, rows = ops["miller"](n, Pe, Q, record=True)
    alpha, alpha_dropped = pw(f, z), pw(g, z)
    # Without the distortion map: t(P, P) through the divisor (P + R) - (R), R = (0, 0).
    R = ((0, 0), (0, 0))
    fa, _, _ = ops["miller"](n, Pe, ops["padd"](Pe, R))
    fb, _, _ = ops["miller"](n, Pe, R)
    unreduced_self = mul(fa, inv(fb))
    t_self = pw(unreduced_self, z)
    # Bilinearity: t(aP, phi(bP)) against t(P, phi(P))^(ab).
    aP, bP = ops["pmul"](a, Pe), ops["pmul"](b, Pe)
    fab, _, _ = ops["miller"](n, aP, phi(p, (bP[0][0], bP[1][0])))
    lhs = pw(fab, z)
    rhs = pw(alpha, a * b)
    assert lhs == rhs
    e_w = weil(ops, n, Pe, Q)
    assert pw(e_w, n) == (1, 0) and e_w != (1, 0)
    return dict(
        p=p, n=n, P=P, rows=[
            dict(kind=r["kind"], T=[r["T"][0][0], r["T"][1][0]],
                 slope=list(r["slope"]) if r["slope"] else None,
                 line=list(r["line"]), vertical=list(r["vertical"]) if r["vertical"] else None,
                 f=list(r["f"]), g=list(r["g"]))
            for r in rows],
        f=list(f), g=list(g), alpha=list(alpha), alpha_dropped=list(alpha_dropped),
        t_self_unreduced=list(unreduced_self), t_self=list(t_self),
        a=a, b=b, bilinear_lhs=list(lhs), weil=list(e_w),
    )


def main():
    out = {}
    hps = hps_example()
    out["hps_5_43"] = {"weil": list(hps["weil"]), "weil_3P_4Q": list(hps["weil_3P_4Q"]),
                       "three_P": [hps["three_P"][0][0], hps["three_P"][1][0]],
                       "four_Q": [hps["four_Q"][0][0], hps["four_Q"][1][0]]}
    if hps["weil"] != (242, 0):
        print("MISMATCH: the Weil pairing of HPS Example 5.43 should be 242", file=sys.stderr)
        sys.exit(1)
    tiny = first_point_of_order(43, 11)
    out["tiny"] = instance(43, 11, tiny, 3, 7)
    out["mov16"] = instance(199483, 49871, (161, 131461), 12345, 6789)
    json.dump(out, sys.stdout, indent=1)
    print()


if __name__ == "__main__":
    main()
