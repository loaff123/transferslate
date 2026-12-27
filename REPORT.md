# TransferSlate technical report

## Question and prior work

A returning student committee may have counted all first preferences while some rankings remain unentered. An auditor may also know how many whole ballots remain. The question here is what can still happen if these two kinds of missing information are kept separate.

[Jelvani and Marian (2022)](https://ojs.aaai.org/index.php/HCOMP/article/view/21992) study possible winners with outstanding ballots and give a fixed-budget feasibility algorithm. We use the same basic idea of reserving necessary support. The product reports the full thresholds, handles mixed final and open rankings, tests sensitivity to tie priority and supplies concrete completions with an independent checker. This is an original implementation. [Blom et al.](https://people.eng.unimelb.edu.au/pstuckey/papers/ecai2016.pdf) consider replacing votes to measure an IRV margin. Here no known ranking or count may be changed. The need for this specific interface in clubs is a design assumption. No user study was conducted.

## Model and exact threshold

The first line gives a permutation of A through the last letter, with the earliest tied option eliminated first. Subsequent nonempty lines each give a positive integer, horizontal whitespace and distinct letters in preference order. One trailing question mark on a non-full row opens its tail. Leading and trailing whitespace around the entire text and each line is ignored. Use ASCII and LF or CRLF. Every open row independently extends to complete rankings, possibly splitting into several groups. A closed row never extends. A fully missing ballot may be any complete permutation. The number of such ballots is k. No probabilistic assumptions are needed.

Count the highest active letter of each ballot. Final rankings with no active letter exhaust. Eliminate one option per round, continuing even past a majority. A strict majority of active ballots cannot subsequently lose under these assumptions. Full orders can therefore include rounds that a real count would skip. The last letter is the survivor.

For a proposed full order consider an elimination of e.

1. Let bᵢ count rows currently bound to i by their recorded letters. Let R count open ballots with no surviving recorded letter. These ballots can now use their unknown tails. Never include exhausted final rows in R.
2. Let hᵢ be the forced flexible support retained from earlier rounds, initially zero. Set L = bₑ + hₑ. For each other survivor i require at least h′ᵢ = max(hᵢ, L + δᵢ − bᵢ) flexible votes. Here δᵢ is one if i would leave before e in a tie, zero otherwise.
3. The round requires Q = hₑ + Σ h′ᵢ flexible votes, with the sum over the other survivors. Update the path minimum to the maximum so far of zero and Q − R. Drop e and carry h′ forward.

**Necessity.** Every counted flexible ballot on a surviving option must stay with it. Inductively its support cannot fall below the retained floor. Raising e above L only increases the competing requirements. At most k + R flexible votes are available this round, including support still on e. Hence k ≥ Q − R.

**Sufficiency.** Start with k at least the largest shortfall. Allocate only increments to the floors. An unassigned pool suffices at every step by the inequality above. After e leaves, recycle its flexible support. Release each open prefix when its last listed option leaves. For each ballot write the successive holders in order after its known prefix. Send unused supply to the eventual winner. Append any remaining letters after the winner. A gap between release and assignment is filled automatically. That ballot counts for its next holder immediately on release. In the intervening rounds this holder is a survivor, never the intended loser, so the extra support cannot prevent any specified elimination. None of the known prefix letters is still active when the ballot is released. The constructed rankings are legal, including when k exceeds the minimum. The program recounts every constructed example.

**Tie sensitivity.** For an individual path the most favourable priority lists letters in path order. This makes every δ zero. The reverse makes every δ one, forcing a unique lowest tally each round. Minimising each extreme over orders ending at a given option gives its best-priority and unique-low thresholds. The two minima may come from different orders. The latter is sufficient to win on a single completion under all priorities. It does not solve the question of winning under each priority with a different completion. Ties above the lowest tally do not matter.

**Example.** The [club profile](examples/club.txt) has 136 recorded ballots and 16 incomplete tails. For EBDCA, the second round before flexible support has A 21, B 24, C 48 and D 43. Priority ABCDE removes A in an A–B tie. A therefore needs four extra votes for B to leave. At the next step A needs seven in total, but eight BE tails are now free. The peak remains four. Mistaking both open groups for completed ballots requires seven. With a more favourable priority the minimum for A falls to three. With no low tie it is four.

## Architecture and limits

- `engine.mjs` caches tallies for all nonempty survivor subsets. Depth-first traversal shares prefix work, writes lexicographically ordered costs and option indices into typed arrays and constructs grouped ballots only on demand. For n options and g groups the table costs O(2ⁿgn), traversal and output O(n × n!) time and O(n × 2ⁿ + n × n!) storage. Enumerating all orders lets the browser answer budget and prefix queries without rerunning the search.
- The cap of nine options bounds each tree at 362,880 leaves. At most 200 groups and 10 million recorded ballots are accepted. In round r each floor is at most r(V+1) for V recorded votes. Every threshold is at most n(n−1)(V+1) ≤ 720,000,072, safely within signed 32-bit storage. The interactive missing-ballot limit is 10 million. Paths above that cap can still be demonstrated at their exact minimum.
- `io.mjs` handles grouped summaries, contiguous prefix ranges and exports. `worker.mjs` builds the arrays off the main thread. Changing a budget rescans cached costs. Local files are parsed in memory. No third-party service, font, storage or telemetry is used. The SVG shows continuing counts through the last two options. An arrow marks an elimination, × shows exhausted votes and each transfer is inferred from a surviving row's gain. For two options there is only one count. The numeric table is preferable for thin bands.
- `profile.txt` is canonical text. `summary.json` gives global thresholds, path counts, illustrative orders and the replay budget. `paths.csv` has one row per full order with its minimum, the minimum under forced truncation and feasibility at k. `replay.json` contains the job, one full order, budget, threshold, bound ledger, completed rankings and actual round counts. Ledger arrays follow alphabetical order. Source 0 denotes wholly missing ballots, and 1 onward index data rows. Equal completed rankings may appear in multiple groups. The ledger's minimum required support may differ from the realised tally due to spare votes.
- `check.py` accepts up to 256 KiB, reconstructs floors from earlier inequalities in Python integers, enforces source conservation, checks all rankings and recounts ties and exhaustions. It accepts other valid completions. It checks one specified path against the embedded job. It does not authenticate the input, certify different paths or implement jurisdiction-specific laws.

## Evidence

Run on Linux x86-64, Node.js 24.22.3, Python 3.12.14 and Chromium 156.0.8078.79. See [the acceptance criteria](ACCEPTANCE.md).

| Check | Result |
|---|---|
| Node tests | 22 groups. Individual ballot enumeration across 200 small profile/budget combinations. All fixed priorities on 24 small profiles for both extreme thresholds. Four same-length file alterations rejected. |
| [Integer optimisation](evidence/mip.json) | SciPy MILP, seed 418027. 36 profiles with 3–5 options, including nine initially all-tied, 312 orders. All thresholds agreed. A changed result was detected. |
| [Independent checker](evidence/check.json) | Seven cases and an alternative completion accepted. 24 mutations and five malformed or oversized inputs rejected. |
| [Matched comparison](evidence/benchmark.json) | Seed 209835. All 8,874 thresholds agreed across 44 profiles. 17,748 replays at the threshold and threshold + 13 succeeded. |
| [Stress](evidence/stress.json) | Four 9-option profiles including 200 groups and 10 million recorded ballots. Worst build and summary 190.531 ms. Peak RSS including CSV export 123,816 KiB. |
| Browser | Four Chromium viewports from 320 to 1366 pixels. Both languages, keyboard, accessible labels, reload, invalid data, branch navigation, offline file import, five downloads, response hashes and console checks. No physical-device or screen-reader trial. |

The MILP uses one nonnegative integer variable per legal ranking and source. Each known group must keep its total. Each elimination imposes one inequality per other survivor. The objective counts completely missing ballots. The solver must report optimality. Its rounded solution is recounted with integers. This independent formulation uses a floating-point optimisation library. Small-case exhaustive checks complement it.

For timing, both methods use the same transition arithmetic, subset cache design, 15 s per method and 384 MiB process limit. Each uses one pinned CPU and a 192 MiB V8 old-space cap. The baseline binary searches each order separately via a budget predicate, using 141,016 predicate calls per pass. The direct method traverses shared prefixes once. Five repetitions per profile alternate execution order. Sums of per-profile medians were 1.986 ms direct and 20.591 ms repeated search ([raw times](evidence/times.json)). This measures one fixed-priority threshold table, excluding startup, replay, tie analysis and UI. These short timings vary. This comparison does not measure other software or the best algorithm for a single budget query.

The four small fixtures and 40 generated profiles were also tested by forcibly ending hidden tails. That changed 4,188 order thresholds and missed 14 winner possibilities across 11 profiles. It produced no extra winners. Any ended path also works with open tails by assigning their remaining support to its eventual winner. The club example was selected to illustrate a change. These counts do not estimate real error prevalence.

An early CSV renderer accumulated a string per order. The process reached 273,628 KiB by the next build, exceeding the 256 MiB summary budget. The final renderer preallocates 32 ASCII bytes per order plus header space. Browser review caught silent truncation of nine-digit budgets and reuse of an invalid field's previous value. Both have regression checks.

## Reproduce

Use [runtime.lock](runtime.lock). Node runs the main tool and tests alone. For the full suite use a Linux system with Chromium available as `chromium`. Replace CPU 0 with a permitted CPU where necessary. The following commands run from the source root.

```sh
set -eu
tmp=$(mktemp -d)
python3 -m venv "$tmp/env"
py="$tmp/env/bin/python"
"$py" -m pip install --only-binary=:all: -r requirements.txt
"$py" -m pip check
node --test verify.mjs
node cli.mjs demo > "$tmp/demo.json"
cmp "$tmp/demo.json" evidence/demo.json
node cli.mjs export examples/club.txt 4 EBDCA "$tmp/club"
node cli.mjs check examples/club.txt 4 EBDCA "$tmp/club"
"$py" -I -B check.py "$tmp/club/replay.json"
"$py" -I -B check.py --test > "$tmp/check.json"
cmp "$tmp/check.json" evidence/check.json
"$py" -I -B reference.py > "$tmp/mip.json"
cmp "$tmp/mip.json" evidence/mip.json
taskset -c 0 node --max-old-space-size=192 benchmark.mjs > "$tmp/benchmark.json"
cmp "$tmp/benchmark.json" evidence/benchmark.json
taskset -c 0 node --max-old-space-size=192 benchmark.mjs --times > "$tmp/times.json"
taskset -c 0 node --max-old-space-size=192 benchmark.mjs --stress > "$tmp/stress.json"
"$py" -B browser.py "$tmp/screens"
"$py" -I -B release.py "$tmp/TransferSlate.zip"
```

Use a fresh output directory and append `--live` to the browser command to check the published version. Timing and RSS vary. A recovery archive includes a SHA-256 manifest. Verify it inside the extracted folder with `sha256sum -c MANIFEST.sha256`. Archive ordering and timestamps are fixed. Compression bytes can vary across runtimes.

## Data and rights

- [Australian Electoral Commission, Macnamara 2022](https://results.aec.gov.au/27966/Website/HouseDivisionPage-27966-322.htm). Letters A–H follow the eight columns of the full distribution table from left to right. [The input](examples/macnamara.txt) keeps first preferences and splits D's 1,349 ballots by first transfer. Each subsequent tail is hidden. All 36 feasible orders at zero missing reproduce the first two totals. The actual final pair was B 35,120 and C 57,911. The model's illustrative continuation does not reconstruct the historical ballots or subsequent count.
- [AEC Get Voting](https://education.aec.gov.au/getvoting/content/instructions-counting.html). We constructed one profile consistent with three rounds of published totals. ABCD reproduces the example's tie outcome. Its general countback procedure differs from a fixed priority.
- Aggregate numbers recoded into original anonymous examples. Australian Electoral Commission, © Commonwealth of Australia 2017 per its [general notice](https://www.aec.gov.au/footer/copyright.htm), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). No logo, maps, artwork or individual vote records included. No endorsement implied. Other fixtures are synthetic.
- Original code, diagrams and text are all rights reserved. No separate open-source licence is granted. Optional verification uses NumPy and SciPy (BSD-3-Clause and bundled component notices), Playwright (Apache-2.0), greenlet (MIT and PSF-2.0), pyee (MIT), typing_extensions (PSF-2.0) and Chromium under its own terms. None of those packages or binaries ships in the site or archive.
