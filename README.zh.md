---
description: '在 DeepSeek Harness 中使用 System One 做快速判断：jev 工具、注入的技能，以及按预设生效的审查门。'
kind: 'package-bundle'
---

# dsh-intuition

在 DeepSeek Harness 里做快速、可校准的判断。模型回答一个带类型的问题——是/否、
从固定选项中选一个、或在有序档位上打分——代码根据概率行动。它不写散文。

三个入口共用一个客户端：

- **`jev` 工具**：`noul`、`choice`、`score` 三种判断，一次调用可批量提问；
- **注入的技能与提示词段落**：让模型知道什么时候该用判断模型；
- **可选的 Intuition 审查门**：选中对应权限预设时，在工具执行前审查调用。

插件直接走 HTTP。`jev` 与 `jev-mcp` 仍适合人和其它 harness 使用，但本插件不会
启动子进程。

## 安装

```sh
dsh plugin --profile web add ./dsh-intuition
```

## 配置

默认使用免密钥的免费路由，两个门都关闭：

```yaml
- id: dsh-intuition
  config:
    provider: opencode-free
    approval:
      enabled: false
    gate:
      enabled: false
```

**provider** 是端点加密钥；**model** 是该端点提供的模型 id。内容类型属于模型：
Jev 读文本和图片，Gemini Decision 还读音频、视频和 PDF，Clef 读文本、图片和视频。

审查门需要在配置里加入预设行，再打开 `gate.enabled`：

```yaml
- id: permission-presets
  config:
    presets:
      intuition:
        sandbox: danger-full-access
        approval: ask
        name: Intuition
        description: 每次调用前用 System One 快速审查；不确定时询问用户。
```

细节见 [`docs/DETAIL.md`](docs/DETAIL.md) 与 [`docs/GATE.md`](docs/GATE.md)。
