import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import notAnomalousSolution from '../python/solutions/not_anomalous.py?raw';
import smartLiftSolution from '../python/solutions/smart_lift.py?raw';
import notAnomalousStarter from '../python/starters/not_anomalous.py?raw';
import smartLiftStarter from '../python/starters/smart_lift.py?raw';
import { ANSWER_BYTES, INFO_LIMIT, P_BITS, createSmartLiftChallenge } from './challenge/smart-lift';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return new Uint8Array(16); }';

const INPUT_HINT = `Return m as exactly ${ANSWER_BYTES} bytes, with the most significant byte first: m.to_bytes(${ANSWER_BYTES}, "big").`;

const API_HINT = `def recover(oracle) -> bytes. Call oracle.info() with nothing between the parentheses. It returns a dictionary. "p", "a4", "a6", "n" and "h" are numbers written as decimal text. "P" and "Q" are points: each one is a list [x, y] of two numbers written as text. The curve is y² = x³ + a4·x + a6 modulo p. It has h·n points, n is a prime, and P has order n.`;

const BUDGET = `Reading the values is free, and you may do it up to ${INFO_LIMIT} times. Your program does all the curve arithmetic itself, and it has 4 seconds for each game. You get one answer per game.`;

const SHARED_NOTES = [
  'pow(d, -1, M) is the inverse of d modulo M. It stops with an error when d has no inverse, for example when d is a multiple of p and M is p².',
  'Numbers arrive as decimal text: write int(...) to use them.',
];
const NOTES = [
  'The starter already has add(P, Q, a4, M) and mul(k, P, a4, M) for points, with every number taken modulo M. M = p gives the curve itself.',
  ...SHARED_NOTES,
];
const SECOND_NOTES = [
  'Paste your whole program from the first exercise into the editor, with its add and mul. The starter here only prints a few facts about p, h and n.',
  ...SHARED_NOTES,
];

const SMART_1999 = {
  href: 'https://doi.org/10.1007/s001459900052',
  label: 'Smart (1999): The Discrete Logarithm Problem on Elliptic Curves of Trace One',
};
const SP_800_186 = {
  href: 'https://doi.org/10.6028/nist.sp.800-186',
  label: 'NIST SP 800-186 (2023): Recommendations for Discrete Logarithm-based Cryptography: Elliptic Curve Domain Parameters',
};

export const smartLift: StudentExercise<bigint> = {
  id: 'weak-smart-lift',
  label: 'Recover m on a curve with exactly p points (Smart’s attack)',
  description:
    'The curve has exactly p points, so it is anomalous, like the curves in Exhibits 2 and 3. Write Smart’s attack yourself and recover the secret m.',
  inputHint: INPUT_HINT,
  apiHint: API_HINT,
  metric: {
    kind: 'recovery',
    explanation:
      'Success is the share of fresh games you won. A game counts as won only when your number is smaller than n and the lab’s independent verifier finds that your number times P is Q. A program that guesses has about 1 chance in 2^127 per game. The result is about this lab’s toy curves, which are weak on purpose.',
  },
  card: {
    construction: `Every game makes a prime p of ${P_BITS} bits and a curve y² = x³ + a4·x + a6 modulo p with exactly p points. So n = p and h = 1, and the curve fails the check n ≠ p of Exhibit 5. Exhibit 1 counts points one x at a time, which would take far too long at this size. So the game takes its curves from a special family whose number of points is known in advance. This page does not show how that family works.`,
    game: 'You receive the curve, a point P and the point Q = m·P, for a secret m from 1 to n − 1. Return m.',
    budget: BUDGET,
    predict:
      'Before you run anything: baby-step giant-step needs about 2√p curve operations. Work out that number for a p of 128 bits. Then count the operations of Smart’s attack: two multiplications by p − 1.',
    notes: NOTES,
    links: [SMART_1999],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: smartLiftStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: smartLiftSolution,
    title: 'Lift to modulo p², multiply by p − 1, divide',
    prediction: 'Every fresh game is won: 100% success.',
    explanation:
      'The program lifts each point with one Hensel step: x stays, and y changes by a multiple of p, so that the point lies on the same equation modulo p². The curve has p points, so p·P′ is the point at infinity modulo p, but not modulo p². There it lies in a part of the curve where ψ(S) = −x(S)/y(S) is linear, so ψ(p·Q′) = m·ψ(p·P′). The affine formulas cannot compute p·P′ itself, because the last step would divide by a multiple of p. So the program computes A = (p − 1)·P′ and reads ψ(p·P′)/p from the line through A and P′, as Exhibit 2 does. One division then gives m. That is two multiplications by p − 1, at most 508 curve operations, instead of about 2^65. A curve whose number of points is not p does not have this structure. That is why Exhibit 5 checks n ≠ p.',
  },
  createGame: () => createSmartLiftChallenge('smart-lift'),
};

export const notAnomalous: StudentExercise<bigint> = {
  id: 'weak-not-anomalous',
  label: 'Run the same program on a curve that is not anomalous',
  description:
    'The same game on a curve of the same size that has p + 2 points, not p. Run your program from the first exercise again. This is a control experiment: even a correct program does not win here, and you find out why.',
  inputHint: INPUT_HINT,
  apiHint: API_HINT,
  metric: {
    kind: 'recovery',
    explanation:
      'Success is the share of fresh games you won, with the same two conditions as in the first exercise. A correct program from the first exercise wins no game here. The result is about this lab’s toy curves.',
  },
  card: {
    construction:
      'The same kind of prime p, and the other curve of the same family: it has p + 2 points. p + 2 = h·n, where n is a prime of at least 112 bits and h is a small number below 2^16, called the cofactor. P has order n. This curve passes both checks of Exhibit 5.',
    game: 'The same oracle and the same rules. Run your program from the first exercise.',
    budget: BUDGET,
    predict: 'Before you run anything, decide how often your program wins now, and which step of Smart’s attack goes wrong.',
    notes: SECOND_NOTES,
    links: [SP_800_186],
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter: notAnomalousStarter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: notAnomalousSolution,
    title: 'The same program finds nothing',
    prediction: 'No game is won: 0% success.',
    explanation:
      'The program is the one from the first exercise. Here P has order n, not p, so p·P′ is not the point at infinity modulo p. Then (p − 1)·P′ is not −P′ modulo p, the difference of the two x values is not a multiple of p, and the number that the program reads from the line means nothing. ψ is linear only on the points that are the point at infinity modulo p, and the multiples of P′ that the program uses are not among them. A general method such as baby-step giant-step needs about 2√n curve operations, more than 2^56 here.',
  },
  createGame: () => createSmartLiftChallenge('not-anomalous'),
};

export function mountWeakCurvesChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [smartLift, notAnomalous],
    kind: 'Recover',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Recover the secret m from Q = m·P on a curve of 128 bits that has exactly p points.',
    intro:
      'Exhibit 2 steps through Smart’s attack on small curves. Now you write the attack yourself in Python, on curves of 128 bits, where trying every m takes far too long. Your program receives a curve, a point P and the point Q = m·P, and it returns m. Then you run the same program on a curve of the same size that does not have p points, and you see it fail.',
    rules:
      'Every game makes a new prime p of 128 bits, a new curve, a new point P and a new secret m from 1 to n − 1. You win a game when your number is smaller than n and the lab’s independent verifier finds that your number times P is Q. An exception, a wrong return type, a broken limit or a timeout stops the run as an error. It is never counted as a win.',
    runtimeHint:
      'Every game starts your program again from the beginning, with a new curve and a new secret. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds for one game is stopped, and the next run starts clean.',
    traceHint:
      'This shows each call that your program made in the last game and what came back. The secret m stays hidden.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Work out how many curve operations baby-step giant-step needs for a group of about 2^128 points. Compare that with what Python can do in 4 seconds.',
        'Run the starter without changing it. It answers 1. Work out how often that can win.',
        'Write the attack. Print the lift digit t of P, and check that (x, y + t·p) is on the curve modulo p².',
        'Remove the Hensel step from your program, so that y stays as it was, and run it again. Explain the result.',
        'Run your program in the second exercise. Name the step that goes wrong, and the check in Exhibit 5 that tells the two curves apart.',
      ],
      handIn: 'Hand in your program, the exported results of both exercises and your answers to steps 4 and 5.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'weak-curves-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'weak-curves-challenge.json',
  });
}
