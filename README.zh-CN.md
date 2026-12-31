# CompactEcho

[English](README.md) · **简体中文** · [快速上手](#快速上手) · [Skill 用法](#可选的-codex-skill) · [Claude Code 演示](https://crz0614.github.io/compactecho/)

CompactEcho 提供三种工具，分别用于合并 Codex 编码任务、在本地分析 Claude Code 的重复读取、离线查询测试结果。**下表测的是 `compactecho-work`，一个用 Node.js 运行的命令行工具**。它把几份工单合成一次新的 Codex 请求。无需安装 Codex Skill，也不会接管已有对话或安装钩子。

## Token 对照表

在六组实测中，工具合并比开两次独立 Codex 会话**少用 38.90% 的 Token**，比自己在一条消息里说清两项需求**多用 21.47%**。能一次说清时，直接一起说就好。

每行是完成两项修改所用的输入和输出 Token 总数，包含工具调用。最后两列分别和两种做法比较，负数表示工具用得更少。

| 任务 | 两次独立会话 | 手动一起说 | 工具合并 | 工具与两次相比 | 工具与手动相比 |
|---|---:|---:|---:|---:|---:|
| CompactEcho · 测试路径和序号 | 151,170 | 66,169 | 153,475 | +1.52% | +131.94% |
| CompactEcho · 测试筛选项 | 161,804 | 81,163 | 82,939 | -48.74% | +2.19% |
| ms · 解析正号和首尾空格 | 163,319 | 66,151 | 80,081 | -50.97% | +21.06% |
| ms · 正数标记和单位间距 | 130,109 | 76,368 | 66,679 | -48.75% | -12.69% |
| Boltons · 索引和位宽 | 180,487 | 120,541 | 100,349 | -44.40% | -16.75% |
| Boltons · 空位串转换 | 197,780 | 84,928 | 118,120 | -40.28% | +39.08% |
| **合计** | 984,669 | 495,320 | 601,643 | -38.90% | +21.47% |

例如，给时长解析器加上「支持前导正号」和「忽略首尾空格」两项功能，分开提用了 163,319 个 Token，工具合并用了 80,081 个，自己一起说只用了 66,151 个。与开两次会话相比，六组里有五组省了 Token，增加测试路径和序号的那组反而多用了 1.52%。

**Token 数量和额度要分开看。** 输入已含缓存输入，输出已含推理输出，各算一次。总降幅用合计数计算。按缓存输入、非缓存输入和输出的不同费率折算，工具比两次会话少用 **42.42% 的估算额度**，比手动合并多用 **3.46%**。这些数字不能直接换算成订阅余额的变化。

实测使用 GPT-6.2 Sol，覆盖三个项目，每组每种做法各跑一次。三种做法都通过了原有测试和独立验收。提示词也在这六组任务上调整过，合并还减少了一次会话启动和一次指定测试。单项任务和长对话能否稳定节省，仍缺少实测。[原始计数](bench/results/work.jsonl) · [实验方法和限制](bench/projects/README.md)

## 什么时候用

手上已有两份独立工单，原本要分别交给 Codex，两份都改**同一个文件**、跑**完全相同的测试命令**，而且可以一起验收，就适合合并。工具会核对文件路径和命令，两项需求是否冲突需要你判断。

### 什么时候不要用

- **只有一项修改，或两项本来就能一起说。** 直接发给 Codex 即可。单项工单只会生成普通的单项指令。
- **跨文件重构，或需要不同的测试命令。** 目标路径或命令不一致时，工具会在调用 Codex 前停止。
- **需求冲突、必须分步验收，或下一步取决于上一步结果。** 分开做，先看中间结果。
- **不信任项目或工单来源。** Codex 可以运行命令、修改文件。不要把密钥或隐私数据写进任务或附件。

## 快速上手

### 先在本地预览

需要 Git 和 Node.js（20.x 选 20.19 及以上，或使用 22.12 及以上版本）。在 Bash 或 Zsh 终端执行下面的命令。已经下载仓库的用户可进入仓库根目录，从第三行开始。

```sh
git clone https://github.com/crz0614/compactecho.git
cd compactecho
CE_WORK="$PWD/bin/compactecho-work.mjs"
node "$CE_WORK" bench/projects/example/first.json bench/projects/example/second.json
```

终端会打印两条按顺序编号的需求和一条测试命令。预览只在本地打印任务说明，无需安装 npm 依赖或登录 Codex，不消耗模型额度。

### 在自己的项目里执行

在同一个终端切换到要修改的项目根目录。参考 [first.json](bench/projects/example/first.json) 和 [second.json](bench/projects/example/second.json)，把两个需求分别存成这两个文件。每份的 `target` 填项目内的相对路径，`tickets` 填具体需求，`check` 填可运行的测试命令。两份的 `target` 和 `check` 要完全一致。

```json
{
  "target": "src/duration.js",
  "tickets": ["允许时长字符串以一个正号开头。"],
  "check": "npm test"
}
```

第二份只需把需求换成「忽略时长字符串首尾的空格」。总共支持 1 至 8 条不重复的需求。执行时目标文件必须存在，路径不能经过隐藏目录、隐藏文件或符号链接。也可以用 `-` 从标准输入读取一份 JSON。

先预览自己的两份工单。

```sh
node "$CE_WORK" first.json second.json
```

**确定要让 Codex 改代码时再执行下一条。** 建议先保存当前改动，确认终端能找到已登录的 Codex CLI。`--run` 会用当前配置启动一次 `codex exec --json -`，消耗账号额度。

```sh
node "$CE_WORK" --run first.json second.json
```

执行后请查看代码差异，分别验收两项需求。工具会核对会话是否结束、指定命令是否原样执行成功。命令写法不同、测试后又报告文件变动，或目标文件元数据变化时，工具可能无法确认通过。检查失败不会自动回滚。指定目标文件只是在提示里限制修改范围，工具没有强制隔离其他文件。

可选的 `--attach` 会把整份源码放进预览或请求。它支持不超过 8 KiB 的 UTF-8 编码 JS、MJS、TS、TSX 和 Python 文件，发送前会检查内容是否过期。敏感文件不要附加。关闭附件后，Codex 执行任务时仍可读取项目文件。

## 可选的 Codex Skill

[多工单 Skill](skills/compactecho-multiple-json-tickets-only/SKILL.md) 让 Codex 在当前会话里判断能否合并**两份或更多指定的 JSON 开发工单**。它会复用已读内容，不会再启动一个 Codex。上方命令行工具的节省比例与 Skill 分开测量。

六组双工单实测合计少用 22.82% 的 Token，估算额度少用 4.81%。加上单工单和简短问答后，Token 合计少用 13.53%，估算额度却多用 1.39%。建议只在专门处理工单的项目中启用。

在 CompactEcho 仓库根目录打开终端，把第一行改成你信任的目标项目路径，再执行下面的命令。已有同名目录时不会覆盖。

```sh
project="/path/to/your/project"
skill="compactecho-multiple-json-tickets-only"
test -d "$project" && mkdir -p "$project/.agents/skills" &&
  test ! -e "$project/.agents/skills/$skill" &&
  cp -R "skills/$skill" "$project/.agents/skills/"
```

在目标项目新开 Codex 会话，参考[示例工单](bench/projects/example/)准备两份 JSON，替换成自己的目标文件、需求和检查命令。直接说「请完成 tickets/1.json 和 tickets/2.json 两份开发工单。只修改指定的目标文件，按要求测试，简短报告。」无需点名 Skill。Codex 会判断是否适合合并，分别保留不同的检查和审批步骤。完成后请检查实际改动。

普通聊天、单项修改、只审阅不改代码的请求沿用原有方式即可。[技能发现机制](https://developers.openai.com/codex/skills/)在没读正文时也会增加少量上下文。停用时把该技能文件夹移到扫描路径之外，再新开会话。[查看 Skill 独立实测和限制](bench/skill.md)

## Claude Code 会话分析

用本地时间线查看 Claude Code 压缩上下文后重新读取了哪些文件。沿时间线上的连线，可以对比调用顺序、行号范围、SHA-256 前缀和字节数。

内置示例使用模拟数据。两次压缩后，恢复上下文共读取 65,799 字节，其中 **52,200 字节重复，占 79.3%**。两次压缩后的第一次工具调用都读取了 `src/auth/session.ts`。`src/api/routes.ts` 的内容已变化，因此不计入重复量。这里统计的是演示数据中的重复字节，与上面的 Codex 实测独立。

## 离线查询测试结果

打开本地构建生成的 `dist-cli/lookup.html`，或从成功的 CI 运行中下载 **CompactEcho-lookup** 构建产物。这个 HTML 文件可以单独使用。

拖入完整且全部通过的 pytest 或 Vitest 详细报告。文件须为 UTF-8 纯文本，不含颜色控制符，最大 2 MiB。输入测试名或参数的一部分即可按原文搜索，区分大小写。输入 `#50` 可定位报告中的第 50 条测试结果。点击结果查看原始行。对于常规 pytest 标识符，函数名和参数可以分别选中。

内置示例使用模拟数据。文件只在当前标签页中处理，不会上传。离线页不会调用模型或运行测试。

## 按需查询或精简测试输出

只想查找具体的 pytest 函数名或参数时，直接用本地解析器。结果按报告顺序输出，重名项也会保留。下列命令只需 Node.js，无需智能体、账号或 API 密钥。前两条读取已有日志，第三条会运行测试。

```sh
node plugins/compact-tests/run.mjs --field function --at 1 --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --field parameter --find 'sku-049-' --log /path/to/stdout.log
node plugins/compact-tests/run.mjs --field function --find 'test_order_049_' -- pytest -v --color=no
```

如果现有任务**只需统计 pytest 详细报告中的测试数量**，可以在智能体已经调用的测试脚本里使用以下命令。无需添加提示词或安装全局钩子。

```sh
node plugins/compact-tests/run.mjs --totals -- pytest -v --color=no
```

只有报告足够大、无异常且参数编号连续时才会折叠。在 6 组仅统计数量的模拟任务中，Codex CLI 完整会话的估算用量合计下降了 55.4%。**在修改代码的任务中，这种方式未能稳定降低用量。** 编码时请沿用原来的测试命令。如果安静模式已能满足需求，继续使用即可。[实测报告](bench/README.md)列出了对照组波动、未通过的试验和适用范围。

**从 0.3 版升级**时请注意，单独运行工具且未指定模式时，现在会原样输出。要对 pytest 或 Vitest 使用通用精简模式，请加上 `--compact`。各模式、备份和退出码详见 [Compact Tests](plugins/compact-tests/README.md)。

## 在本地运行 Claude Code 会话分析器

使用 Node.js 20 系列时，最低版本为 20.19。也可以使用 Node.js 22.12 或更高版本。

```sh
npm ci
npm test
npm run build
node dist-cli/compactecho.js --demo
npm run dev
```

打开 Vite 输出的网址。页面默认加载示例。拖入一个或多个 JSONL 文件后，选择某个会话查看时间线。汇总数据涵盖所有已加载的会话。导出前打开 **Share-Safe Redact**，即可用别名替换路径。点击示例状态旁的箭头可下载示例数据。

## Claude Code 本地分析器命令行 `compactecho`

打包后的分析器只依赖 Node.js 内置模块。构建后可以执行 `npm link`，在本机启用 `compactecho` 命令。也可以将下列命令中的 `compactecho` 换成 `node dist-cli/compactecho.js`。

```sh
compactecho --demo --json
compactecho --file first.jsonl --file second.jsonl --redact
compactecho first.jsonl second.jsonl --html report.html
compactecho --project "$PWD" --days 7
compactecho --days 30 --json > analysis.json
compactecho --help
```

未指定输入文件时，`compactecho` 默认在 `~/.claude/projects/*/*.jsonl` 中查找最近 30 天修改过的文件。按项目筛选时，分析器先将项目路径解析为绝对路径，再把英文字母和数字以外的每个字符替换为连字符，与项目目录名比较。

如果使用自定义存储目录，请直接指定文件。显式指定的文件不受时间筛选限制。HTML 报告可以独立打开，输出文件名必须尚未被占用。

## Claude Code 本地分析器的计数规则

1. **会话与调用。** 每个输入文件按记录顺序作为一个独立会话处理。系统标记的上下文压缩事件、压缩元数据和用于补充识别的摘要标记会将会话分段。同一条助手消息里调用多个工具只计一次，纯文本消息不计。
2. **读取内容与路径。** 按工具调用 ID 配对成功的 `Read` 请求与结果。优先使用结构化的文件正文，其次使用返回的字符串或用换行符拼接的文本块。后两者可能包含工具添加的格式。路径中的反斜杠会转成正斜杠，并去掉开头的 `./`。分析器不会访问原文件核对路径、解析符号链接或统一大小写。
3. **重复读取。** 使用 `TextEncoder` 按 UTF-8 计算返回文本的字节数。每次读取只与同一会话较早分段中相同路径的读取比较。若 SHA-256 摘要和起止行号均相同（含首尾行），记为完全重复，优先取最近一次匹配。否则取匹配字节数最多的重叠部分。比对时将 CRLF 统一为 LF，并忽略末尾的换行符。换行格式不同时，只统计规范化后匹配的字节。每次读取只计一个匹配结果。
4. **新增与变化。** 行号范围没有重叠时，记为新增读取。范围有重叠但找不到匹配内容时，记为**内容变化后的重读**，计入的重复字节为零。输出截断或格式差异也会造成这种结果，因此不能据此断定文件被修改过。
5. **恢复期重复率。** 每次上下文压缩后的第 1 至第 5 次工具调用属于恢复期。如果下一次压缩更早发生，恢复期提前结束。将所有恢复期内的重复字节总数除以同期所有成功读取的文件字节总数，分母包括新增和内容变化的读取。空窗口不贡献字节，分母为零时显示 0%。文件排名和重复字节总数涵盖所有跨分段的重复读取，不限于恢复期。
6. **单位与估算。** 1 KB 等于 1,000 字节。Token 数采用**约每 4 个字符对应 1 个 token** 的粗略估算法，实际计算时将 UTF-8 字节数除以 4 再四舍五入。中文等非 ASCII 文本的误差可能很大。

恢复工作有时必须重读上下文。`compactecho` 的重复读取统计无法衡量缓存命中、实际计费 token、可以省去的工作量或节省的金额。

## Claude Code 本地分析器的隐私与限制

以下说明仅适用于 Claude Code 会话分析页面和 `compactecho` 命令。`compactecho-work --run` 会将任务交给 Codex 执行，并消耗模型额度。

本地分析器不调用模型，不提供上传接口，不收集遥测数据，也不加载外部资源。浏览器在内存中处理所选文件，`compactecho` 命令只读取本地文件。两者都不会发送会话记录。解析大型记录可能需要较多时间和内存。

导出结果不含工具输入或文件正文。JSON 中保留元数据和内容摘要。分享卡片默认缩短常见的用户主目录和仓库路径前缀。启用 **Share-Safe** 模式后，文件名和目录名也会替换为别名，保留目录层级和文件扩展名。由于别名和摘要的生成方式固定，仍可能通过它们关联不同报告。发布前请先检查报告内容。

解析器会标记格式错误的行、不支持的记录、执行失败的工具和缺失的结果。得出结论前请先查看警告。搜索结果和任意 Shell 命令的输出均不作为文件正文统计。

## 开发与部署

`compactecho` 命令与 React 工作台共用 `src/core/` 中的同步 TypeScript 模块。CI 使用 Node.js 20 测试。向 main 分支推送或手动触发 Pages 工作流时，只发布 `dist/` 目录。请在仓库的 Pages 设置中将发布来源设为 GitHub Actions。

[MIT](LICENSE) © 2026 Vesper Chen
