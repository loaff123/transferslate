# TransferSlate

[Open the explorer](https://loaff123.github.io/transferslate/) · [简体中文](#简体中文)

Four missing ballots can make A a possible winner in the club example. If the incomplete rankings are mistakenly treated as finished, it appears to take seven.

TransferSlate explores a **single-seat instant runoff**. It reports the smallest number of missing ballots for each winner and each elimination order. A replay gives one concrete way to complete the data, with a round-by-round lower bound that explains why fewer missing ballots cannot produce that order. You can also check which results depend on breaking a tie.

## Try it offline

Run with Node.js 24. No package installation or network connection is needed for the solver.

```sh
node cli.mjs demo
node cli.mjs scan examples/macnamara.txt 0
```

- [Club ballot](examples/club.txt) has 136 recorded ballots, including 16 with hidden lower preferences. With four more ballots there are five possible orders. A, C and D can win. At three only C and D can win under the stated tie rule. See the [full output](evidence/demo.json).
- [Macnamara 2022](examples/macnamara.txt) retains two rounds of public Australian Electoral Commission totals and hides the rest. With **no missing ballots**, 36 of 40,320 orders remain possible, ending in B, C or G. The official winner was C. Every completion shown here is hypothetical. See [data and rights](REPORT.md#data-and-rights).
- [Classroom count](examples/classroom.txt) reconstructs the AEC teaching example from aggregate numbers. The second count ties B and D at 19. B leaves first under the entered priority, and D wins 31–29.

For the interactive version, serve a clean static build with Python 3 and open [the lab](http://127.0.0.1:8000/transferslate/).

```sh
dest=$(mktemp -d)
python3 -B release.py --site "$dest/transferslate"
python3 -m http.server 8000 --bind 127.0.0.1 --directory "$dest"
```

1. In **Club ballot**, move the missing count between 3 and 4. The selected path stays visible with a warning when it is outside the budget. Pick a winner to see a minimum-cost path for that winner.
2. Follow E → B → D → C → A. A needs four extra votes before B leaves. By the next round the eight BE prefixes have released their remaining preferences. Expand **Inspect completed rankings** to see the resulting ballots.
3. Under **Explore the order**, select round two and eliminate A. Earlier eliminations stay fixed. The remaining order is replaced by one requiring the fewest missing ballots under that prefix.
4. Use Tab and Enter or Space to activate buttons. The chart has a numeric alternative. On narrow screens scroll long counts horizontally. Download the SVG or the four calculation files. Files stay in the browser. Reloading resets the lab.

## Use your own counts

Use anonymous aggregate data only. Paste text into **Edit ballots** or save a plain ASCII file of up to 16 KiB.

```text
CBA
10 ABC
10 BCA
10 CAB
```

The first line lists **who leaves first** in a tie, using each letter from A through the last option once. With CBA, C loses a three-way tie. Each subsequent line gives a positive count and a strict ranking. `8 BE` ends permanently after E. `8 BE?` leaves every remaining letter to be ranked, separately for each of the eight ballots. A completely missing ballot may have any full ranking. The fully unreported count is separate from the rows.

Use 2–9 options, 1–200 rows, at most 10 million recorded ballots and 0–10 million fully missing ballots. Use decimal integers without signs or leading zeros. See [model and limits](REPORT.md).

```sh
node cli.mjs scan examples/club.txt 4 EB
node cli.mjs show examples/club.txt 4 EBDCA
node cli.mjs export examples/club.txt 4 EBDCA new-count
node cli.mjs check examples/club.txt 4 EBDCA new-count
python3 -I -B check.py new-count/replay.json
node --test verify.mjs
```

The optional prefix in `scan` filters only `conditioned`. In a full order the last letter wins. Export needs a new directory. Check regenerates and compares the four files byte for byte. For a browser download outside the current budget, append `--hypothetical` to `export` or `check`. The summary and CSV use the entered count, while the replay uses the smallest count for that order. Keep the SVG separate. Python checks one replay with integer arithmetic, without using the solver. It cannot authenticate inputs or prove that other orders are impossible.

**Limits.** These are possible results under a fixed tie priority and single eliminations down to one option. Order counts are not probabilities. This model omits skipped ranks, equal ranks, batch exclusions, historical countback, write-in processing and multi-seat rules. Do not use it to certify or forecast an election.

[Technical report, evidence, licences and full reproduction](REPORT.md) · [Acceptance criteria](ACCEPTANCE.md)

## 简体中文

社团案例中，完全未报的票从 3 张增至 4 张时，A 首次可能胜出。如果误把尚未录完的偏好当作已截止，就会认为至少需要 7 张。

TransferSlate 用于单席排序投票的教学与数据核查。它计算每个选项胜出、每条淘汰顺序成立至少需要多少张完全未报票，还能构造完整选票并逐轮复算。界面可切换简体中文。

- 使用 Node.js 24，在源码目录运行 `node cli.mjs demo`。无需安装运行依赖。网页离线启动命令见上文。
- 社团案例有 136 张已登记票，其中 16 张后续偏好未知。另有 4 张完全未报票时，120 种顺序里有 5 种可行，A、C、D 均可能胜出。选择第二轮，改变淘汰对象，观察余下顺序怎样变化。
- 运行 `node cli.mjs scan examples/macnamara.txt 0` 可复算澳大利亚 2022 年 Macnamara 选区的部分公开汇总数据。保留首选和第一次转移后，93,031 票仍有 36 种可行顺序，可能胜出者为 B、C、G。官方胜出者为 C。后续排序均为构造情景。
- 输入第一行是末位平票时优先淘汰的顺序，从 A 起连续使用 2 至 9 个大写字母，各写一次。其余每行写票数和偏好。`8 BE` 表示 8 张票到 E 截止，`8 BE?` 表示 8 张票各自的后续排序未知，必须补齐。完全未报的票另填。最多 200 组，已登记和完全未报票数分别不超过 1,000 万。
- 候选项下方分别显示采用最有利平票顺序、当前平票顺序、每轮末位唯一时的胜出门槛。点击候选项或淘汰轮次可查看转移和最低票数的计算过程。路径数量不表示胜率。
- 导出后用 `python3 -I -B check.py new-count/replay.json` 独立核对选定路径。超出当前票数的演示按该路径的最低票数构造，摘要和 CSV 仍使用原输入。命令行导出或比对这类演示时需加 `--hypothetical`。

请只使用匿名汇总数据。计算在浏览器内完成，刷新后重置。本工具采用固定平票优先级，每次淘汰一项，持续到剩下一项。未实现历史轮次回溯、批量淘汰、并列偏好或多席分配等规则。结果仅供分析和教学，不能用于官方认证或预测。详见[技术报告与来源说明](REPORT.md)。
