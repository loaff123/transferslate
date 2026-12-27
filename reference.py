"""Small-instance check using integer counts for all permitted ballot rankings."""

from itertools import permutations
import json
import random
import subprocess

import numpy as np
import scipy
from scipy.optimize import Bounds, LinearConstraint, milp

SEED = 418027


def cases():
    rng = random.Random(SEED)
    for size in (3, 4, 5):
        names = "ABCDE"[:size]
        orders = ["".join(p) for p in permutations(names)]
        for trial in range(12):
            rows = []
            # Every fourth profile starts with all first-choice counts tied.
            count = rng.randint(1, 10)
            for i, first in enumerate(rng.choice(orders)):
                if trial % 4:
                    count = rng.randint(1, 19)
                rest = names.replace(first, "")
                length = rng.randrange(size - 1 if i < 2 else size)
                rank = first + "".join(rng.sample(rest, length))
                rows.append(dict(count=count, rank=rank, open=bool(i % 2) and len(rank) < size))
            job = dict(tie=rng.choice(orders), rows=rows)
            for order in rng.sample(orders, min(len(orders), 10)):
                yield dict(job=job, order=order)


def rankings(names, row):
    prefix = row["rank"]
    if not row["open"]:
        yield prefix
        return
    for suffix in permutations(c for c in names if c not in prefix):
        yield prefix + "".join(suffix)


def solve(job, order):
    rows, tie = job["rows"], job["tie"]
    # One column per source row and legal completion. The final source consists
    # of new ballots. Only its columns cost anything, and its size is free.
    sources = rows + [dict(rank="", open=True)]
    columns = [(i, r) for i, row in enumerate(sources) for r in rankings(tie, row)]
    cost = [int(i == len(rows)) for i, _ in columns]
    matrix, lower, upper = [], [], []
    for i, row in enumerate(rows):
        matrix.append([int(src == i) for src, _ in columns])
        lower.append(row["count"])
        upper.append(row["count"])

    for j, loser in enumerate(order[:-1]):
        active = order[j:]
        votes = [next((c for c in rank if c in active), None) for _, rank in columns]
        for other in active[1:]:
            matrix.append([int(c == other) - int(c == loser) for c in votes])
            lower.append(int(tie.index(other) < tie.index(loser)))
            upper.append(np.inf)

    result = milp(cost, integrality=1, bounds=Bounds(0, np.inf),
                  constraints=LinearConstraint(matrix, lower, upper),
                  options={"mip_rel_gap": 0})
    if not result.success:
        raise RuntimeError((job, order, result.message))

    # Replay with integers, independent of solver feasibility tolerances.
    counts = [round(x) for x in result.x]
    added = sum(x for x, (src, _) in zip(counts, columns) if src == len(rows))
    if (min(counts) < 0 or abs(added - result.fun) > 1e-6 or
            abs(added - result.mip_dual_bound) > 1e-6):
        raise ArithmeticError((job, order, "objective or dual bound"))
    for i, row in enumerate(rows):
        if sum(x for x, (src, _) in zip(counts, columns) if src == i) != row["count"]:
            raise ArithmeticError((job, order, "source total"))
    active = set(tie)
    for loser in order[:-1]:
        tally = dict.fromkeys(active, 0)
        for x, (_, rank) in zip(counts, columns):
            for c in rank:
                if c in active:
                    tally[c] += x
                    break
        if min(active, key=lambda c: (tally[c], tie.index(c))) != loser:
            raise ArithmeticError((job, order, tally))
        active.remove(loser)
    return added


def compare(samples, expected, actual):
    if not isinstance(actual, list) or len(actual) != len(expected):
        raise ValueError("Wrong number of thresholds")
    for sample, want, got in zip(samples, expected, actual):
        if type(got) is not int or got != want:
            raise ValueError(dict(case=sample, milp=want, observed=got))


def main():
    samples = list(cases())
    expected = [solve(**sample) for sample in samples]
    run = subprocess.run(["node", "bridge.mjs"], input=json.dumps(samples),
                         text=True, stdout=subprocess.PIPE, check=True, timeout=15)
    actual = json.loads(run.stdout)
    compare(samples, expected, actual)
    damaged = actual.copy()
    damaged[len(damaged) // 2] += 1
    try:
        compare(samples, expected, damaged)
    except ValueError:
        pass
    else:
        raise RuntimeError("Altered threshold accepted")
    print(json.dumps(dict(seed=SEED, scipy=scipy.__version__, options=[3, 4, 5],
                          profiles=len({json.dumps(s["job"]) for s in samples}),
                          paths=len(samples), zero=expected.count(0), maximum=max(expected),
                          disagreements=0, rejected_mutations=1),
                     sort_keys=True, separators=(",", ":")))


if __name__ == "__main__":
    main()
