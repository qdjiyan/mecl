"""Read a local DrawLine_Fresh snapshot. Only allowlisted fields leave the source."""
import argparse,base64,gzip,json,re,struct,xml.etree.ElementTree as ET
from collections import Counter,defaultdict
from decimal import Decimal,ROUND_HALF_UP
from pathlib import Path
from datetime import datetime
ROOT=Path(__file__).resolve().parents[1]
DAILY='16384_C09C8'
def price(s):
    return str(Decimal(s).quantize(Decimal('0.01'),rounding=ROUND_HALF_UP)) if s else None
def stamp(x):
    return datetime.strptime(str(x)[:8],'%Y%m%d').date().isoformat()
def read_day(file):
    if not file.is_file():return []
    buf=file.read_bytes()
    start,stride=struct.unpack_from('<HH',buf,10)
    if stride<20 or (len(buf)-start)%stride:return []
    rows=[stamp(struct.unpack_from('<I',buf,i)[0]) for i in range(start,len(buf),stride)]
    return rows if sorted(set(rows))==rows else []
def note(text):
    if re.search(r'\d{7,}|https?://|@|微信|电话|密码|账号|身份证|[A-Za-z]:[\\/]',text,re.I):
        raise ValueError('Review a possibly private annotation locally before export')
    return text
def run(src,history,dest):
    quotes=json.loads((ROOT/'work/quotes44.json').read_text('utf8'))
    if not src.is_dir():raise ValueError('DrawLine_Fresh directory missing')
    stats=Counter()
    docs=[]
    for f in sorted(src.glob('*/*.xml')):
        m,k=f.parent.name.split('_',1)
        assert re.fullmatch(r'\d+',m) and re.fullmatch(r'[0-9A-Za-z]{6}',k)
        assert re.fullmatch(r'\d+_[0-9A-Fa-f]+',f.stem)
        q=quotes.get(k) if m in ('17','33') else None
        daily=f.stem==DAILY
        days={}
        for label,calendar in [('V44',[stamp(t[0]) for t in json.loads(gzip.decompress(base64.b64decode(q[4])))] if daily and q else []),
                ('THS',read_day(history/('shase' if m=='17' else 'sznse')/'day'/(k+'.day')) if daily and m in ('17','33') else [])]:
            if calendar:days[label]=(calendar,{v:i for i,v in enumerate(calendar)})
        if len(days)==2:
            a,b=[v[0] for v in days.values()]
            lo=max(a[0],b[0]); hi=min(a[-1],b[-1])
            if lo<=hi and [d for d in a if lo<=d<=hi]==[d for d in b if lo<=d<=hi]:
                union=sorted(set(a+b));days['joined']=(union,{v:i for i,v in enumerate(union)})
        start=f.stat().st_mtime_ns
        tree=ET.fromstring(f.read_bytes().decode('gb18030').split('?>')[-1])
        assert start==f.stat().st_mtime_ns
        assert tree.tag=='DrawLineData'
        rows=[];anchors=defaultdict(set)
        for a in tree:
            assert a.tag=='DrawLine'
            v=a.find('KeyPoint')
            assert v.get('Distance')=='0' and v.get('XTime')==a.find('BasePoint').get('XTime')
            if daily and a.get('LineName')=='线段' and a.get('Show')=='1':
                anchors[(v.get('YData'),v.get('OpenPrice'))].add(stamp(v.get('XTime')))
        for a in tree:
            raw=a.find('BasePoint').get('XTime')
            assert re.fullmatch(r'\d{14}',raw)
            date=stamp(raw)
            row=dict(tool=a.get('LineName'),style=a.get('DWStyle'),show=a.get('Show')=='1',
                     color=a.get('LineColor'),width=a.get('Width'),anchor=raw,points=[])
            if a.get('TextContent'):row['note']=note(a.get('TextContent'))
            for v in a.findall('KeyPoint'):
                n=int(v.get('Distance'))
                point=dict(offset=n,y=price(v.get('YData')),open=price(v.get('OpenPrice')))
                if n==0:
                    point.update(date=date,source='anchor')
                elif daily:
                    hits={label:cal[ix[date]+n] for label,(cal,ix) in days.items() if date in ix and 0<=ix[date]+n<len(cal)}
                    if len(set(hits.values()))==1:
                        point.update(date=next(iter(hits.values())),source='+'.join(t for t in hits if t!='joined') or 'joined')
                    else:
                        point['source']='conflict' if hits else 'missing'
                        if not hits and row['tool']=='线段' and row['show']:
                            cand=anchors[v.get('YData'),v.get('OpenPrice')]
                            if len(cand)==1:
                                candidate=next(iter(cand))
                                if (candidate>date and n>0) or (candidate<date and n<0):
                                    point['possibleDate']=candidate
                else:point['source']='otherPeriod'
                stats[point['source']]+=1
                row['points'].append(point)
            rows.append(row)
        docs.append(dict(market=m,code=k,name=q[0] if q else '',layer=f.stem,objects=rows))
    assert docs
    dest.parent.mkdir(parents=True,exist_ok=True)
    # Stable order, no account identifiers, no file paths and no machine-dependent timestamps.
    data='\n'.join(json.dumps(x,ensure_ascii=False,separators=(',',':')) for x in docs)+'\n'
    dest.write_bytes(gzip.compress(data.encode(),mtime=0))
    print(len(docs),'layers',sum(len(x['objects']) for x in docs),'objects',stats)
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('drawings',type=Path)
    parser.add_argument('history',type=Path)
    parser.add_argument('--output',type=Path,default=ROOT/'results/drawings.jsonl.gz')
    args=parser.parse_args()
    run(args.drawings,args.history,args.output)
