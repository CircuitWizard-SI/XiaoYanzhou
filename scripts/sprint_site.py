"""Validate, combine, and fingerprint the sprint website content after a corpus refresh."""
from pathlib import Path
import hashlib, json, re, sys
from html.parser import HTMLParser
from urllib.parse import urlparse
ROOT=Path(__file__).resolve().parents[1]
WEB=ROOT/'web'
DATA=WEB/'data'
ASSETS=ROOT/'app/src/main/assets'
MAPPING=json.loads((ROOT/'data-build/rated-map.json').read_text(encoding='utf-8'))
DOCS={'sprint-rated':MAPPING['pages']}
def parse(source):
  return json.loads(source.read_text(encoding='utf8').split(' = ',1)[1].strip().removesuffix(';'))
def assign(file,identifier,value):
  file.write_text('window.'+identifier+' = '+json.dumps(value,ensure_ascii=False,separators=(',',':'))+';\n',encoding='utf8')
def digest(data):return hashlib.sha256(data).hexdigest()
if len(sys.argv)>1:
  quiz=sum([json.loads(Path(p).read_text(encoding='utf8')) for p in sys.argv[1:]],[])
  assign(DATA/'quiz.js','QUICK_QUIZ',quiz)
else:quiz=parse(DATA/'quiz.js')
a=parse(DATA/'politics.js');b=parse(DATA/'english.js')
assert len(a['cards']) == 47
upgrade = [card for card in b['cards'] if card['module'] == 'eng27_upgrade']
assert len(upgrade) == MAPPING.get('essayUpgradeCount', 0)
assert len(b['cards']) == 404 + len(upgrade)
if upgrade:
  assert {card['assessment'] for card in upgrade} == {'夯', '顶级'}
  assert {card['sourcePage'] for card in upgrade} == set(range(MAPPING['essayUpgradePage'], MAPPING['pages']+1))
assert any(c['id']=='xy-english-27-advanced-chart' and c['sourcePdf']['page']==MAPPING['templatePage'] for c in b['cards'])
assert sum(c['module']=='pol_xiao4_cases' for c in a['cards'])==20
assert sum(len(block['items']) for c in a['cards'] if c['module']=='pol_xiao4_topics' for block in c['blocks'])==40
assert sum(c['module']=='pol_sprint_essays' for c in a['cards'])==10
learned={};all_modules={}
for subject,d in [('politics',a),('english',b)]:
  ids={m['id'] for m in d['modules']}
  assert len(ids)==len(d['modules'])
  all_modules[subject]=ids
  touched=set()
  for c in d['cards']:
    assert c['id'] not in learned and c['subject']==subject and c['module'] in ids, c['id']
    assert c['book'] in {m['book'] for m in d['modules'] if m['id']==c['module']}, c['id']
    assert 1<=c['sourcePdf']['page']<=DOCS[c['sourcePdf']['id']], c['id']
    assert c.get('sourcePage',c['sourcePdf']['page'])==c['sourcePdf']['page'],c['id']
    assert not re.search(r'原件|第\s*\d+\s*页|回查',c.get('badge','')),c['id']
    for block in c['blocks']:
      for item in block.get('items',[]):
        assert 1<=item.get('sourcePage',c['sourcePdf']['page'])<=DOCS[c['sourcePdf']['id']],c['id']
        assert item.get('q') and re.search(r'\{\{.+?\|[^{}\n]+\}\}',item.get('a',''),re.S),(c['id'],item)
        assert not item.get('reference'),c['id']
    learned[c['id']]=subject
    touched.add(c['module'])
  assert ids==touched,(subject,ids,touched)
assert quiz
assert len(quiz)==len({r[0] for r in quiz})
for id,q,choices,explain in quiz:
   assert id in learned and q and explain and len(choices)==len(set(choices))==4,(id,choices)
wordbook=parse(DATA/'wordbook.js')
assert len(wordbook['core'])==len(set(wordbook['core']))
assert set(wordbook['entries'])==set(wordbook['core']) and len(wordbook['core'])>200
assert set(y for w in wordbook['core'] for y in wordbook['entries'][w][1]) <= {str(x) for x in range(2017,2027)}
meetings=parse(DATA/'shanhe_conferences.js')['stations']
atlas=parse(DATA/'conference_atlas.js')
atlas['locations']={s['event']:atlas['locations'].get(s['event'],{}) for s in meetings}
assign(DATA/'conference_atlas.js','CONFERENCE_ATLAS',atlas)
catalog=json.loads((ASSETS/'catalog.json').read_bytes())
assert catalog==parse(DATA/'library.js') and catalog[0]['sha256']==MAPPING['sha256']
assert {b['id']:b['pages'] for b in catalog}==DOCS
assert set(p.stem for p in (ASSETS/'materials').glob('*.pdf'))==DOCS.keys()
assert set(p.stem for p in (WEB/'materials').glob('*.pdf'))==DOCS.keys()
assert {p.name for p in DATA.glob('*.js')}=={'politics.js','english.js','quiz.js','wordbook.js','library.js','shanhe_conferences.js','conference_atlas.js'}
for d in catalog:
  asset=d['asset']
  assert d['sha256']==digest((WEB/asset).read_bytes())==digest((ASSETS/asset).read_bytes()),d['id']
  actual={p.name for p in (WEB/'pages'/d['id']).glob('*.jpg')}
  assert actual=={f'{n:03}.jpg' for n in range(1,1+d['pages'])},d['id']
  assert all(1<=p<=d['pages'] for _,p in d['sections']+d['shortcuts'])
  assert {r['grade'] for r in d['ratings']}=={'夯','顶级','人上人','NPC','拉完了'}
  assert all(1<=r['page']<=d['pages'] and r['title'] for r in d['ratings'])
  assert d['templatePage']==MAPPING['templatePage'] and d.get('essayUpgradePage')==MAPPING.get('essayUpgradePage')
class Resources(HTMLParser):
 def handle_starttag(self,tag,attrs):
   for k,v in attrs:
      if k in ('href','src') and v and not v.startswith(('#','data:','blob:')):
         assert not urlparse(v).netloc and (WEB/v).is_file(),(tag,k,v)
Resources().feed((WEB/'index.html').read_text(encoding='utf8'))
for station in meetings:assert station['sourcePdf']['id']=='sprint-rated' and 1<=station['sourcePage']<=MAPPING['pages']
assert set(p.name for p in (WEB/'pages').iterdir() if p.is_dir())==DOCS.keys()
off={}
for path in sorted(WEB.rglob('*')):
  if not path.is_file() or path.name in ('sw.js','offline-assets.js'):continue
  off[path.relative_to(WEB).as_posix()]=digest(path.read_bytes())
assign(WEB/'offline-assets.js','SPRINT_OFFLINE',{'hash':digest(json.dumps(off,sort_keys=True).encode())[:16],'files':list(off)})
p=WEB/'offline-assets.js'
p.write_text(p.read_text(encoding='utf8').replace('window.SPRINT_OFFLINE','self.SPRINT_OFFLINE'),encoding='utf8')
r={s:{'modules':len(d['modules']),'cards':len(d['cards']),'questions':sum(len(b.get('items',[])) for c in d['cards'] for b in c['blocks']),'quickQuiz':sum(learned[x[0]]==s for x in quiz)} for s,d in [('politics',a),('english',b)]}
print(json.dumps({'subjects':r,'wordbook':len(wordbook['core']),'meetings':len(meetings),'webFiles':len(off)+2,'webBytes':sum(p.stat().st_size for p in WEB.rglob('*') if p.is_file()),'pdf':{b['id']:b['sha256'] for b in catalog}},ensure_ascii=False,indent=2))

