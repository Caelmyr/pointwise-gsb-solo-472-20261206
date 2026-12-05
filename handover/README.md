# Easement Yard 换线试车单 · 交接包（gsb_solo_472_1）

本目录是按任务要求从**原工作台**实际处置后留下的全部原件与核验结果。总册是仓库根目录的
[`sheet.html`](../sheet.html)（换线试车单），交互核验页是 [`receiver.html`](../receiver.html)。

## 打开方式

```bash
cd /workspace
python3 -m http.server 8000      # 环境中已在 8000 端口运行
```

- 换线试车单总册：<http://localhost:8000/sheet.html>
- 原工作台首页：<http://localhost:8000/index.html>（新增了到总册/接收页的导航，原功能与原 30 项测试不变）
- 接收站速度卡页：<http://localhost:8000/receiver.html>（初始与“换空”均显示 **待补**）

## 结论速览

| 事项 | 结果 | 关键实值 |
| --- | --- | --- |
| Survey 西端实走一站 | 几何核出方向 **west**，行程 **1/4 段未完** | station 1：κ=**+.180000000**，heading=+.180000，(x,y)=(1.993529713, .119722572) |
| Survey 东端实走一站 | 几何核出方向 **east**，行程 **1/4 段未完** | station 1：κ=**−.080000000**，heading=−2.601593，(x,y)=(5.671677916, 1.646289558) |
| 两张 Survey PNG | 字节相同（纸面图一模一样） | md5 `2ab9459dc707237417fb5baf0d6f4462`（west/east 各一份） |
| 反例 A 相反方向表 | **退件**：station 1 `curvature` 记录 +.18 vs 东端应算 −.08（另列 heading/x/y/斜率不符） | `verify/counterfeit-opposite-entry.csv` |
| 反例 B 改过朝向表 | **退件**：station 1 `heading` 记录 −.18 vs 原台重算 +.18（差 −.36） | `verify/counterfeit-heading-tampered.csv` |
| 路线比选（21 档） | 可装 4 档：2/.19、2/.20、3/.09、4/.05 | 约束 y∈[1.45,1.62]、\|H\|≤.42、max\|κ′\|≤.10、东端回零 |
| 少占弧长选择 | **lane 段长 2 / 峰 .19（采用并实走完工）** | 弧长 **8**，出口横移 **1.496359810**，max\|κ′\| **.095**，maxH .38 |
| 少要转向变化选择 | **lane 段长 4 / 峰 .05（备选，Pareto 前沿另一端）** | 弧长 **16**，出口横移 **1.593077811**，max\|κ′\| **.0125**，maxH .20 |
| 被压住不推荐 | 2/.20 与 2/.19 同弧长但率 .10>.095，两项被压 | `route/route-comparison.md` |
| 原控件实走 | 2/.19 west：两站后**另存**（moves=2）→ Open 重开恢复 station 2 → 实走第 3、4 站完工（moves=4，Move 禁用） | 完工终站 (7.780579629, 1.496359810)，heading/κ 回 0 |
| 速度卡一 RX-472-A0（v0=1.5, a=0, 限 .5） | **接收** | 全程 f=2vaκ+v³κ′=**0.320625**（四段各侧恒定） |
| 速度卡二 RX-472-AP08（v0=1.5, a=+.08, 限 .5） | **退件** | 全局最紧 **第 4 段末端 s=8.000000（东端出轨侧，κ′=+.095）\|f\|=0.630065**；s=6 接缝左（第3段 κ′=−.095）.600829 超、右（第4段 κ′=+.095）.491897 未超 |
| 换空读数 | 只显示 **待补**，无判定、不沿用前卡 | `receiver/empty-reading.json`、`receiver/receiver-empty-daibu.png` |
| 换档后重开完工单 | 先换 lane 4/.05 设定，再 Open 完工 2/.19 档：控件回档、station 4、仍可导出五站 CSV | `run-lane-2x019-west/evidence-reopen-completed-after-gear-change.png` |

## 目录

```
handover/
  survey/                 西/东各一站的 Survey PNG（两张同图）、真走 CSV、Run JSON、Run PNG、操作截图
  verify/                 交接核验器结果：handover-verification.md、verification-report.json、
                          两张反例 CSV（相反方向 / 改过朝向）
  route/                  21 档真实积分比较 route-comparison.{md,json} + 原台面板逐档读数 live-panel-metrics.json
  run-lane-2x019-west/    采用档的两段中途档、完工档、完工 CSV/Run PNG/底板 PNG、
                          station2/重开/完工/换档后重开截图、重开导出 CSV
  receiver/               两张独立速度卡 JSON + 核验报告 JSON + 汇总 MD + 空读数 JSON + 页面截图
  sheet-full.png          sheet.html 整页渲染截图（CJK 字体环境）
  server.log              本地 http.server 访问日志
```

新增代码（不改原工作台行为）：

- `src/handover.mjs`：CSV 解析 + 按 x/y/heading/curvature 对 west/east 双方向几何匹配，
  输出站/项级不符与未完状态；不采信 `entry` 列。
- `src/receiver.mjs`：速度律全程正速核验、`2vaκ+v³κ′` 每段连续峰（解析驻点+网格+黄金分割）、
  接缝两侧各自斜率、含等号接收判定、`emptyReading()` 待补。
- `src/receiver-page.mjs` + `receiver.html`：交互接收页（交卡/载卡/换空/实卡台账）。
- `sheet.html` + `tools/build-sheet.mjs`：换线试车单总册。
- `test/handover.test.mjs`、`test/receiver.test.mjs`、`test/route-choice.test.mjs`：新增 16 项规格测试。
- `tools/`：`analyze-routes.mjs`、`analyze-receiver.mjs`、`verify-tables.mjs`、`build-sheet.mjs`、
  `run-pipeline.sh`（Node 流水线）；`drive_app.py`（Playwright 驱动原台实走并下载）、
  `check_reopen_complete.py`、`check_sheet.py`（浏览器核验/截图）。

## 复跑

```bash
# 1) Node 分析 + 核验 + 出单 + 全部测试（需要 handover/ 下已下载的 CSV 作为核验输入）
bash tools/run-pipeline.sh

# 2) 重新用真实浏览器操作原台、下载全部原件并检查 receiver 页
#    （本机使用 /opt/pointwise-env 自带 Playwright 与 chrome-headless-shell）
PYTHONPATH=/opt/pointwise-env/site-packages python3 tools/drive_app.py
PYTHONPATH=/opt/pointwise-env/site-packages python3 tools/check_reopen_complete.py
PYTHONPATH=/opt/pointwise-env/site-packages python3 tools/check_sheet.py

npm test          # 46 tests / 46 pass（原 30 + 新增 16）
```

无头浏览器若要正确显示中文截图，需有 CJK 字体；本环境已把
`fonts-wqy-microhei` 安装到 `~/.local/share/fonts` 并 `fc-cache`。

## 缺件 / 待补说明

- 任务要求的 Survey 双向实走件、路线比较、采用路线四段完工件、两张速度卡均已由原台/核验器实际产出，无缺失原件。
- 接收站在**未交卡时**的读数按要求保持“待补”（`receiver.html` 初始态与“换空”按钮），不继承任何前卡判定。
- 备选需求选择 `4/.05` 只做到原台 Set-out 面板读数与真积分比较（未替它实走四段）；
  若需要该档完工件，在原工作台选 Lane / West / 段长 4 / 峰 .05 走完四站并导出 CSV、Run 即可，
  `src/handover.mjs` 与 `src/receiver.mjs` 可直接复用（接收卡只需把轨道换成该档 `makeTrack(stockOf(...))`）。
