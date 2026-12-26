# Sinh pinyin theo từ (ghép âm tiết trong cùng một từ)
import re, json, os
from pypinyin import pinyin, Style
from pypinyin.phrases_dict import phrases_dict
_here=os.path.dirname(os.path.abspath(__file__))
VPY={'名字':'míngzi','朋友':'péngyou','东西':'dōngxi','衣服':'yīfu','认识':'rènshi','喜欢':'xǐhuan','谢谢':'xièxie','时候':'shíhou','多少':'duōshao','漂亮':'piàoliang','客气':'kèqi','关系':'guānxi','先生':'xiānsheng','意思':'yìsi','告诉':'gàosu','舒服':'shūfu','收拾':'shōushi','事情':'shìqing','觉得':'juéde','知道':'zhīdào','眼睛':'yǎnjing','窗户':'chuānghu','便宜':'piányi','葡萄':'pútao','玩儿':'wánr','哪儿':'nǎr','这儿':'zhèr','那儿':'nàr','一点儿':'yìdiǎnr','有点儿':'yǒudiǎnr','北京':'Běijīng','中国':'Zhōngguó','汉语':'Hànyǔ','天津':'Tiānjīn','越南':'Yuènán'}
WORDS=set(k for k in phrases_dict if len(k)<=4)
try:
    for o in json.load(open(os.path.join(_here,'..','data','vocab.json'),encoding='utf-8')):
        for w in re.split(r'[ /（）()…]+',o['hz']):
            if 1<len(w)<=4: WORDS.add(w)
        if re.fullmatch(r'[\u4e00-\u9fff]{2,4}',o['hz']) and '/' not in o['py'] and '(' not in o['py']:
            VPY[o['hz']]=re.sub(r"[\s’']",'',o['py'])
except Exception: pass
WORDS |= set(VPY)
WORDS -= {'天天','是哪','国人','在北','打车去','汉语老'}
WORDS={w for w in WORDS if not (len(w)==2 and w[1] in '了的吗呢吧着过' and w not in ('为了','极了','除了','别的','有的','目的'))}
def segment(t):
    i=0; out=[]
    while i<len(t):
        m=re.match(r'[0-9A-Za-z.]+',t[i:])
        if m: out.append(m.group()); i+=len(m.group()); continue
        for n in (4,3,2,1):
            w=t[i:i+n]
            if n==1 or w in WORDS:
                out.append(w); i+=n; break
    return out
PUNC={'，':',','。':'.','！':'!','？':'?','、':',','；':';','：':':','“':'"','”':'"'}
def py_of(t):
    res=[]
    for w in segment(t):
        if re.match(r'[一-鿿]',w):
            res.append('de' if w=='得' else 'zhe' if w=='着' else 'ge' if w=='个' and res else VPY.get(w) or ''.join(x[0] for x in pinyin(w,style=Style.TONE)))
        elif w in PUNC:
            if res: res[-1]+=PUNC[w]
        elif w.strip():
            if res and re.match(r'[\w…]',w) and not re.match(r'[一-鿿]',w): res.append(w)
    s=' '.join(res)
    s=re.sub(r'\s+([,.!?;:])',r'\1',s)
    for p in PROPER:
        s=re.sub(r'(?<![a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü])'+p, p[:1].upper()+p[1:], s)
    s=re.sub(r'([.!?]\s+)(\w)',lambda m:m.group(1)+m.group(2).upper(),s)
    return s[:1].upper()+s[1:] if s else s
PROPER=['zhōngguó','yīngguó','měiguó','běijīng','tiānjīn','hànyǔ','yuènán','hā\'ěrbīn','hāěrbīn','dàwèi','shèngdànjié','yīngyǔ','zhōngwén']
if __name__=='__main__':
    for t in ['今天天气还可以。','我们还是打车去吧！','你是哪国人？','我在北京学习汉语。','一共多少钱？','你叫什么名字？']: print(py_of(t))
