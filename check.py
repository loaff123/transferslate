"""Independent check of one elimination order and a completion, using Python integers."""

import json
import sys
from pathlib import Path

CAP = 256 * 1024
LIMIT = 10_000_000


def need(condition, reason):
    if not condition:
        raise ValueError(reason)


def unique(pairs):
    result = dict(pairs)
    need(len(result) == len(pairs), "duplicate key")
    return result


def integer(raw):
    need(len(raw) <= 10 and raw.isdigit(), "invalid integer")
    return int(raw)


def decode(raw):
    need(len(raw) <= CAP, "file exceeds 256 KiB")
    return json.loads(raw.decode("utf-8"), object_pairs_hook=unique, parse_int=integer,
                      parse_float=integer, parse_constant=integer)


def fields(obj, keys):
    need(type(obj) is dict and obj.keys() == set(keys.split()), "unexpected fields")


def same(actual, expected, reason):
    # Python equality treats true as 1. Keep the JSON type distinction.
    need(json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True), reason)


def ranking(rank, tie):
    return (type(rank) is str and 0 < len(rank) <= len(tie)
            and len(set(rank)) == len(rank) and set(rank) <= set(tie))


def tally(groups, active):
    counts = dict.fromkeys(active, 0)
    released = exhausted = 0
    for group in groups:
        for name in group["rank"]:
            if name in counts:
                counts[name] += group["count"]
                break
        else:
            if group.get("open"):
                released += group["count"]
            else:
                exhausted += group["count"]
    return counts, released, exhausted


def bounds(rows, tie, order):
    """Rebuild the lower bound from all prior inequalities, without supply simulation."""
    letters = sorted(tie)
    history = []
    peak = 0
    for round_no, loser in enumerate(order[:-1]):
        active = order[round_no:]
        base, released, _ = tally(rows, active)

        # A surviving option cannot lose votes from unknown tails or new ballots.
        # Every prior round therefore imposes a floor on this round's support.
        forced = dict.fromkeys(active, 0)
        for past, low, known in history:
            for name in active:
                strict = tie.index(name) < tie.index(past)
                forced[name] = max(forced[name], low + strict - known[name])
        low = base[loser] + forced[loser]
        extra = {}
        for name in active[1:]:
            strict = tie.index(name) < tie.index(loser)
            extra[name] = max(0, low + strict - base[name] - forced[name])
        reserved = sum(forced.values()) + sum(extra.values())
        peak = max(peak, reserved - released)
        history.append((loser, low, base))
        yield dict(out=loser, base=[base.get(x, 0) for x in letters], low=low,
                   add=[extra.get(x, 0) for x in letters], reserved=reserved,
                   released=released, minimum=peak)


def verify(case):
    fields(case, "job order k minimum ledger ballots rounds")
    job, order, k = case["job"], case["order"], case["k"]
    fields(job, "tie rows")
    tie, rows = job["tie"], job["rows"]
    need(type(tie) is str and 2 <= len(tie) <= 9
         and "".join(sorted(tie)) == "ABCDEFGHI"[:len(tie)], "invalid tie order")
    need(ranking(order, tie) and len(order) == len(tie), "invalid elimination order")
    need(type(rows) is list and 1 <= len(rows) <= 200, "invalid row count")
    for row in rows:
        fields(row, "rank count open")
        need(type(row["count"]) is int and row["count"] > 0, "invalid group size")
        need(type(row["open"]) is bool and ranking(row["rank"], tie)
             and (not row["open"] or len(row["rank"]) < len(tie)), "invalid source ranking")
    counts = [r["count"] for r in rows]
    need(sum(counts) <= LIMIT, "too many recorded ballots")
    ledger = list(bounds(rows, tie, order))
    same(case["ledger"], ledger, "incorrect lower-bound ledger")
    minimum = ledger[-1]["minimum"]
    same(case["minimum"], minimum, "wrong order threshold")
    # Allow exact threshold demonstrations beyond the interactive budget.
    need(type(k) is int and minimum <= k <= max(LIMIT, minimum), "invalid budget")

    ballots = case["ballots"]
    need(type(ballots) is list, "expected ballot groups")
    left = [k] + counts
    for group in ballots:
        fields(group, "source count rank")
        src, count, rank = group["source"], group["count"], group["rank"]
        need(type(src) is int and 0 <= src < len(left), "invalid source")
        need(type(count) is int and 0 < count <= left[src], "invalid ballot count")
        left[src] -= count
        need(ranking(rank, tie), "invalid ballot ranking")
        if src:
            row = rows[src - 1]
            need(rank.startswith(row["rank"]), "source prefix changed")
            if not row["open"]:
                need(rank == row["rank"], "fixed ranking changed")
                continue
        need(len(rank) == len(tie), "incomplete ballot")
    need(not any(left), "missing ballots")

    rounds = []
    for i, loser in enumerate(order[:-1]):
        active = order[i:]
        votes, _, exhausted = tally(ballots, active)
        tied = "".join(x for x in tie if votes.get(x) == min(votes.values()))
        need(tied[0] == loser, "ballots produce a different elimination")
        rounds.append(dict(out=loser, tally=[votes.get(x) for x in sorted(tie)],
                           exhausted=exhausted, tied=tied))
    same(case["rounds"], rounds, "incorrect round record")
    return dict(verified=True, order=order, k=k, minimum=minimum, winner=order[-1])


def test():
    import subprocess
    from copy import deepcopy

    script = """
    import {complete, parse, threshold} from './engine.mjs'
    const fixtures = [
      ['ABC','3 A?\\n2 BC\\n5 C','ABC'],
      ['BAC','2 A\\n2 B\\n2 C','BAC'],
      ['CDBA','5 ABC?\\n3 D?\\n1 CB?\\n6 BA','DCAB'],
      ['ABCDEFGHI','10000000 A','ABCDEFGHI']
    ]
    const cases = []
    for (const [tie,rows,order] of fixtures) {
      const job=parse(tie+'\\n'+rows), cost=threshold(job,order)
      for (const k of [cost,cost+4]) {
        if (k<=10000000 || k===cost) cases.push({job,...complete(job,order,k)})
      }
    }
    console.log(JSON.stringify(cases))
    """
    cases = decode(subprocess.check_output(["node", "--input-type=module", "-e", script],
                                           cwd=Path(__file__).resolve().parent))
    for case in cases:
        verify(case)
    # Split a row and move an already eliminated option above C after B.
    case = deepcopy(cases[0])
    group = next(g for g in case["ballots"] if g["source"] == 3)
    group["count"] -= 1
    case["ballots"].append(dict(group, count=1))
    case["ballots"][0]["rank"] = "BAC"
    verify(case)
    bad = [b'{"k":1,"k":1}', b'{"k":10000000000}', b"0.0", b"NaN", b" " * (CAP + 1)]
    for raw in bad:
        try:
            decode(raw)
        except ValueError:
            continue
        raise RuntimeError("bad JSON accepted")
    changes = [
        ("k", False), ("minimum", -1), ("order", "AAC"), ("extra", 1),
        ("job.tie", "AAA"), ("job.rows.0.open", 1), ("job.rows.0.count", True),
        ("ballots.0.source", 99), ("ballots.0.rank", "CBA"), ("ballots.0.count", 0),
        ("ballots.1.rank", "BCA"), ("rounds.0.tied", "C"), ("rounds.0.tally.0", 123),
        ("rounds.0.exhausted", False), ("ledger.0.released", False),
        ("ledger.0.minimum", 2), ("ledger.0.add.0", True), ("ledger.1.reserved", 123),
        ("ledger.0.base.2", 9), ("ledger.1.low", 42), ("ballots", []),
        ("ballots.2.rank", "BCA"), ("ballots.0.rank", "B"), ("ballots.1.rank", "AC"),
    ]
    for path, value in changes:
        obj = cursor = deepcopy(cases[0])
        *parts, key = path.split(".")
        for part in parts:
            cursor = cursor[int(part) if part.isdigit() else part]
        cursor[int(key) if key.isdigit() else key] = value
        try:
            verify(obj)
        except ValueError:
            continue
        raise RuntimeError("accepted mutation " + path)
    return dict(verified=len(cases), alternative=1, invalid_json_or_size=len(bad),
                rejected_mutations=len(changes))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python check.py CASE.json | --test")
    if sys.argv[1] == "--test":
        result = test()
    else:
        try:
            with open(sys.argv[1], "rb") as stream:
                result = verify(decode(stream.read(CAP + 1)))
        except (OSError, ValueError, RecursionError, OverflowError):
            sys.exit("Invalid or unreadable TransferSlate case")
    print(json.dumps(result, sort_keys=True))
