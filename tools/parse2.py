import re, json
HAN=re.compile(r'[\u4e00-\u9fff]')
PY=r"[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüńňɑ’'\s\-…\.]+"
entry_re=re.compile(r'^(\d+)\s*[\.．]\s*([^:：(（a-zA-Z]+?)\s*[:：]?\s*('+PY+r')\s*[\(（]\s*([^)）]*)[\)）]\s*[:：]\s*(.*)$')
entry_re2=re.compile(r'^(\d+)\s*[\.．]\s*([^:：(（a-zA-Z]+?)\s*[:：]\s*('+PY+r')\s*[:：]\s*(.*)$')
head_re=re.compile(r'^(\d+)\s*[\.．]\s*([\u4e00-\u9fff…（）()/]+[^a-zA-Z:：]*)\s*[:：]?\s*('+PY+')?$')
def clean(s): return re.sub(r'\s+',' ',s).strip()
def parse(fn, level, base):
    lines=[l.strip() for l in open(fn,encoding='utf-8').read().split('\n')]
    lesson=None; det={}; order={}
    for i,l in enumerate(lines):
        m=re.search(r'NEW HSK\d - BÀI (\d+)',l)
        if m: lesson=int(m.group(1))+base
        if not lesson: continue
        m=entry_re.match(l); hv=''
        if m: no,hz,py,hv,vi=m.groups()
        else:
            m=entry_re2.match(l)
            if m: no,hz,py,vi=m.groups()
        if m and HAN.search(hz):
            hz=clean(hz)
            ex=[]; j=i+1
            while j<len(lines) and j<i+45 and not (entry_re.match(lines[j]) or entry_re2.match(lines[j]) or head_re.match(lines[j])):
                ex.append(lines[j]); j+=1
            vi_ex=[]; zh_ex=[]; rad=[]
            started=False
            for x in ex:
                x2=x.lstrip('•').strip()
                if not x2 or x2.startswith('NEW HSK') or x2.startswith('====') or x2.isdigit(): continue
                if x2.startswith('例如'): started=True; continue
                if re.match(r'^[\u4e00-\u9fff\u2E80-\u2FFF\u31C0-\u31EF⺀-⻿亻讠钅饣纟氵扌忄刂阝冫礻衤宀廾彡夊夂丶丿乚亅冂冖凵勹匚卩厶廴彳辶艹罒疒癶]{1,3}\s*[:：]\s*\S',x2):
                    rad.append(x2); continue
                if HAN.search(x2):
                    if len(HAN.findall(x2))>=2 and not re.match(r'^[\u4e00-\u9fff]$',x2): zh_ex.append(clean(x2))
                else:
                    if started and re.search(r'[a-zA-ZÀ-ỹ]',x2) and not x2.startswith('Chú ý'): vi_ex.append(clean(x2))
            key=(lesson,hz)
            if key not in det:
                det[key]=dict(hz=hz,py=clean(py),hv=clean(hv),vi=clean(vi),zh_ex=zh_ex,vi_ex=vi_ex,rad=rad)
            continue
    return det
d1=parse('hsk1_slide.txt',1,0); d2=parse('hsk2_slide.txt',2,13)
# summary lists: lines like "1. 今天" possibly followed by pinyin line
def summ(fn,base):
    lines=[l.strip() for l in open(fn,encoding='utf-8').read().split('\n')]
    lesson=None; res={}
    for i,l in enumerate(lines):
        m=re.search(r'NEW HSK\d - BÀI (\d+)',l)
        if m: lesson=int(m.group(1))+base
        if not lesson: continue
        if entry_re.match(l) or entry_re2.match(l): continue
        m=re.match(r'^(\d+)\s*[\.．]\s*([\u4e00-\u9fff][\u4e00-\u9fff…（）()/]*)\s*[:：]?\s*(.*)$',l)
        if m:
            hz=m.group(2); rest=m.group(3).strip(' ()（）:：')
            if not rest and i+1<len(lines) and re.match('^'+PY+'$',lines[i+1]) and lines[i+1]: rest=lines[i+1]
            res.setdefault(lesson,{}).setdefault(re.sub(r'[（(].*?[)）]','',hz) if '（' in hz and lesson else hz, rest)
    return res
s1=summ('hsk1_slide.txt',0); s2=summ('hsk2_slide.txt',13)
out=[]
for det,summ_ in ((d1,s1),(d2,s2)):
    lessons=sorted(set([k[0] for k in det])|set(summ_.keys()))
    for L in lessons:
        seen=set()
        for (l,hz),v in det.items():
            if l==L: out.append(dict(lesson=L,**v)); seen.add(hz)
        for hz,py in summ_.get(L,{}).items():
            if hz not in seen and not any(hz in s or s in hz for s in seen):
                out.append(dict(lesson=L,hz=hz,py=py,hv='',vi='',zh_ex=[],vi_ex=[],rad=[],todo=1)); seen.add(hz)
json.dump(out,open('vocab_draft.json','w',encoding='utf-8'),ensure_ascii=False,indent=0)
from collections import Counter
print(len(out), sum(1 for x in out if x.get('todo')))
print(sorted(Counter(x['lesson'] for x in out).items()))
