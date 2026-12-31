"""Build review tables from a completed drawings.cjs run, without changing labels."""
from pathlib import Path
from collections import Counter
import json,csv
base=Path(__file__).resolve().parents[1]
out=base/'results'
def read(path):
    with path.open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))
def write(name,s):
    (out/name).write_bytes((s.strip()+'\n').encode('utf8'))
allrows=read(out/'all-objects.csv')
diff=[v for v in allrows if v['线型对照']=='期末异型']
reason=Counter(r['局部说明'] for r in diff)
lines=['# 同端线型差异','','手绘和模型期末连接的起止日相同，但实虚线型不同。这里只比较日期和线型。先查画线层级、复权口径和中间步骤，逐日截断后再判。模型给出的局部原因只是复核入口。','',f"共 {len(diff)} 条，涉及 {len(set(t['代码'] for t in diff))} 只。"+'，'.join(f'{k} {v} 条' for k,v in reason.most_common())+'。','','|代码|简称|起日|止日|手绘|V44|模型局部原因|','|---|---|---|---|---|---|---|']
for t in sorted(diff,key=lambda t:(t['局部说明'],t['代码'],t['起日'])):
    lines.append('|'+ '|'.join([t[s] for s in ('代码','简称','起日','止日')]+['实线' if t['线型码']=='0' else '虚线',t['V44对照'],t['局部说明']])+'|')
write('differences.md','\n'.join(lines))
watch=json.loads((base/'work/review17.json').read_text('utf8'))
gaps=[r for r in read(base/'outputs/第44版全市场差异.csv') if r['44版首次断层']]
lines=['# 断层与手绘覆盖','','固定起点的断层名单来自第 44 版全市场差异表。17 股回放使用可用的补充历史。两表有交集，不能直接相加。日期缺失时不把未找到手绘当作否定证据。','','## 第 44 版固定样本','','|代码|股票|首次断层|第 39 版对照|17 股分组|','|---|---|---|---|---|']
def group(q):return 'A' if q['split'] else 'C' if q['e'] else 'B'
for t in sorted(gaps,key=lambda r:(bool(r['39版首次断层']),r['股票代码'])):
    k=t['股票代码']
    lines.append('|'+ '|'.join([k,t['名称'],t['44版首次断层'],t['39版首次断层'] or '新增',next((group(q) for q in watch if q['k']==k),'—')])+'|')
lines+=['','## 17 股日线手绘覆盖','','末次起日按可见日线段的锚点取最大值。命中数只检查任务表给出的候选连接，不统计推测日期。A 组按拆分后的每条子段检查。','','|分组|代码|股票|可见日线段|末次起日|候选连接命中|','|---|---|---|---:|---|---|']
for q in sorted(watch,key=group):
    k=q['k']
    rr=[v for v in allrows if v['代码']==k and v['图层']=='16384_C09C8' and v['工具']=='线段' and v['可见']=='1']
    seq=[q['from']]+[t['date'] for t in q['chain']] if q['split'] else [q['near'][0]['start'],q['first']]
    hits=sum(any(sorted([t['起日'],t['止日']])==[a,b] for t in rr) for a,b in zip(seq,seq[1:]))
    lines.append(f"|{group(q)}|{k}|{q['name']}|{len(rr)}|{max((v['起日'] for v in rr),default='—')}|{hits}/{len(seq)-1}|")
write('queue.md','\n'.join(lines))
