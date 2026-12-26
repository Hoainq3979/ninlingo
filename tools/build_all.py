# Chạy: python build_all.py  → tạo lại toàn bộ data/*.json cho app
import json, os, re, subprocess, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
subprocess.run([sys.executable,'build_vocab.py'],check=True)
import importlib, pyhelp; importlib.reload(pyhelp)
from pyhelp import py_of, segment
def seg(z): return [w for w in segment(z) if re.search(r'[\u4e00-\u9fff0-9A-Za-z]',w)]
from content import LESSONS, ROADMAP
from track_map import lesson_of, PAGE
out=[]
for L in LESSONS:
    g=[dict(t=x['t'],s=x['s'],d=x['d'],ex=[[z,py_of(z),v,seg(z)] for z,v in x['ex']]) for x in L['gram']]
    d=[[sp,z,py_of(z),v,seg(z)] for sp,z,v in L['dlg']]
    out.append(dict(n=L['n'],lv=L['lv'],zh=L['zh'],py=py_of(L['zh']),vi=L['vi'],gt=L['gt'],goal=L['goal'],gram=g,dlg=d))
json.dump(dict(lessons=out,roadmap=ROADMAP),open('../data/lessons.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
# Thư viện nghe: 128 file MP3 sách Phát triển Hán ngữ – Khẩu ngữ sơ cấp I, mở trên Google Drive
src='../../Giao Tiep So Cap 1/SC_Noi-Mp3-Quyen I'
drv={'folder':'1SkXhvRW3hD8Ajm3II4N7DdnDiYFXdNP-','files':{}}
if os.path.exists('drive_audio.json'): drv=json.load(open('drive_audio.json',encoding='utf-8'))
tracks=[]
for f in sorted(os.listdir(src),key=lambda f:(int(re.match(r'\d+',f).group()))):
    n=int(re.match(r'\d+',f).group())
    tracks.append(dict(n=n,t="Mở đầu (片头)" if n==0 else f"Track {n:02d}",drive=drv['files'].get(f),l=lesson_of(n),p=PAGE.get(n)))
json.dump(dict(folder=drv['folder'],tracks=tracks),open('../data/audio.json','w',encoding='utf-8'),ensure_ascii=False,indent=0)
print('lessons',len(out),'tracks',len(tracks))
