# Tạo data/vocab.json từ vocab_draft.json (tách từ slide bài giảng) + sửa tay
import re, json
from pypinyin import pinyin, Style
D=json.load(open('vocab_draft.json',encoding='utf-8'))
FIX={ (3,'日/号'):dict(hz='日 / 号',py='rì / hào',hv='nhật / hiệu',vi='Ngày (trong tháng)'),
 (3,'星期二'):dict(py="xīngqī'èr",hv='tinh kỳ nhị',vi='Thứ ba'),
 (3,'九'):dict(hv='cửu',vi='Số 9'),(3,'八'):dict(hv='bát',vi='Số 8'),
 (3,'星期六'):dict(hv='tinh kỳ lục',vi='Thứ bảy'),(3,'星期日'):dict(hv='tinh kỳ nhật',vi='Chủ nhật'),
 (3,'月'):dict(vi='Tháng; mặt trăng'),
 (4,'人'):dict(py='rén',hv='nhân',vi='Người'),
 (7,'块/'):dict(hz='块 / 元',py='kuài / yuán',hv='khối / nguyên',vi='Đồng, tệ (đơn vị tiền)'),
 (7,'再'):dict(hv='tái',vi='Lại, nữa, thêm'),(7,'别的'):dict(py='biéde',hv='biệt đích',vi='Cái khác, thứ khác'),
 (8,'里'):dict(hz='里（边）',py='lǐ(bian)',hv='lí biên',vi='Bên trong'),
 (12,'号码/'):dict(hz='号码',py='hàomǎ',hv='hiệu mã',vi='Số (điện thoại, phòng…)'),
 (13,'没'):dict(hz='没（有）',py='méi(yǒu)',hv='một hữu',vi='Không có; chưa'),
 (17,'名胜古迹'):dict(py='míngshèng gǔjì',hv='danh thắng cổ tích',vi='Danh lam thắng cảnh, di tích'),
 (21,'阴'):dict(hz='阴天',py='yīntiān',hv='âm thiên',vi='Trời âm u'),
 (21,'晴'):dict(hz='晴天',py='qíngtiān',hv='tình thiên',vi='Trời nắng, trời quang'),
 (21,'差不多'):dict(py='chàbuduō',hv='sai bất đa',vi='Xấp xỉ, gần như'),
 (5,'呢'):dict(vi='Thì sao? (trợ từ hỏi)'),(5,'汉语'):dict(vi='Tiếng Hán, tiếng Trung'),
 (5,'经济'):dict(vi='Kinh tế'),(5,'她'):dict(vi='Cô ấy, bà ấy'),(5,'它'):dict(vi='Nó (đồ vật, con vật)'),
 (5,'国'):dict(vi='Nước, quốc gia'),(5,'吗'):dict(vi='Không? (trợ từ hỏi)'),
 (13,'中国画'):dict(vi='Tranh Trung Quốc'),(19,'包'):dict(hv='bao',vi='Gói, bọc; cái túi'),
 (22,'呢'):dict(hv='ni'),(23,'哪里'):dict(hv='na lí'),(10,'有的'):dict(vi='Có (người, cái)…; một số'),
 (10,'分'):dict(vi='Phút; xu (1/100 tệ)'),(6,'先生'):dict(vi='Ông, ngài; chồng'),
 (9,'牛奶'):dict(py='niúnǎi'),(12,'喜欢'):dict(py='xǐhuan'),(5,'学习'):dict(py='xuéxí'),
 (4,'中国'):dict(py='Zhōngguó'),(5,'什么'):dict(py='shénme'),(7,'太…了'):dict(py='tài…le'),
 (10,'多长'):dict(py='duō cháng'),(14,'这儿'):dict(py='zhèr'),(16,'聊天儿'):dict(py='liáotiānr'),
 (16,'语伴'):dict(py='yǔbàn'),(17,'快…….了'):dict(hz='快……了',py='kuài…le'),(17,'听说'):dict(py='tīngshuō'),
 (17,'过节'):dict(py='guòjié'),(17,'节日'):dict(py='jiérì'),(21,'国家'):dict(py='guójiā'),(22,'正在'):dict(py='zhèngzài'),
 (13,'又…又…'):dict(py='yòu…yòu…',hv='hựu…hựu'),(15,'一……就'):dict(hz='一……就……',py='yī…jiù…'),
 (12,'从……到'):dict(hz='从……到……',py='cóng…dào…'),(23,'马马虎虎'):dict(py='mǎmǎhūhū'),
 (15,'好玩儿'):dict(py='hǎowánr'),(15,'包子'):dict(py='bāozi'),(15,'为了'):dict(py='wèile',vi='Để, vì (mục đích)'),
 (11,'下车'):dict(py='xià chē'),(2,'谢谢'):dict(hv='tạ tạ'),
}
GLUE=[('tạtạ','tạ tạ'),('Thứ2','Thứ 2'),('kỳnhất','kỳ nhất'),('Chủnhật','Chủ nhật'),('vịthập','vị thập'),('khảthị','khả thị'),('Từnhỏ','Từ nhỏ'),('tỉtrại','tỉ trại'),('Bổngữtrạng','Bổ ngữ trạng'),('thịở','thị ở')]
CONS='bdđghklqrsvxBDĐGHKLQRSVXĐ0123456789ÁÀẢÃẠA-Z'
def sp(s):
    for a,b in GLUE: s=s.replace(a,b)
    V='aăâeêioôơuưyáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ'
    T='ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹáàãéèìíòóõùúýÁÀÃÉÈÌÍÒÓÕÙÚÝẠẢẤẦẨẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỴỶỸ'
    s=re.sub('(['+T+'])(?=[bdđghklqrsvxĐA-Z0-9])',r'\1 ',s)
    s=re.sub('(['+T+'])(?=[cmnpt]['+V+'])',r'\1 ',s)
    s=re.sub(r'\s+',' ',s).replace(' ,',',').strip(' .…,')
    return s
from pyhelp import py_of
def _old_py_of(t):
    out=[]
    for seg in pinyin(t,style=Style.TONE,errors=lambda x: list(x)):
        out.append(seg[0])
    s=' '.join(out)
    s=re.sub(r'\s+([，。！？、,.!?；：])',r'\1',s)
    return s
def zclean(s):
    s=s.strip(' •')
    s=s.replace('.','。') if re.search(r'[\u4e00-\u9fff]\.$',s) else s
    return s
out=[]; seq={}
for x in D:
    k=(x['lesson'],x['hz'])
    if k in FIX: x.update(FIX[k])
    hz=x['hz'].replace('……','…') if x['hz'] not in ('从……到……','一……就……','快……了') else x['hz']
    ex=[]
    zh=[zclean(z) for z in x['zh_ex'] if not re.search(r'[a-zA-Z]|练读|绕口令|第.+课',z)][:3]
    vi=x['vi_ex']
    if len(zh)==len(vi): pairs=list(zip(zh,vi))
    else: pairs=[(z,'') for z in zh]
    for z,v in pairs[:3]: ex.append([z,py_of(z),sp(v)])
    rad=[sp(r) for r in x['rad'] if not re.search(r'课|练',r)][:6]
    L=x['lesson']; seq[L]=seq.get(L,0)+1
    out.append(dict(id=f"L{L}-{seq[L]}",l=L,hz=hz,py=x['py'].strip(),hv=sp(x['hv']).lower(),vi=sp(x['vi']),ex=ex,rad=rad))
# Bài 0: số đếm (từ phần Phát âm)
nums=[('一','yī','nhất','Số 1'),('二','èr','nhị','Số 2'),('三','sān','tam','Số 3'),('四','sì','tứ','Số 4'),('五','wǔ','ngũ','Số 5'),('六','liù','lục','Số 6'),('七','qī','thất','Số 7'),('八','bā','bát','Số 8'),('九','jiǔ','cửu','Số 9'),('十','shí','thập','Số 10'),('百','bǎi','bách','Trăm'),('千','qiān','thiên','Nghìn'),('万','wàn','vạn','Vạn (10.000)'),('零','líng','linh','Số 0')]
out=[dict(id=f"L0-{i+1}",l=0,hz=a,py=b,hv=c,vi=d,ex=[],rad=[]) for i,(a,b,c,d) in enumerate(nums)]+out
json.dump(out,open('../data/vocab.json','w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
print(len(out))
import collections
