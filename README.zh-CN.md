# dsh-think-summary

[English](README.md) | [简体中文](README.zh-CN.md)

[![上游 npm](https://img.shields.io/npm/v/@drifter-yh/dsh-think-summary?label=upstream%20npm)](https://www.npmjs.com/package/@drifter-yh/dsh-think-summary)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![DeepSeek Harness 0.3.0-rc.3 / rc.4](https://img.shields.io/badge/dsh-0.3.0--rc.3%20%7C%20rc.4-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.3.0-rc.4)

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 用的插件：把每一步的
思考原文压成 **1–2 句中文进度**，30 分钟的长任务也能一眼扫完；想看原文，点开还是完整思维链。

> 社区插件，非 DeepSeek 官方产品，不受官方维护。

本 fork 由 [koutakutenn-sys](https://github.com/koutakutenn-sys) 维护，仓库地址：
[koutakutenn-sys/dsh-think-summary](https://github.com/koutakutenn-sys/dsh-think-summary)。

## 解决什么问题

Harness 显示的是模型的**原始**思维链。长任务里就是这个样子：

- 折叠态：只有一行没什么信息量的摘录，外加「执行了命令、已读取文件、已搜索代码」这类步骤清单；
- 展开态：几千字的意识流，顺序还是模型想到哪写到哪。

Codex 看起来舒服，是因为它显示的是**模型自己产出的摘要**（OpenAI 的 reasoning summary 通道）。
DeepSeek 没有这个通道，想得到同样的体验，只能本地再生成一层——每步多一次便宜的模型调用。

## 装上是什么样

装之前：

```text
› 思考   The user reports a UI issue after the latest changes: a message shows raw
         evidence (the fallback) at the front, trace panel shows 24 tools…
```

装之后：

```text
› 思考  我已检查摘要的请求流程，接下来核对额度逻辑。
```

- 一段思考结束后，原生「思考」行可以在助手开始回答前显示摘要。展开后可看原文或切换官方译文，助手发出的图片由 Harness 原生渲染。
- 摘要超出一行时，悬停 300 毫秒后横向滚动。移开指针或点击思考行会重置滚动。
- 摘要保存在本机，重启后可恢复。三小时以前的思考段只查询已有摘要。

## 安装

使用 Harness `0.3.0-rc.3` / `0.3.0-rc.4` 时，请从 GitHub 安装这个 fork。

```bash
dsh plugin --profile web add github:koutakutenn-sys/dsh-think-summary
```

桌面版可在 **插件 → 添加插件** 中输入 `github:koutakutenn-sys/dsh-think-summary`。

装完需要**重启一次 Harness**：宿主半边是以模块形式加载的，不支持热替换。

## 配置

配置写在你 profile 的 `cordis.patch.yml`（或插件配置面板）：

```yaml
- id: think-summary
  name: '@drifter-yh/dsh-think-summary'
  config:
    provider: opencode-go          # 任意已注册的模型路由
    model: deepseek-v4.1-flash     # 用便宜、快的模型
    enabled: true                  # 总开关；false 完全不调模型
    maxOutputTokens: 2000          # 推理 + 正文的总预算
    maxInputChars: 6000            # 超长思考留头留尾截断
    maxCallsPerSession: 300        # 单会话成本上限
    maxCallsTotal: 600             # 单进程成本上限
```

| 字段 | 默认 | 含义 |
| --- | --- | --- |
| `enabled` | `true` | 总开关，关掉后只保留界面、不调模型 |
| `provider` / `model` | `opencode-go` / `deepseek-v4.1-flash` | 用来做摘要的路由 |
| `maxInputChars` | `6000` | 超过就留头留尾截断 |
| `maxOutputTokens` | `2000` | 单次补全预算 |
| `timeoutMs` | `25000` | 单次超时 |
| `minChars` | `160` | 更短的思考不值得花一次调用 |
| `maxCallsPerSession` / `maxCallsTotal` | `300` / `600` | 硬性成本上限 |
| `cacheFile` | `~/.dsh/storages/think-summary/cache.json` | 落盘缓存位置 |

应急开关：浏览器控制台执行
`localStorage.setItem('dsh-think-summary.enabled','false')`，当前页面立刻停止请求，不用改 profile。

## 原理

```text
浏览器                                               宿主进程
┌───────────────────────────┐   POST /summarize   ┌──────────────────────────────┐
│ 折叠思考行预览             │ ──────────────────▶ │ ctx.llm.stream()             │
│ 思考段结束即请求摘要       │ ◀────────────────── │   用配置的 provider/model     │
│                           │     1–2 句进度       │ 内容指纹缓存 + 预算闸门       │
└───────────────────────────┘                     └──────────────────────────────┘
```

- 客户端把摘要放在原生折叠思考行。缺少 Portal 的客户端使用输入框上方和回复末尾的扩展槽。
- 一段思考结束后即可请求摘要，同一轮的其余内容可以继续流式输出。
- 宿主用截断后思考文本的哈希查找摘要，最近 2,000 条写入本机。较早的思考段通过 `/lookup` 查询缓存。
- 摘要不可用时，原生思考预览仍显示原文摘录。

## 成本与延迟

生成一条未缓存的摘要需要额外请求模型，费用和延迟取决于配置的模型及输入长度。打开三小时以前的思考段只会读取缓存。

客户端对生成摘要的请求采用滑动窗口限速，**每 10 分钟最多 60 次**。到顶后行内显示「摘要已暂停」，
窗口滑过去自动恢复，不会像旧版那样「一页 240 次，用光就永远停摆」。宿主明确返回
`skipped`（预算用尽/关闭）时，同样的内容 10 分钟内不再重试，滚动来回挂载也不会空打端点。

## 隐私与安全

- 思考文本只发给为摘要配置的 provider。
- 摘要缓存在本地 `~/.dsh/storages/think-summary/cache.json`。
- HTTP 端点（`/dsh-think-summary/*`）只接受回环连接，请求体上限 512 KB，
  `summarize` 必须是 POST，同时最多两个模型调用。
- 没有遥测、没有埋点，除模型请求外不产生任何外连。

## 兼容性

- 支持 Harness `0.3.0-rc.3`、`0.3.0-rc.4` 和 `>=0.2.2-rc.1 <0.2.3-0`。在 `0.3.0-rc.3` / `0.3.0-rc.4` 上，摘要请求由宿主 WebServer 鉴权。
- 原生思考行支持 `@deepseek-ai/dsh-experimental-cot-translation-bundle`。

## 已知限制

- **只出中文要点**，多语言还没接。
- 有些路由只提供 `low/high/max` 三档、关不掉思考，所以 `maxOutputTokens` 必须留够预算，
  默认 2000 就是这么来的。

## 排查

| 现象 | 检查 |
| --- | --- |
| 完全没有要点 | 检查插件是否启用，再从已登录的 Harness 会话同源访问 `/dsh-think-summary/status`。 |
| 行内显示「摘要已暂停」 | 悬停看原因：限速等窗口滑过；`budget` 调大宿主预算 |
| 返回 `skipped: budget` | 调大 `maxCallsPerSession` / `maxCallsTotal` |
| 宿主日志出现「摘要输出超长」 | 调大 `maxOutputTokens` 或调小 `maxInputChars` |
| 升级 Harness 后失效 | 提 issue，附上 Harness 版本与控制台报错 |

## 开发

```bash
node --check index.js
node --check client.js
npm pack --dry-run
```

发布走 GitHub Actions：推 `v*` tag 触发 `.github/workflows/release.yml`，带 npm provenance，
需要在仓库里配置 `NPM_TOKEN` secret。

宿主半边是 Cordis 插件（`apply(ctx, config)`），客户端半边是
`window.__ModuleLoader__.load` 注册的 ESM 模块。

## 许可证

Copyright © 2026 [KouTakutenn（koutakutenn-sys）](https://github.com/koutakutenn-sys)。
此 fork 新增改动的 MIT 许可证与版权署名见 [LICENSE](LICENSE)。上游项目和其他第三方声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
