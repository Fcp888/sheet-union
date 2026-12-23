<p align="center"><img src="./public/mark.svg" width="56" alt=""></p>

# Sheet Union · 多表汇总校验台

[![CI](https://github.com/Fcp888/sheet-union/actions/workflows/deploy-pages.yml/badge.svg?branch=main)](https://github.com/Fcp888/sheet-union/actions/workflows/deploy-pages.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-008462)](https://fcp888.github.io/sheet-union/)
[![License MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[在线体验 / Live Demo](https://fcp888.github.io/sheet-union/) · [中文](#中文) · [English](#english) · [Development / 本地开发](#development--本地开发) · [MIT](./LICENSE)

![Sheet Union demo merging 5 dirty Excel workbooks](docs/demo.png)

## 中文

把各部门提交的 Excel、CSV 和 TSV 汇成一份能追溯到原文件、工作表和行号的工作簿。在浏览器内对齐表头、核对主键、查找异常，全程零上传。

**一分钟体验**　打开应用，点击「体验示例文件」。程序在内存中生成并重新读取 5 份虚构的报销工作簿。默认保留 9 条记录，其中 1 条重复。北京文件的表头在第 3 行，成都文件只有表头。

1. 打开「列映射」，将杭州的「联系电话」映射到「手机号」，保留或排除「备注」。
2. 点击「去重主键」，将策略改为「保留首条」。汇总行数应变为 8。
3. 在「异常明细」点击顶部异常类型胶囊筛选（或搜索「无效日期」）定位深圳工作表第 3 行；切换到「重复组对比」并排查看冲突列，用「仅看差异」筛出数值不一致的组；点击「复制汇总」复制无敏感行值的 Markdown 审计摘要（剪贴板不可用时自动下载 `.md`）。
4. 切换到「来源统计」核对各表的读取与保留行数，再导出 XLSX，检查「汇总数据」「异常与跳过明细」「来源文件统计」。导入自己的文件会替换示例和示例设置。

### 日常使用

- 拖入文件或文件夹，也可以多选文件。支持 `.xlsx`、`.xls`、UTF-8 `.csv`（逗号）和 `.tsv`（制表符）。文件夹功能取决于浏览器支持。
- 默认选择每个文件的首个非空工作表。首个有效表头确定必需列。点击文件名可修改工作表、手填从 1 开始的表头行，或将文件移到首位。顺序会影响去重结果。
- 默认处理所有选定表，缺列也保留。打开「合并所有匹配的工作表」后，扫描每本工作簿，除建立基准的表外，匹配基准列少于一半的表会跳过。需要先映射别名时可先关掉此选项。
- 「映射预设」保存基准列、按原表头和同名列出现次序指定的映射，以及可选的列校验规则。加载时替换映射和校验并清空去重主键。兼容旧版 JSON。预设不提取文件名、数据行或主键值。**分享前请检查表头和手填规则中是否有个人信息。**
- 搜索、分页仅作用于预览。导出包含全部处理结果。切换语言会改变工作簿表名和审计用语，原始数据保持原文。

### 列校验规则

点击「列校验」，按映射后的列名设置规则，再点「应用更改」。例如，将「报销金额」设为必填，最小值填 `0`、最大值填 `1500`（含边界）。允许值用英文逗号分隔，区分大小写。非必填列的空值跳过校验。违规行高亮显示，原始位置写入「异常明细」及 XLSX 异常表，校验不会删除或改写数据。

正则表达式直接输入模式，如 `^\d{5}$`，不加斜杠。支持字符类、单字符量词、分组和分支，不支持重复分组、环视、反向引用或单词边界。模式上限 256，超过 1024 的单元格会标记为未校验（按 UTF-16 代码单元计）。

### 异常处理矩阵

| 情况 | 默认处理 | 可调整项或审计信息 |
|---|---|---|
| 标题、说明、表头错位 | 在第 1–10 行按文本密度和已知列名评分，无候选时用首个非空行 | 可逐表指定表头行。表头前内容忽略 |
| 合并单元格 | 展开所选表头行上的横向合并，保留数据原状 | 可单独启用数据区横向与纵向填充，不合成多级表头 |
| 列名差异、缺列 | NFKC 规范化、折叠空白、忽略大小写和尾部星号或必填提示，缺列补空并报告 | 可映射别名。必需列指表结构，不检查每个值必填 |
| 多列、重名、映射冲突 | 额外列保留，冲突列分开并报告，避免覆盖 | 可排除或改映射。无表头的列使用位置名称 |
| 空白、合计、重复表头 | 去除首尾空白，略过全空行。首个非空值完整匹配合计、小计、总计、Total、Subtotal、Grand Total 时跳过，允许尾部冒号 | 空白修剪与合计过滤可关闭。重复的多列表头和被过滤的合计行进入明细 |
| 重复键 | 用户设置单列或组合键后，按文本比较，全部保留并标记 | 可留首条或末条。键不完整时保留并警告 |
| 数值、日期、编号 | 根据列名或多数非空值推断。标记非数值、非法或混用的年在前日期、前导零及可能损失精度的长数字 | 不猜测修复。文本编号和纯数字补零格式按文本写入 XLSX |
| 空表、只有表头、读取失败 | 记录在明细及统计中，其他文件继续 | 忽略锁文件、常见系统杂项及不支持的扩展名 |

顶部「重复记录」统计每组第一条之外的行数，来源统计的「重复涉及行」包含组内全部行。「异常与跳过」统计事件数，同一行可有多项。警告行按每表不同的原始行号统计，包括表头警告。空表和已跳过使用 1 表示是、0 表示否。

### 隐私与边界

静态站点只加载本地打包的应用资源。生产版 CSP 禁止联网请求（`connect-src 'none'`）。没有后端、遥测、远程字体或应用持久化存储。刷新即清空当前会话。下载文件由用户保管。关闭来源列只影响汇总表，审计表仍含文件名和定位信息。

- 建议优先使用 XLSX。CSV 只导出汇总行，使用 UTF-8 BOM、双引号和 CRLF。可能被识别为公式的文本会加单引号。Excel 打开 CSV 时仍可能把编号转成数值，请按文本导入。
- 只读取原始数据及已有公式缓存。不会重算公式或保留宏、格式、图表、数据透视表等。原始数字已丢失的精度和前导零无法恢复。
- 表头和类型推断属于启发式判断，请复核。仅处理可信文件。内存开销取决于单元格数量，解析、校验及导出在主线程运行。超大工作簿可能卡顿或超出内存。测试覆盖 200 个小型工作簿，不能据此推断任意文件大小的容量。

## English

Combine department submissions into a workbook that traces each row to its original file, sheet and one-based row number. Align headers and review dirty data in the browser with zero uploads.

**Try it in a minute** · Switch to **EN** and select **Try Demo Files**. Five fictional expense workbooks are written and read in memory. The preview starts with nine records and one duplicate. Beijing has two banner rows. Chengdu only has a header.

1. In **Mapping**, map Hangzhou’s `联系电话` to `手机号`. Keep or exclude `备注`.
2. Open **Key columns** and choose **Keep first**. Eight records remain.
3. In **Issues**, click the issue-type filter pills (or search for “Invalid date”) to locate row 3 in the Shenzhen workbook. Open **Duplicate groups** to compare colliding keys side-by-side with **Values differ only**, and use **Copy summary** for a cell-value-free Markdown audit summary (falls back to `.md` download).
4. Check the input and kept counts under **Sources**, then export the audit workbook and open **Merged**, **Issues** and **Sources**. Importing your files replaces the demo and its settings.

### Working with submissions

- Drop files or folders, or use the pickers. Supported inputs are `.xlsx`, `.xls`, UTF-8 comma-separated `.csv` and tab-separated `.tsv`. Folder support varies by browser.
- The first nonempty sheet per workbook is selected. The first usable header defines the required columns. Click a file to change sheets, override a one-based header row or move that file first. Order affects duplicate winners.
- Selected sheets are included even if columns are missing. **Merge all matching sheets** scans every workbook and skips sheets below 50% coverage of required columns, except the sheet establishing the baseline. Turn it off to map variants first.
- Presets retain baseline columns, mappings by literal header and occurrence, and optional column validations. Loading replaces mappings and validations and clears key selection. Older JSON presets still work. The app copies no filenames, records or key values into presets. **Check headers and hand-entered rules for personal information before sharing.**
- Search and pagination affect the preview only. Export includes the entire result. Switching languages translates audit labels and sheet names while leaving source content unchanged.

### Column validation rules

Open **Validation**, select a mapped output column and choose **Apply changes** after editing your columns. Try making `报销金额` **Required** with an inclusive range of `0` to `1500`. Either bound can be left blank. **Allowed values** takes a comma-separated, case-sensitive list. Optional blanks skip all checks. Violations highlight rows and appear with source coordinates in **Issues** and the XLSX Issues sheet. Validation leaves data intact.

Enter a regex without slashes, such as `^\d{5}$` for five digits. The bounded matcher supports character classes, single-character quantifiers, groups and alternatives. It rejects repeated groups, lookaround, backreferences and word boundaries. Patterns are limited to 256 UTF-16 code units. Cells over 1,024 units get a “regex skipped” issue.

### Dirty-data matrix

| Condition | Default behavior | Controls and audit |
|---|---|---|
| Banners or shifted headers | Score rows 1–10 by text density and known names, falling back to the first populated row | Override per sheet. Rows before the header are ignored |
| Merged cells | Fill across merged headers on the selected row | Independently fill across and down inside data merges. Multi-level headers are not reconstructed |
| Variant or missing fields | Normalize Unicode width with NFKC, collapse whitespace, ignore case and trailing stars or 必填 hints. Report missing fields and leave them blank | Map aliases. Required means column presence, not a nonempty value in every row |
| Extra or duplicate labels | Keep extras, split collisions into distinct columns and report them | Exclude or remap. Unnamed fields get positional labels |
| Whitespace, totals, repeated headings | Trim edges and drop blank lines. Skip totals when the first populated cell is exactly 合计, 总计, 小计, Total, Subtotal or Grand Total with optional colon | Disable trimming or total filtering separately. Repeated multi-column headers and totals appear in Issues |
| Duplicate keys | After choosing one or more columns, compare text and flag all matches | Keep first, last or all. Retain incomplete keys with a warning |
| Numbers, dates and identifiers | Infer by column name or majority of populated values. Flag text in numeric fields, invalid or mixed year-first dates, leading zeros and potential precision loss | No speculative correction. Text IDs and digit-only zero-padded displays stay text in XLSX |
| Empty, header-only or unreadable | Audit the source and continue the batch | Office locks, common OS clutter and unsupported extensions are ignored |

The **Duplicates** counter excludes the first record per group. **Duplicate rows** in Sources includes all group members. Issues counts events. Warning rows count distinct source coordinates per sheet, including header warnings. Blank and skipped flags use 1 for yes and 0 for no.

### Privacy and limits

Production loads bundled static assets with a CSP containing `connect-src 'none'`. There is no backend, telemetry, remote font or persistent app storage. Reloading clears the session. Downloads remain on your device. Turning off `_source_file`, `_source_sheet` and `_source_row` only affects merged data. Audit sheets still identify sources.

- Prefer XLSX for identifiers. CSV contains only merged rows, with a UTF-8 BOM, quoted fields and CRLF endings. Formula-like text is prefixed with an apostrophe. Excel can still infer numeric types from CSV. Import identifier columns as text.
- The merger reads values and available formula caches. It cannot recalculate formulas, restore lost numeric precision or retain macros, styling, pivot tables or charts.
- Header and type guesses need review. Use trusted files. Parsing, validation and export run in memory on the main thread. Very large inputs may freeze the tab or exceed memory or Excel limits. Tests cover 200 small workbooks, with no guarantee for arbitrary file sizes.

## Development / 本地开发

Node.js 24 + npm · React + TypeScript + Vite · SheetJS CE 0.20.3 pinned to its official tarball in `package.json`.

```sh
npm ci
npm run dev
```

```sh
npx tsc --noEmit
npm test
npm run build
npx playwright install chromium
npm run test:ui
npm run preview
```

- `npm test` runs workbook round trips and the mounted React workflow in jsdom. `npm run test:ui` launches Chromium against the built site and checks downloads, import, responsive width and session reset.
- `npm test` 执行工作簿往返及 jsdom 中的 React 操作测试。先构建再执行 `npm run test:ui`，在 Chromium 中验证下载、导入、窄屏宽度和刷新清空。
- Serve `dist/` over HTTP. The build uses relative paths and injects the production CSP. Development uses Vite’s live connection.
- 通过 HTTP 托管 `dist/`。生产版采用相对路径并注入 CSP，开发模式使用 Vite 热更新连接。

### GitHub Pages

In **Settings → Pages**, choose **GitHub Actions** as the source. The [workflow](./.github/workflows/deploy-pages.yml) checks pull requests targeting `main` and deploys successful builds from `main`. Only `dist/` is published.

在仓库 **Settings → Pages** 将来源设为 **GitHub Actions**。面向 `main` 的拉取请求执行测试，`main` 构建通过后只发布 `dist/`。
