"""Build web page images and the native catalog for the canonical rated book."""
import argparse, hashlib, io, json, shutil
from pathlib import Path
import fitz
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
NATIVE=ROOT/'app/src/main/assets'
WEB=ROOT/'web'
DATA=ROOT/'data-build'
BOOK='sprint-rated'
LEGACY={'politics-sprint':15,'english-lecture':18,'english-selected':8}
TITLE='政治与英语二 · 分级冲刺合订'

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('pdf',type=Path,nargs='?',help='Canonical final PDF; omit to rebuild from the tracked native PDF.')
    ap.add_argument('--mapping',type=Path,default=DATA/'rated-map.json')
    args=ap.parse_args()
    m=json.loads(args.mapping.read_text(encoding='utf8'))
    source=args.pdf or NATIVE/'materials'/f'{BOOK}.pdf'
    content=source.read_bytes()
    digest=hashlib.sha256(content).hexdigest()
    if digest!=m.get('sha256'):raise ValueError('Canonical PDF does not match the validated mapping/hash')
    relative=f'materials/{BOOK}.pdf'
    for key in LEGACY:
        for parent in (NATIVE,WEB):(parent/'materials'/f'{key}.pdf').unlink(missing_ok=True)
        stale=WEB/'pages'/key
        if stale.is_dir():
            for page in stale.glob('*.jpg'):page.unlink()
            stale.rmdir()
    (NATIVE/relative).write_bytes(content)
    (WEB/'materials').mkdir(exist_ok=True)
    (WEB/relative).write_bytes(content)
    dest=WEB/'pages'/BOOK
    dest.mkdir(parents=True,exist_ok=True)
    for page in dest.glob('*.jpg'):page.unlink()
    with fitz.open(stream=content,filetype='pdf') as doc:
        pages=len(doc)
        assert pages==m['pages'],(pages,m['pages'])
        parse=lambda seq:[[str(title),int(page)] for title,page in seq]
        pdf_sections=parse([(t,p) for _,t,p in doc.get_toc() if 1 <= p <= pages])
        shortcuts=parse(m.get('shortcuts',[]))
        sections=parse(m.get('sections',[])) or pdf_sections or [['目录',1]]
        assert shortcuts and all(1<=p<=pages for t,p in shortcuts+sections)
        assert len({t for t,_ in shortcuts})==len(shortcuts)
        # Preserve the PDF's actual document order. Grade shortcuts get their own list in the app.
        sections=sorted(dict.fromkeys((t,p) for t,p in sections),key=lambda pair:pair[1])
        native_links=[]
        for p in doc:
            for link in p.get_links():
                if link['kind']!=fitz.LINK_GOTO or not 0<=link['page']<pages:continue
                x0,y0,x1,y1=link['from']
                native_links.append([p.number+1,link['page']+1,*(round(v/s,6) for v,s in [(x0,p.rect.width),(y0,p.rect.height),(x1,p.rect.width),(y1,p.rect.height)])])
            pix=p.get_pixmap(dpi=118,colorspace=fitz.csRGB,alpha=False)
            img=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
            jpg=io.BytesIO()
            for quality in (73,69,65,61,57,53,49,45,41,37):
                jpg.seek(0);jpg.truncate()
                img.save(jpg,'JPEG',quality=quality,subsampling=2,optimize=True)
                if jpg.tell()<=118*1024:break
            (dest/f'{p.number+1:03}.jpg').write_bytes(jpg.getvalue())
    book={'id':BOOK,'source':m.get('filename','2027政治与英语二分级冲刺合订.pdf'),
        'title':m.get('title',TITLE),'subject':'政治 · 英语二','pages':pages,'sections':sections,
        'shortcuts':shortcuts,'asset':relative,'sha256':digest,'links':native_links,
        'templatePage':int(m['templatePage']),
        'ratings':[{k:row[k] for k in ('title','grade','page')} for row in m['ratings']]}
    if "essayUpgradePage" in m:
        assert 1 <= m["essayUpgradePage"] <= pages
        book["essayUpgradePage"] = m["essayUpgradePage"]
    edition=[book]
    (NATIVE/'catalog.json').write_text(json.dumps(edition,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    (WEB/'data/library.js').write_text('window.SPRINT_LIBRARY = '+json.dumps(edition,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
    print(f'{BOOK}: {pages} pages, {digest}; {len(shortcuts)} shortcuts, {len(native_links)} PDF links')

if __name__=='__main__':main()

