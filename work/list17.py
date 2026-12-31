import json
from pathlib import Path
data=json.loads(Path('review17.json').read_text('utf8'))
notes={
'300365':'2026-04-09 底后来移到 04-27。07-03 回看时，02-06 底和 03-11 顶能否保留？03-04 底附近是否还有应画的虚线？',
'301130':'2026-08-31 转折时，07-30 底仍有效，近段未见完整中枢。11-19 的 MA5 为 22.35，同时跌破 22.58 和 22.44。前两段能否保留？能否从 2024-09-24 底接出第三段？',
'301251':'2026-09-30 回看时，06-24 顶 57.57 和 08-03 底 27.75 能否取代原 07-08 顶 60.92？后三段是否各自成立？原顶附近有无漏标的虚线？',
'603949':'2026-04-01 首次试延只得到一段。07-27 改到 07-21 底时，能否拆为三段？最早哪一天证据齐全？旧问题表的两个方向写反，已更正为 2025-04-29 底、2026-03-18 顶。'}
def point(x):
 return x['date']+(' 顶 ' if x['side']==1 else ' 底 ')+format(x['price'],'.2f')
def table(headers,rows):
 return '<div class="scroll"><table><thead><tr>'+''.join('<th>'+v+'</th>' for v in headers.split())+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+h+'</td>' for h in row)+'</tr>' for row in rows)+'</tbody></table></div>'
out=['''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>17 股线段复核清单</title>
<style>
body{max-width:1080px;margin:auto;padding:24px 4vw 80px;background:#f3f6f8;color:#162e42;font:16px/1.7 "Microsoft YaHei",sans-serif;font-variant-numeric:tabular-nums}h1{font-size:30px;margin:4px 0}h2{margin-top:36px;font-size:22px}h3{margin:0}small,summary{color:#526978}nav,header{display:flex;gap:14px;align-items:center;flex-wrap:wrap}header h3{margin-right:auto}a{color:#006c69;text-underline-offset:4px}article{padding:20px 24px;margin:16px 0;border:1px solid #d6e0e3;border-radius:12px;background:white;break-inside:avoid}p{margin:10px 0}summary{cursor:pointer}table{width:100%;text-align:left;border-collapse:collapse;white-space:nowrap;font-size:14px}th{background:#eef5f6}td,th{padding:7px 12px;border-bottom:1px solid #e2e8ec}.scroll{overflow:auto;margin:14px 0}.path{color:#006c69;font-weight:600}span{display:inline-block}nav{padding:8px 0}details{font-size:14px}input{padding:9px;border-radius:6px;border:1px solid #cad5dc;font:inherit}section:has(article):not(:has(article:not([hidden]))){display:none}@media print{nav,header a{display:none}body{padding:0;font-size:12px}table{font-size:11px}td,th{padding:3px}}
</style>
<small>缠论课程练习　/　第 40 版问题与第 44 版回放　/　数据截至 2026-12-11</small>
<h1>同级别分解与转折 K 时序</h1>
<p>原清单 17 只，仍有 10 只待核。先核对顶底，再逐段检查转折、中枢和顶底四法则。保留虚线标记，统计连续实线时不把虚线算作已成立的段。</p>
<nav><a href="#split">同级别分解 4</a><a href="#open">时序待核 6</a><a href="#pass">近端已成段 7</a><input type="search" placeholder="输入名称或代码筛选" aria-label="按名称或代码筛选"></nav>
<small>下表记录程序回放，尚未与同花顺手绘逐一核对。原端点失效日按旧清单的 MA5 越界记录列示。点每只股票右侧链接可查看两版图。</small>''']
idx=0
for group,title,intro in [('split','同级别分解 · 4 只','表中为第 40 版的候选拆法，各段均需单独检验。'),('open','转折 K 早于原端点失效 · 6 只待核','近端在转折日未接通。原端点失效后，先查中间有没有其他连续段，再判断能否从早期起点沿用原转折。'),('pass','转折 K 早于原端点失效 · 7 只已从近端成段','第 44 版在转折日就识别出近段，回放至期末仍保留。后来的 MA5 越界不能倒推原端点当时已失效。')]:
 out.append(f'<section id="{group}"><h2>{title}</h2><p>{intro}</p>')
 for q in data:
  if ('split' if q['split'] else 'pass' if q['e'] else 'open')!=group: continue
  idx+=1
  code=q['k']
  out.append(f"""<article id="{code}"><header><h3>{idx:02}　{q['name']} <small>{code}</small></h3><a target="_blank" href="第40版段外延伸复核.html#{code}">第 40 版原图</a><a target="_blank" href="第44版全市场复核.html#{code}">第 44 版回放</a></header>""")
  old=q['old']
  if q['split']:
   seq=[old[0]]+q['chain']
   out.append(f"""<p>{notes[code]}</p><small>原断层日 {q['gap']}　后续试延日 {q['endT']}</small>""")
   out.append(table('候选起点 候选终点 转折K 中枢构造 中枢线确认K 中枢区间',[[point(a),point(b),b['t'],b['method'],b['k'],f"{b['bottom']:.2f}–{b['top']:.2f}"] for a,b in zip(seq,seq[1:])]))
  else:
   c=q['check'][0]
   n=next(x for x in old if x['date']==c['date'])
   end=point(dict(date=q['first'],side=-q['side'],price=q['firstPrice']))
   out.append(f"""<p class="path">近端　{point(n)} → {end}</p><p>原长线候选　{point(old[0])} → {end}</p>""")
   out.append(table('转折K 原端点失效日 MA5原极值 越界日MA5 旧版近段问题',[[q['turn'],q['gap'],f"{c['original']:.2f}",f"{c['at']:.2f}",q['failed']['reason']]]))
   e=q['e']
   if e:
    assert any(z['p']==e['p'] and z['q']==e['q'] for z in q['final'])
    out.append(f"""<p>第 44 版在转折日已成段。{e['method']}，中枢线确认 K 为 {e['k']}，中枢区间 {e['lo']:.2f}–{e['hi']:.2f}。</p>""")
   elif code=='603119':
    out.append('<p>09-23 顶起的虚线仅到 10-15 底，未见完整中枢。能否改取 10-19 底？若仍不成段，10-28 后能否从 05-26 顶沿用 10-20 转折？</p>')
   else:
    out.append(f"""<p>第 44 版仍显示{q['r'][0][1]}。{q['gap']} 后，能否从 {q['from']} 沿用 {q['turn']} 的转折？中途是否已有其他连续段？</p>""")
  out.append('<details><summary>展开第 40 版原端点序列</summary>'+' → '.join('<span>'+point(v)+'</span>' for v in old)+'</details></article>')
 out.append('</section>')
assert idx==17
out.append('''<p id="empty" hidden>没有匹配的股票。</p><a href="#">回到顶部</a><script>document.querySelector('input').oninput=function(){let n=0;for(const a of document.querySelectorAll('article')){a.hidden=!a.querySelector('h3').textContent.toLowerCase().includes(this.value.trim().toLowerCase());if(!a.hidden)n++}document.querySelector('#empty').hidden=n>0}</script></html>''')
p=Path('../outputs/同级别分解与转折K时序17股清单.html')
p.write_text('\n'.join(out),'utf8')
print(p,p.stat().st_size)
