# Curve arithmetic on y^2 = x^3 + a4*x + a6, with every number taken modulo M.
# A point is a pair (x, y), and None is the point at infinity O.
# M = p gives the curve itself. The same formulas work for other moduli too.


def add(P, Q, a4, M):
    """P + Q. pow(d, -1, M) stops with an error when d has no inverse modulo M."""
    if P is None:
        return Q
    if Q is None:
        return P
    (x1, y1), (x2, y2) = P, Q
    if (x1 - x2) % M == 0:
        if (y1 + y2) % M == 0:
            return None
        slope = (3 * x1 * x1 + a4) * pow(2 * y1, -1, M) % M
    else:
        slope = (y2 - y1) * pow(x2 - x1, -1, M) % M
    x3 = (slope * slope - x1 - x2) % M
    return x3, (slope * (x1 - x3) - y1) % M


def mul(k, P, a4, M):
    """k*P by double-and-add."""
    R = None
    for bit in bin(k)[2:]:
        R = add(R, R, a4, M)
        if bit == "1":
            R = add(R, P, a4, M)
    return R


def recover(oracle) -> bytes:
    info = oracle.info()

    # Every number arrives as decimal text.
    p, a4, a6 = int(info["p"]), int(info["a4"]), int(info["a6"])
    n = int(info["n"])  # the order of P
    P = tuple(int(value) for value in info["P"])
    Q = tuple(int(value) for value in info["Q"])
    print(f"p has {p.bit_length()} bits, and n == p is {n == p}")

    # TODO: find the secret m, with 1 <= m < n and mul(m, P, a4, p) == Q.
    # Trying m = 1, 2, 3, ... would take far too long.
    # This curve has exactly p points. Exhibit 2 shows an attack on curves like this one.
    m = 1  # right only when Q happens to be P

    # The answer is always 16 bytes, with the most significant byte first.
    return m.to_bytes(16, "big")
