"""Add the new template and retarget the 1.0.0 data without disturbing any study ID."""
import argparse, json, re
from pathlib import Path

BASE=Path(__file__).resolve().parents[1]
BOOK='sprint-rated'
OLD={'politics-sprint':15,'english-lecture':18,'english-selected':8}
TEMPLATE_MODULE='eng27_advanced'
TEMPLATE_CARD='xy-english-27-advanced-chart'
TIERS=['夯','顶级','人上人','NPC','拉完了']
def parse(p):
    src=p.read_text(encoding='utf-8')
    name,body=src.split(' = ',1)
    return name,json.loads(body.strip().removesuffix(';'))
def write(p,name,data):
    p.write_text(name+' = '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf-8')
def main():
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('--mapping',type=Path,default=BASE/'data-build'/'rated-map.json')
    a.add_argument('--template',type=Path,default=BASE/'data-build'/'chart-template.json')
    a.add_argument('--baseline',type=Path,default=BASE/'web/data',help='Legacy 1.0.0 data directory on first migration')
    n=a.parse_args()
    mapping=json.loads(n.mapping.read_text(encoding='utf-8'))
    src=mapping.get('pageMap',{})
    offsets=mapping.get('sourceOffsets',{})
    fallbacks=mapping.get('fallbackPages',{})
    total=int(mapping['pages'])
    counts={'explicit':0,'offset':0,'byTopic':0}
    def dest(id,p):
        if id==BOOK:
            if not 1<=int(p)<=total:raise ValueError((id,p,'out of rated PDF'))
            return int(p)
        if not 1<=int(p)<=OLD[id]:raise ValueError((id,p,'out of legacy PDF'))
        table=src.get(id)
        specified=(table[p-1] if isinstance(table,list) and 0<p<=len(table) else table.get(str(p)) if isinstance(table,dict) else None)
        if specified:
            value=specified; counts['explicit']+=1
        elif id in offsets:
            value=int(p)+int(offsets[id]);counts['offset']+=1
        elif id in fallbacks:
            value=fallbacks[id];counts['byTopic']+=1
        else:raise ValueError('No truthful page or section for '+str((id,p)))
        if not isinstance(value,int) or not 1<=value<=total:raise ValueError((id,p,value,total))
        return value
    exact=mapping.get('cardOverrides',{})
    tpl=json.loads(n.template.read_text(encoding='utf-8'))
    template_page=int(tpl['page'])
    assert 1<=template_page<=total
    items=[]
    for row in tpl['items']:
        assert row['q'] and re.search(r'\{\{.+?\|[^{}\n]+\}\}',row['a'],re.S),row['q']
        items.append({k:v for k,v in row.items() if k in ('q','a','explanation','context','topic','assessment')})
        items[-1]['sourcePage']=template_page
    for file in ('politics.js','english.js','shanhe_conferences.js','wordbook.js'):
        name,data=parse(n.baseline/file)
        if file=='wordbook.js':
            # Source strings in v1.0.0 were internal; replace their page numbers rather than carrying stale ones.
            for w,refs in data.get('sources',{}).items():
                updated=[]
                for ref in refs:
                    mm=re.search(r'(讲义|精选).*?(\d+)',ref)
                    if mm:
                        k='english-lecture' if mm[1]=='讲义' else 'english-selected'
                        updated.append(f'本册第 {dest(k,int(mm[2]))} 页')
                    elif ref.startswith('本册第'):updated.append(ref)
                data['sources'][w]=list(dict.fromkeys(updated))
        if file=='shanhe_conferences.js':
            for station in data['stations']:
                old=station.get('sourcePdf')
                p=dest(old['id'] if old else 'politics-sprint',station['sourcePage'])
                station['sourcePdf']={'id':BOOK,'page':p}
                station['sourcePage']=p
        for card in data.get('cards',[]):
            old=card['sourcePdf']['id']
            if card['id']==TEMPLATE_CARD:continue
            specific=exact.get(card['id'],{})
            page=specific.get('page') or dest(old, card['sourcePdf']['page'])
            if specific.get('grade') in TIERS:card['assessment']=specific['grade']
            card['sourcePdf']={'id':BOOK,'page':page}
            card['sourcePage']=page
            for block in card['blocks']:
                if block.get('sourcePage'):block['sourcePage']=specific.get('page') or dest(old,block['sourcePage'])
                for item in block.get('items',[]):
                    if item.get('sourcePage'):item['sourcePage']=specific.get('page') or dest(old,item['sourcePage'])
        if file=='english.js':
            data['modules']=[m for m in data['modules'] if m['id']!=TEMPLATE_MODULE]+[
              {'id':TEMPLATE_MODULE,'subject':'english','name':'大作文 · 图表进阶模板','short':'进阶模板',
               'desc':'图表概括、数据对照、两条解释与有分寸的结语。','book':'eng_sent','color':'#2150A0'}]
            data['cards']=[c for c in data['cards'] if c['id']!=TEMPLATE_CARD]+[
              {'id':TEMPLATE_CARD,'subject':'english','module':TEMPLATE_MODULE,'book':'eng_sent',
               'sub':'图表大作文','title':tpl.get('title','图表大作文 · 进阶模板'),
               'badge':'模板专项','assessment':'夯','sourcePage':template_page,'sourcePdf':{'id':BOOK,'page':template_page},
               'tags':['英语二','大作文','数据图表','高阶模板'],'blocks':[{'type':'point','stage':'recall','label':'按段回忆','hideAll':True,'items':items}]}]
        write(BASE/'web/data'/file,name,data)
    print(json.dumps(counts,ensure_ascii=False,indent=2))

if __name__=='__main__':main()

