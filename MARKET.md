# 大肥鱼用量悬浮窗 · dsh-fat-fish-hud — 市场投稿材料

> 投稿目标：dshmarket（数据来自 awesome-dsh-plugin 目录）。
> 市场本身不收条目；收录方式是向 `awesome-dsh-plugin/awesome-dsh-plugin`
> 提一个 PR，只加一个 `data/plugins/<owner>__<repo>.yml` 文件。

## 一句话简介

**中文**：给 DeepSeek Harness 的常驻桌面用量悬浮窗：实时余额、消费、Token、API 调用，任务列表一键跳回任意一轮对话，白天/黑夜、圆形进度小窗和呼吸灯。

**English**: An always-on-top Windows widget for DeepSeek Harness: live balance, spend, tokens and API calls, a task list that jumps back to any turn, light/dark themes and a circular 100-tick progress ring.

## 分类

`usage`（Usage & Billing）。

## 长描述（中文）

大肥鱼用量悬浮窗把 DSH 的用量信息放到一个始终置顶的小卡片里，不占用对话界面。

- 四行实时数据：余额、Token、消费、API 调用次数；余额/消费可一键在人民币与美元之间切换（两者单位保持一致）；Token 可在缩写与精确值之间切换。
- 任务列表：当前对话的进行中任务和以前的任务，按轮次排列；进行中蓝色开口弧、完成绿色、异常/中断黄色、结果导出失败红色；点任意一行自动切到 DSH 并跳转到对应轮次。
- 收起后是圆形小窗：鲸鱼图标、4 字状态（梳理/分析/答复/完成/异常）和 100 刻度进度环；思考/分析时旋转、答复时填充、完成时绿色呼吸、异常黄色、导出失败红色。
- 白天 / 黑夜主题；窗口可拖动、可收起；位置和主题会记住。

系统要求：Windows 10/11、DeepSeek Harness Desktop。插件内置悬浮窗 exe，安装后会自动释放到
`%LOCALAPPDATA%\dsh-fat-fish-hud\` 并启动，不需要单独下载。

## Long description (English)

Fat Fish HUD puts your DeepSeek Harness usage into a compact always-on-top card, without covering the chat.

- Four live rows: balance, tokens, spend and API calls. Balance/spend toggle together between CNY and USD; tokens toggle between compact and exact values.
- Task list for the active conversation, newest first: running (blue open arc), done (green), interrupted/abnormal (yellow), result-export failure (red). Click any row to focus DSH and jump to that turn.
- Collapsed, it becomes a circular chip with a 100-tick progress ring: spins while thinking/analysing, fills while answering, breathes green on success, yellow on interruption/abnormal, red on export failure.
- Light/dark themes, draggable and collapsible, remembers position and theme.

Requirements: Windows 10/11 and DeepSeek Harness Desktop. The widget is bundled
inside the plugin (`assets/FatFishHud.exe`), installed to `%LOCALAPPDATA%` and
launched on load, so there is no separate download.

## 关键词 / Keywords

DeepSeek Harness, DSH, usage, balance, token, cost, floating widget, always-on-top, task list, Windows, 悬浮窗, 用量, 余额, 消费

## 提交到 awesome-dsh-plugin

文件路径：`data/plugins/ZTKZYCZ__dsh-fat-fish-hud.yml`（本仓库已放在 `submission/` 下，直接复制到 fork 即可）

```yaml
url: https://github.com/ZTKZYCZ/dsh-fat-fish-hud
name: ZTKZYCZ/dsh-fat-fish-hud
category: usage
description:
  en: 'An always-on-top Windows widget for DeepSeek Harness: live balance, spend, tokens and API calls, a task list that jumps to any turn, and a 100-tick circular progress ring with a breathing lamp.'
  zh: '常驻桌面的 DSH 用量悬浮窗：实时余额、消费、Token、API 调用，任务列表一键跳回任意一轮对话，100 刻度圆形进度环与呼吸灯。'
```

## 投稿步骤

1. 把本目录推到公开仓库 `ZTKZYCZ/dsh-fat-fish-hud`（package.json 已有 `dsh.bundle`、MIT 许可证、README）。
2. Fork `awesome-dsh-plugin/awesome-dsh-plugin`。
3. 把 `submission/data/plugins/ZTKZYCZ__dsh-fat-fish-hud.yml` 原样复制到 fork 的 `data/plugins/` 下。
4. 提交 PR，分类写 `usage`，附仓库地址。
5. 合并后 dshmarket 站点与内置市场自动刷新（通常一天内）。

## 备注

- 市场只认 awesome-dsh-plugin 的目录 PR，dshmarket 仓库本身不收条目。
- 条目描述是纯文本/双语；YAML 里描述含 `: ` 时要加引号。
- 悬浮窗 exe 已在 `assets/FatFishHud.exe`，插件加载时会自动释放并启动；若 exe 正在运行导致覆盖失败，下次 DSH 启动会重试。
- 截图/图标：目录目前只收 GitHub 上的位图；截图放 README 最稳。
