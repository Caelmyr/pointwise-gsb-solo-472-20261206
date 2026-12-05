# 交接读件核验报告（实站位置 / 朝向 / 曲率核方向）

核验器：`src/handover.mjs` → 用原台 `src/geometry.mjs` 真积分重建 Survey 轨，对每行按 (x, y, heading, curvature) 同时核 west/east 两种有向走法，
**不采信文件名或 CSV 的 entry 列**；CSV 为 9 位小数，匹配容差 2e-6。

# 原件一：Survey 西端实走一站（app 下载）

- 结论：**方向核验通过·行程未完**（机器判定 verified-partial）
- 表内声明：track=`survey`，entry=`west`（列内出现：west）
- 实站几何核出：track=`survey` length=2 peak=0.19，方向 **west**
- 进度/未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）（station 最大=1，四段制完成 station=4）

## 逐项核对

| station | s | x | y | heading | curvature | 结果 |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.000000000 | 0.000000000 | 0.000000000 | 0.000000000 | 0.000000000 | 一致 |
| 1 | 2.000000000 | 1.993529713 | 0.119722572 | 0.180000000 | 0.180000000 | 一致 |

> 方向由实站位置、朝向、曲率按原台 Gauss–Legendre 真积分重算，不采信文件名或 entry 列。

```
交接核验结论：方向核验通过·行程未完
表内声明：track=survey entry=west
几何实推方向：west
未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）
实站行数：2（含 station 0  set-out 位；第一个移动实站为 station 1）
各实站 x/y/heading/curvature 与原台真实积分一致（容差 2e-6）。
```

# 原件二：Survey 东端实走一站（app 下载）

- 结论：**方向核验通过·行程未完**（机器判定 verified-partial）
- 表内声明：track=`survey`，entry=`east`（列内出现：east）
- 实站几何核出：track=`survey` length=2 peak=0.19，方向 **east**
- 进度/未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）（station 最大=1，四段制完成 station=4）

## 逐项核对

| station | s | x | y | heading | curvature | 结果 |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.000000000 | 7.329367752 | 2.764229362 | -2.521592654 | 0.000000000 | 一致 |
| 1 | 2.000000000 | 5.671677916 | 1.646289558 | -2.601592654 | -0.080000000 | 一致 |

> 方向由实站位置、朝向、曲率按原台 Gauss–Legendre 真积分重算，不采信文件名或 entry 列。

```
交接核验结论：方向核验通过·行程未完
表内声明：track=survey entry=east
几何实推方向：east
未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）
实站行数：2（含 station 0  set-out 位；第一个移动实站为 station 1）
各实站 x/y/heading/curvature 与原台真实积分一致（容差 2e-6）。
```

# 反例 A：相反方向表（真西走数据，entry 改标 east）

- 结论：**退件**（机器判定 rejected）
- 表内声明：track=`survey`，entry=`east`（列内出现：east）
- 实站几何核出：track=`survey` length=2 peak=0.19，方向 **west**
- 进度/未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）（station 最大=1，四段制完成 station=4）

## 退件须说明的不符项

| 站 | 项 | 表内记录 | 原台重算 | 差 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | curvature | 0.18 | -0.08 | 0.260000000 | 表内 entry=east，但实站几何匹配的是 west 端 |
| 1 | heading | 0.18 | -2.601592653589793 | 2.781592654 | 表内 entry=east，但实站几何匹配的是 west 端 |
| 1 | x | 1.993529713 | 5.671677915832405 | -3.678148203 | 表内 entry=east，但实站几何匹配的是 west 端 |
| 1 | y | 0.119722572 | 1.646289557679801 | -1.526566986 | 表内 entry=east，但实站几何匹配的是 west 端 |
| 0 | x | 0 | 7.329367751947473 | -7.329367752 |  |
| 0 | y | 0 | 2.764229362148907 | -2.764229362 |  |
| 0 | heading | 0 | -2.521592653589793 | 2.521592654 |  |
| 0 | outgoing_slope | 0.09 | -0.04 | 0.130000000 |  |
| 1 | incoming_slope | 0.09 | -0.04 | 0.130000000 |  |
| 1 | outgoing_slope | -0.065 | 0.015 | -0.080000000 |  |

> 方向由实站位置、朝向、曲率按原台 Gauss–Legendre 真积分重算，不采信文件名或 entry 列。

```
交接核验结论：退件
表内声明：track=survey entry=east
几何实推方向：west
未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）
实站行数：2（含 station 0  set-out 位；第一个移动实站为 station 1）
不符项（站/项/记录值/原台重算值/差）：
  - station 1 · curvature: recorded=0.18 expected=-0.08 diff=0.260000000；表内 entry=east，但实站几何匹配的是 west 端
  - station 1 · heading: recorded=0.18 expected=-2.601592653589793 diff=2.781592654；表内 entry=east，但实站几何匹配的是 west 端
  - station 1 · x: recorded=1.993529713 expected=5.671677915832405 diff=-3.678148203；表内 entry=east，但实站几何匹配的是 west 端
  - station 1 · y: recorded=0.119722572 expected=1.646289557679801 diff=-1.526566986；表内 entry=east，但实站几何匹配的是 west 端
  - station 0 · x: recorded=0 expected=7.329367751947473 diff=-7.329367752
  - station 0 · y: recorded=0 expected=2.764229362148907 diff=-2.764229362
  - station 0 · heading: recorded=0 expected=-2.521592653589793 diff=2.521592654
  - station 0 · outgoing_slope: recorded=0.09 expected=-0.04 diff=0.130000000
  - station 1 · incoming_slope: recorded=0.09 expected=-0.04 diff=0.130000000
  - station 1 · outgoing_slope: recorded=-0.065 expected=0.015 diff=-0.080000000
```

# 反例 B：改过朝向的表（station 1 heading 改号）

- 结论：**退件**（机器判定 rejected）
- 表内声明：track=`survey`，entry=`west`（列内出现：west）
- 实站几何核出：无匹配
- 进度/未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）（station 最大=1，四段制完成 station=4）

## 退件须说明的不符项

| 站 | 项 | 表内记录 | 原台重算 | 差 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 1 | heading | -0.18 | 0.18 | -0.360000000 |  |

> 方向由实站位置、朝向、曲率按原台 Gauss–Legendre 真积分重算，不采信文件名或 entry 列。

```
交接核验结论：退件
表内声明：track=survey entry=west
几何实推方向：无法匹配任何原台配置
未完状态：只到第 1 个实站（共 4 段，未完；已走 1/4 段）
实站行数：2（含 station 0  set-out 位；第一个移动实站为 station 1）
不符项（站/项/记录值/原台重算值/差）：
  - station 1 · heading: recorded=-0.18 expected=0.18 diff=-0.360000000
```

# 原件三：选定路线 lane 2/.19 西端真完成四段（app 下载 CSV）

- 结论：**核验通过·全程完成**（机器判定 verified-complete）
- 表内声明：track=`lane`，entry=`west`（列内出现：west）
- 实站几何核出：track=`lane` length=2 peak=0.19，方向 **west**
- 进度/未完状态：已走完 4 段（终站 station 4）（station 最大=4，四段制完成 station=4）

## 逐项核对

| station | s | x | y | heading | curvature | 结果 |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.000000000 | 0.000000000 | 0.000000000 | 0.000000000 | 0.000000000 | 一致 |
| 1 | 2.000000000 | 1.992792057 | 0.126340423 | 0.190000000 | 0.190000000 | 一致 |
| 2 | 4.000000000 | 3.890289815 | 0.748179905 | 0.380000000 | 0.000000000 | 一致 |
| 3 | 6.000000000 | 5.787787573 | 1.370019388 | 0.190000000 | -0.190000000 | 一致 |
| 4 | 8.000000000 | 7.780579629 | 1.496359810 | 0.000000000 | 0.000000000 | 一致 |

> 方向由实站位置、朝向、曲率按原台 Gauss–Legendre 真积分重算，不采信文件名或 entry 列。

```
交接核验结论：核验通过·全程完成
表内声明：track=lane entry=west
几何实推方向：west
未完状态：已走完 4 段（终站 station 4）
实站行数：5（含 station 0  set-out 位；第一个移动实站为 station 1）
各实站 x/y/heading/curvature 与原台真实积分一致（容差 2e-6）。
```

