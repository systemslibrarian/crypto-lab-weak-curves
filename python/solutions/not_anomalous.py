# The program of the first exercise, unchanged. Only the curve is different:
# it has p + 2 points, not p.


def add(P, Q, a4, M):
    """P + Q, with every number taken modulo M. None is the point at infinity."""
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
    p, a4, a6 = int(info["p"]), int(info["a4"]), int(info["a6"])
    P = tuple(int(value) for value in info["P"])
    Q = tuple(int(value) for value in info["Q"])
    p2 = p * p

    def lift(point):
        """Hensel's step: keep x, and change y by t*p so that the point is on the curve modulo p^2."""
        x, y = point
        # x^3 + a4*x + a6 - y^2 is a multiple of p, because the point is on the curve modulo p.
        t = (x**3 + a4 * x + a6 - y * y) // p * pow(2 * y, -1, p) % p
        return x, y + t * p

    def psi_over_p(lifted):
        """psi(p*P') / p modulo p, read from the line through A = (p - 1)*P' and P'."""
        # The curve has p points, so A is -P' modulo p, but not modulo p^2.
        A = mul(p - 1, lifted, a4, p2)
        dx = (A[0] - lifted[0]) % p2 // p  # a multiple of p, divided by p
        dy = (A[1] - lifted[1]) % p        # -2y modulo p, never 0
        return dx * pow(dy, -1, p) % p

    # psi is linear on the points that are O modulo p: psi(p*Q') = m * psi(p*P').
    m = psi_over_p(lift(Q)) * pow(psi_over_p(lift(P)), -1, p) % p
    return m.to_bytes(16, "big")
