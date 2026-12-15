"""Stage the three approved sprint PDFs, their page images, and reader inventory."""
import argparse, hashlib, io, json, shutil
from pathlib import Path
import fitz
from PIL import Image
root=Path(__file__).resolve().parents[1]
ap=argparse.ArgumentParser(description=__doc__)
ap.add_argument('input',type=Path,nargs='?',help='Override: folder containing the three delivered PDFs; default uses canonical native asset PDFs')
args=ap.parse_args()
folder=args.input
books=[
 ('politics-sprint','政治','肖四五科全收录 · 冲刺政治',15,'*肖四五科独立复习提纲*.pdf','0fbf5bdbaa6c745e2a171c455f2c19457fb36a7746b0439d8bd00cf337791ebd'),
 ('english-lecture','英语二','翻译词汇与作文核心词汇讲义',18,'*作文核心词汇讲义*.pdf','579cae851a05a30e68a93b982506a4429db756ca323e6ee4894ad4071c08e7cd'),
 ('english-selected','英语二','翻译与写作词汇 · 精选押题',8,'*词汇精选押题*.pdf','decf605371000724e2abc5732ab22d38b2c7d6cf9129efe03ede362d3dbff277')
]
native=root/'app/src/main/assets'
web=root/'web'
catalog=[]
for id,subject,title,pages,pattern,expected in books:
    originals=list(folder.glob(pattern)) if folder else [native/'materials'/f'{id}.pdf']
    if len(originals)!=1: raise ValueError(pattern)
    source=originals[0]
    digest=hashlib.sha256(source.read_bytes()).hexdigest()
    if expected and expected!=digest: raise ValueError('Unexpected PDF checksum '+source.name)
    relative=f'materials/{id}.pdf'
    (web/'materials').mkdir(exist_ok=True)
    shutil.copyfile(source,web/relative)
    if source.resolve()!=(native/relative).resolve(): shutil.copyfile(source,native/relative)
    names={'politics-sprint':'2027考研政治_肖四五科独立复习提纲_小研舟卡片版.pdf','english-lecture':'2027英语二_翻译词汇与作文核心词汇讲义_小研舟卡片版.pdf','english-selected':'2027英语二_词汇精选押题_小研舟卡片版.pdf'}
    (web/'pages'/id).mkdir(parents=True,exist_ok=True)
    with fitz.open(source) as doc:
        if len(doc)!=pages:raise ValueError('Unexpected physical page count')
        links=[]
        for p in doc:
            for link in p.get_links():
                if link['kind']!=fitz.LINK_GOTO or not 0<=link['page']<pages:continue
                x0,y0,x1,y1=link['from']
                links.append([p.number+1,link['page']+1,*(round(v/s,6) for v,s in [(x0,p.rect.width),(y0,p.rect.height),(x1,p.rect.width),(y1,p.rect.height)])])
            pix=p.get_pixmap(dpi=118,colorspace=fitz.csRGB,alpha=False)
            img=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
            jpg=io.BytesIO()
            for quality in (72,68,64,60,56,52,48,44,40,36):
                jpg.seek(0); jpg.truncate()
                img.save(jpg,'JPEG',quality=quality,subsampling=2,optimize=True)
                if jpg.tell()<=118*1024: break
            (web/'pages'/id/f'{p.number+1:03}.jpg').write_bytes(jpg.getvalue())
        sections=[[t.replace('肖四马原 · 四套八问','肖四第 34 题 · 马原四套八问'),p] for _,t,p in doc.get_toc()]
    catalog.append({'id':id,'source':names[id],'subject':subject,'title':title,'pages':pages,'sections':sections,'asset':relative,'sha256':digest,'links':links})
def js(data):return json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('</','<\\/')
(native/'catalog.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(web/'data/library.js').write_text('window.SPRINT_LIBRARY = '+js(catalog)+';\n',encoding='utf-8')
(web/'icons').mkdir(exist_ok=True)
for s in (180,192,512):
    img=Image.open(root/'app/src/main/res/drawable-nodpi/ic_launcher.png').convert('RGBA')
    img.thumbnail((int(s*.82),int(s*.82)),Image.Resampling.LANCZOS)
    canvas=Image.new('RGBA',(s,s),'#F5F1E8')
    canvas.alpha_composite(img,((s-img.width)//2,(s-img.height)//2))
    canvas.convert('RGB').save(web/'icons'/f'sprint-{s}.png',optimize=True)
print([(b['id'],b['pages'],b['sha256']) for b in catalog])

