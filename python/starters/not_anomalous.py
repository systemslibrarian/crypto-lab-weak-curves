def recover(oracle) -> bytes:
    info = oracle.info()
    p, n, h = int(info["p"]), int(info["n"]), int(info["h"])
    print(f"p has {p.bit_length()} bits. The curve has h*n = {h} * n points.")
    print(f"h*n == p + 2 is {h * n == p + 2}, and n == p is {n == p}")

    # TODO: first write down how often you expect to win on this curve, and why.
    # Then replace this whole program with your program from the first exercise, and run it.
    m = 1  # right only when Q happens to be P
    return m.to_bytes(16, "big")
