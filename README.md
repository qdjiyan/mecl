# -
缠论模型

## V44 多机协作

仓库采用 Git SHA-256 对象格式。请使用支持该格式的 Git 客户端（已验证 Git 2.56.0）。在获得访问权限的机器上打开终端，执行以下命令。

~~~sh
git clone https://github.com/qdjiyan/-.git chan-model
cd chan-model
~~~


首次克隆后，在仓库根目录运行以下命令，生成第 44 版回放并检查基线。需要 Node.js 24，无需安装依赖。

~~~sh
node work/run.cjs
~~~

先读 [规则与判例](规则与判例.md) 和 [17 股清单](outputs/同级别分解与转折K时序17股清单.html)。清单内可打开第 40 版试延图及第 44 版回放。用浏览器打开本机生成的 HTML 即可查看。完整任务分组见 [任务表](任务表.md)。

## 第一阶段协作入口

[手绘库与标准答案](validation/README.md) · [纠错与反例](validation/corrections.md) · [关键原图与原声](course/media/README.md) · [多机协作规范](协作规范.md)

1,791 个标的的 46,668 个手绘对象已归档。先看[同端异型 51 条](validation/differences.md)和[断层、手绘覆盖](validation/queue.md)。早期历史日历缺失时保留偏移，候选日期不计入模型判定。

~~~sh
node work/drawings.cjs 600703
node work/answers.cjs
~~~

## 课程与证据

[53 讲课程目录](course/README.md) · [线段复核顺序](course/guide.md) · [手绘判例](course/cases/README.md) · [校对与存疑](course/checks.md)

建议另一台机器的 AI 先读线段复核顺序，再查讲次、笔记页和案例。仓库收录了已有笔记的定位、复习题与参考判断。另附经选择的 11 张原图和 11 段原声，完整课程留在本机，引用时说明证据来源。下面的检索和自检可以离线运行。

~~~sh
node work/course.cjs 正向一笔 反向
node work/course.cjs L09 00:37:12
node work/course.cjs --check
~~~

## 当前进度

这是线段规则引擎、固定样本与核验记录。未包含大语言模型权重、聊天全文、完整课程、同花顺原始画线目录或登录资料。没有实时更新。课程时点来自已有复核笔记。缺少原课或手绘时明确写出待核项。

全市场使用截至 2026-12-11 的 5,216 只固定样本。第 39 版 60,155 条实线、37 只断层。第 44 版 63,276 条实线、31 只断层，14 只不再报断层、8 只新增。93 只有补充历史，按个股回放可另选。17 股用可用的补充历史，不能与固定起点统计混用。

17 只来自第 40 版问题集，4 只分解与 6 只时序待核。另 7 只第 44 版在转折当日就成段，作为回归样本，仍待手绘对照。雪龙集团已更正为 2025-04-29 底、2026-03-18 顶。

## 其他机器如何复现

在仓库根目录运行 `node work/run.cjs --full` 可以额外核对 5,216 只股票的统计。本次实测 Node.js 24.22.3，克隆完成后可离线运行。若要逐项核对，在 work 目录执行下列命令。

~~~sh
node build.cjs
node review17.cjs
node test44.cjs
node verify44.cjs
node check44.cjs
node batch44.cjs
~~~

依次验证 17 股逐项结果、影线边界与四条实线、4,848 次逐日截断、图表、全市场统计。新增结果写到 results，脚本对照固定基线，若改动造成差异请解释。第 38 版旧对照未打包并从验证中移除。第 44 版图表由行情和引擎生成，不重复提交生成文件。list17.py 仅用于从基线重建原清单，含人工说明，不能自动更新判断。

work/seg44.js 是规则实现，overlay39.js 处理显示。start-check.cjs 改为解码 quotes44.json，摆脱原机路径。layers40.json 是试延输入，review17.json 是基线。第 40 版试延只用于发现问题。第 44 版页面可切回第 39 版对照。

## 多机协作

每台机器单独克隆，从更新后的默认分支创建自己的分支，例如 `git switch -c review/a-pc02`。组别按任务表分配，提交报告和必要改动后推送自己的分支并发起 Pull Request。合并前核对差异。

可以把下段交给另一台机器上的 AI。

> 先读 README.md、协作规范.md、course/guide.md、规则与判例.md、任务表.md，在仓库根目录执行 node work/run.cjs。选择分配给你的组，按逐日可见证据核查，先列分歧。保留基线，把报告另存为 reviews/组别-机器代号-日期.md。附上代码差异和验证结果。涉及未提供的原课或手绘，请写明需要核对的时间点，不要宣称已核实。

各机通过分支和 Pull Request 协作。聊天记录不会同步，其他机器需要单独启动 AI 并授予仓库访问权限。
