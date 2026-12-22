"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "smart-lift.json").read_text(encoding="utf-8"))
FILES = {"smart-lift": "smart_lift.py", "not-anomalous": "not_anomalous.py"}
WON, WRONG, TOO_LARGE = "Secret m recovered", "m·P is not Q", "Right point, but the number is too large"
HENSEL = "return x, y + t * p"


def game_line(exercise):
    return next(line for line in FIXTURE["games"] if line["exercise"] == exercise)


def point(pair):
    return (int(pair[0]), int(pair[1]))


def target_of(exercise, line, m=None):
    """A target from published numbers or from a PARI/GP game, without any drawing."""
    curve = oracle.Curve(int(line["p"]), int(line["a4"]), int(line["a6"]))
    return oracle.Target(exercise, curve, int(line["n"]), int(line["h"]), point(line["P"]), point(line["Q"]),
                         int(line["m"]) if m is None else m)


def program(folder, exercise, *changes):
    """A program from the kit, with some of its text replaced. Each replacement must change something."""
    source = (ROOT / folder / FILES[exercise]).read_text(encoding="utf-8")
    for before, after in changes:
        assert source.count(before) == 1, before
        source = source.replace(before, after)
    namespace = {}
    exec(compile(source, FILES[exercise], "exec"), namespace)
    return namespace["recover"]


def solution(*changes):
    return program("solutions", "smart-lift", *changes)


def control():
    """The solution without the Hensel step: y stays as it was."""
    return solution((HENSEL, "return x, y"))


def as_bytes(number):
    return number.to_bytes(oracle.ANSWER_BYTES, "big")


def title(exercise, line, number):
    return oracle.Game(exercise, target_of(exercise, line)).finish(as_bytes(number)).title


class FixtureTests(unittest.TestCase):
    def test_every_pari_game_is_reproduced_and_won(self):
        for line in FIXTURE["games"]:
            exercise, p = line["exercise"], oracle.family_prime(int(line["v"]))
            self.assertEqual(str(p), line["p"])
            self.assertTrue(oracle.V_MIN <= int(line["v"]) <= oracle.V_MAX)
            curve = oracle.family_curve(p, int(line["c"]))
            self.assertEqual((str(curve.a4), str(curve.a6)), (line["a4"], line["a6"]))
            target = oracle.make_target(exercise, curve, point(line["R"]), lambda n: int(line["m"]))
            self.assertEqual((str(target.n), str(target.h), target.P, target.Q),
                             (line["n"], line["h"], point(line["P"]), point(line["Q"])))
            self.assertEqual(str(target.n * target.h), line["points"])
            public = {name: line[name] for name in ("p", "a4", "a6", "n", "h", "P", "Q")}
            self.assertEqual(oracle.Game(exercise, target).info(), public)
            self.assertTrue(oracle.Game(exercise, target).finish(bytes.fromhex(line["answer_hex"])).won)
        twist = game_line("not-anomalous")
        self.assertEqual(oracle.split_twist_order(int(twist["p"])), (int(twist["h"]), int(twist["n"])))
        # Two primes of the family whose p + 2 the second exercise refuses, factored by PARI/GP.
        for refused in FIXTURE["twist_orders_refused"].values():
            self.assertEqual(str(oracle.family_prime(int(refused["v"]))), refused["p"])
            self.assertIsNone(oracle.split_twist_order(int(refused["p"])))

    def test_the_solution_finds_m_in_the_published_examples_and_the_pari_game(self):
        for exercise, line in (("smart-lift", FIXTURE["monnerat_2002"]), ("smart-lift", FIXTURE["miyaji_d11"]),
                               ("smart-lift", game_line("smart-lift"))):
            game = oracle.Game(exercise, target_of(exercise, line))
            answer = solution()(game)
            self.assertEqual(int.from_bytes(answer, "big"), int(line["m"]), line["p"])
            self.assertEqual(game.finish(answer).title, WON)
        self.assertEqual(FIXTURE["monnerat_2002"]["m"], "123")

    def test_the_family_bounds_give_primes_of_128_bits(self):
        self.assertEqual((oracle.V_MIN % 2, oracle.V_MAX % 2), (1, 1))
        self.assertTrue(oracle.family_prime(oracle.V_MIN) >= 2**127 > oracle.family_prime(oracle.V_MIN - 2))
        self.assertTrue(oracle.family_prime(oracle.V_MAX) + 2 < 2**128 <= oracle.family_prime(oracle.V_MAX + 2) + 2)


class GameTests(unittest.TestCase):
    def test_the_right_point_and_the_range_matter_each_on_its_own(self):
        for exercise in oracle.EXERCISES:
            line = game_line(exercise)
            m, n = int(line["m"]), int(line["n"])
            self.assertEqual(title(exercise, line, m), WON)
            self.assertEqual(title(exercise, line, m + n), TOO_LARGE)
            self.assertEqual(title(exercise, line, m + 1), WRONG)
            self.assertEqual(title(exercise, line, n - m), WRONG)
            self.assertEqual(title(exercise, line, m + n + 1), WRONG)
            self.assertEqual(title(exercise, line, 0), WRONG)
            self.assertEqual(title(exercise, line, n), WRONG)
            top = dict(line, m=str(n - 1), Q=[line["P"][0], str(int(line["p"]) - int(line["P"][1]))])
            self.assertEqual(title(exercise, top, n - 1), WON)

    def test_the_details_name_the_curve(self):
        first = oracle.Game("smart-lift", target_of("smart-lift", game_line("smart-lift")))
        self.assertIn("fails the check n != p", first.finish(bytes.fromhex(game_line("smart-lift")["answer_hex"])).detail)
        second = oracle.Game("not-anomalous", target_of("not-anomalous", game_line("not-anomalous")))
        self.assertIn("Smart's lift finds no logarithm", second.finish(as_bytes(1)).detail)
        too_large = oracle.Game("smart-lift", target_of("smart-lift", game_line("smart-lift")))
        line = game_line("smart-lift")
        self.assertEqual(too_large.finish(as_bytes(int(line["m"]) + int(line["n"]))).detail,
                         "return m mod n, which is smaller than n")

    def test_every_game_draws_a_new_prime_curve_point_and_secret(self):
        for exercise in oracle.EXERCISES:
            targets = [oracle.draw_target(exercise) for _ in range(20)]
            for part in (lambda t: t.curve.p, lambda t: t.curve.a4, lambda t: t.P, lambda t: t.secret):
                self.assertEqual(len({part(target) for target in targets}), 20)
            # m comes from the whole range 1 ... n - 1. Each line fails by accident once in 2^20 runs.
            self.assertTrue(any(t.secret < t.n // 2 for t in targets))
            self.assertTrue(any(t.secret >= t.n // 2 for t in targets))
            for target in targets:
                p, n, h = target.curve.p, target.n, target.h
                # c is new too: c^2 = a4 / (-608) is a random number modulo p, not a small square.
                self.assertGreater(target.curve.a4 * pow(oracle.BASE_A4, -1, p) % p, 2**64)
                self.assertTrue(2**127 <= p and p + 2 < 2**128)
                self.assertTrue(oracle.is_probable_prime(p) and oracle.is_probable_prime(n))
                self.assertIsNone(oracle.multiply(target.curve, n, target.P))
                self.assertEqual(oracle.multiply(target.curve, target.secret, target.P), target.Q)
                self.assertTrue(1 <= target.secret < n)
                self.assertEqual((n, h) == (p, 1), exercise == "smart-lift")
                if exercise == "not-anomalous":
                    self.assertEqual(h * n, p + 2)
                    self.assertTrue(h < 2**16 and n > 2**111)

    def test_wrong_answers_and_extra_calls_stop_the_game(self):
        line = game_line("smart-lift")
        for wrong, said in ((None, "nothing"), (7, "a number"), ("7", "text"), (True, "True or False"),
                            ([0] * 16, "a list"), ({"m": 7}, "a dictionary")):
            with self.assertRaisesRegex(TypeError, f"as bytes, not {said}: use m.to_bytes"):
                oracle.Game("smart-lift", target_of("smart-lift", line)).finish(wrong)
        for length in (0, 15, 17, 32):
            with self.assertRaisesRegex(ValueError, f"exactly 16 bytes, not {length}"):
                oracle.Game("smart-lift", target_of("smart-lift", line)).finish(bytes(length))
        # The page takes every kind of bytes object, so the kit does too.
        for kind in (bytes, bytearray, memoryview):
            answer = kind(bytes.fromhex(line["answer_hex"]))
            self.assertTrue(oracle.Game("smart-lift", target_of("smart-lift", line)).finish(answer).won)
        with self.assertRaises(ValueError):
            oracle.create_game("no-such-exercise")
        for argument in ("p", 0, False, b"", {}):
            with self.assertRaisesRegex(TypeError, "nothing between the parentheses"):
                oracle.Game("smart-lift", target_of("smart-lift", line)).info(argument)
        for empty in ((), (None,), ([],), ((),)):  # the page reads all of these as no argument
            self.assertEqual(oracle.Game("smart-lift", target_of("smart-lift", line)).info(*empty)["h"], "1")
        # The call limit comes first, and then the argument, as on the page.
        for ninth_call in ((), ("p",)):
            game = oracle.Game("smart-lift", target_of("smart-lift", line))
            for _ in range(oracle.INFO_LIMIT):
                game.info()
            with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
                game.info(*ninth_call)


class ProgramTests(unittest.TestCase):
    def test_the_solution_wins_fresh_games_and_the_control_and_the_second_curve_do_not(self):
        for _ in range(10):
            self.assertEqual(run_game.play(solution(), "smart-lift").title, WON)
        for _ in range(3):
            self.assertEqual(run_game.play(control(), "smart-lift").title, WRONG)
            self.assertEqual(run_game.play(program("solutions", "not-anomalous"), "not-anomalous").title, WRONG)
            self.assertEqual(run_game.play(solution(), "not-anomalous").title, WRONG)

    def test_the_two_worked_programs_differ_only_in_their_first_comment(self):
        first = (ROOT / "solutions" / "smart_lift.py").read_text(encoding="utf-8").split("\n")
        second = (ROOT / "solutions" / "not_anomalous.py").read_text(encoding="utf-8").split("\n")
        self.assertEqual(first[1:], second[2:])
        self.assertIn(HENSEL, "\n".join(first))

    def test_the_first_broken_rule_ends_the_game_even_when_the_program_catches_it(self):
        def catches(broken_call):
            def recover(game):
                answer = solution()(game)
                try:
                    broken_call(game)
                except Exception:
                    pass
                return answer  # the right number, but the game has already ended

            return recover

        self.assertTrue(run_game.play(catches(lambda game: game.info()), "smart-lift").won)
        with self.assertRaisesRegex(TypeError, "nothing between the parentheses"):
            run_game.play(catches(lambda game: game.info("p")), "smart-lift")
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            run_game.play(catches(lambda game: [game.info() for _ in range(8)]), "smart-lift")

    def test_a_program_reaches_info_and_nothing_else(self):
        for name in ("finish", "_target", "_calls"):
            with self.assertRaisesRegex(AttributeError, "This game offers: info"):
                run_game.play(lambda game: getattr(game, name), "smart-lift")

    def test_a_large_number_must_travel_as_bytes(self):
        with self.assertRaisesRegex(ValueError, "too large to send"):
            run_game.play(lambda game: int(game.info()["p"]), "smart-lift")

    def test_the_command_line_picks_the_exercise_and_counts(self):
        for folder, name, line in (
            ("solutions", "smart_lift.py", "smart-lift: 2/2 wins"),
            ("solutions", "not_anomalous.py", "not-anomalous: 0/2 wins"),
            ("starters", "smart_lift.py", "smart-lift: 0/2 wins"),
            ("starters", "not_anomalous.py", "not-anomalous: 0/2 wins"),
        ):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / name), "--trials", "2"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
