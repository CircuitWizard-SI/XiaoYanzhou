"""Run HTML through Chromium headless at an iPad-sized viewport."""
import argparse,contextlib,functools,http.server,json,os,re,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
app=Path(__file__).resolve().parents[1]
mapping=json.loads((app/'data-build/rated-map.json').read_text(encoding='utf-8'))
page_count=mapping['pages']
essay_page=mapping['templatePage']
upgrade_page=mapping.get('essayUpgradePage')
upgrade_count=mapping.get('essayUpgradeCount',0)
parser=argparse.ArgumentParser()
parser.add_argument('--smoke-input',action='store_true')
options=parser.parse_args()
errors=[]; failed=[]
class Serve(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*_):pass
with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Serve,directory=str(app/'web'))) as srv:
 t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
 url='http://127.0.0.1:'+str(srv.server_address[1])+'/'
 with sync_playwright() as p:
  browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage','--ignore-certificate-errors'])
  b=browser.new_context(viewport={'width':820,'height':1180},is_mobile=True,has_touch=True,accept_downloads=True)
  # Undoing the edition's version bump must not silently reset the earlier day's study progress.
  b.add_init_script("""if (!localStorage.getItem('xiaoyanzhou_sprint_state_v1')) {
    localStorage.setItem('xiaoyanzhou_sprint_state_v1',JSON.stringify({
      edition:'xiaoyanzhou-sprint-v1',
      status:{'sprint-pol-x4-38-4':'fuzzy'},
      wordStars:{observation:true},
      prefs:{theme:'sage'}
    }));
  }""")
  page=b.new_page()
  page.on('pageerror',lambda x:errors.append(str(x)))
  page.on('response',lambda r:failed.append(r.url) if r.status>=400 and r.url.startswith(url) else None)
  page.goto(url,wait_until='networkidle')
  click=lambda s:page.locator(s).first.click()
  expect(page.locator('#topbarTitle')).to_have_text('小研舟·临考版')
  expect(page.locator('#sprintCount')).to_contain_text('80 问')
  expect(page.locator('#btnEssayUpgrade')).not_to_be_visible()
  assert page.locator('#subjectSwitcher button').count()==2
  click('[data-sprint=cases]')
  expect(page.locator('#cardTitle')).to_be_visible()
  expect(page.locator('#cardSourcePdf')).not_to_be_visible()
  title=page.locator('#cardTitle').inner_text()
  if page.locator('.cloze').count():click('.cloze')
  click('#btnMarkMastered')
  page.wait_for_timeout(210)
  page.evaluate('window.handleAndroidBack()')
  click('[data-tab=home]')
  click('#btnQuiz')
  click('[data-action=quick]')
  expect(page.locator('.choice')).to_have_count(4)
  click('[data-choice="0"]')
  expect(page.locator('.analysis')).to_contain_text('回答正确')
  expect(page.locator('button[data-action="source"]')).to_have_count(0)
  click('[data-tab=home]')
  click('#btnLibrary')
  click('[data-grouped-pick="0"]')
  expect(page.locator('#sprintReader')).to_be_visible()
  expect(page.locator('#sprintReaderTitle')).to_contain_text('五档评级')
  click('#sprintReader button:has-text("下一页")')
  expect(page.locator('#sprintReaderStatus')).to_have_text(f'第 2 页 / 共 {page_count} 页')
  page.wait_for_function('document.querySelector("#sprintReader img")?.naturalWidth>0')
  page.locator('#sprintReader select[aria-label="跳转章节"]').select_option(str(essay_page))
  expect(page.locator('#sprintReaderStatus')).to_have_text(f'第 {essay_page} 页 / 共 {page_count} 页')
  click('#sprintReader button:has-text("返回")')
  click('#btnLibrary')
  expect(page.locator('#deckModalBody')).to_contain_text(f'续读 {essay_page} / {page_count} 页')
  click('#deckModalBody button:has-text("五档评级目录")')
  expect(page.locator('#deckModalBody .deck-option')).to_have_count(5)
  click('#deckModalBody button:has-text("拉完了")')
  expect(page.locator('#deckModalBody .deck-option').first).to_be_visible()
  click('#deckModalBody .deck-option')
  assert 'pages/sprint-rated/' in (page.locator('#sprintReader img').get_attribute('src') or '')
  click('#sprintReader button:has-text("返回")')
  click('#shanhePromoBanner')
  expect(page.locator('#conferenceTitle')).to_be_visible()
  click('[data-conference-reveal="year"]')
  expect(page.locator('body')).to_contain_text('1935')
  click('[data-mtab=timeline]')
  expect(page.locator('#mapPanelTimeline')).to_be_visible()
  click('[data-tab=home]')
  click('[data-subj=english]')
  expect(page.locator('#wordsHome')).to_contain_text('310 词')
  click('#btnAdvancedWriting')
  expect(page.locator('#cardTitle')).to_contain_text('高级三段式')
  expect(page.locator('body')).to_contain_text('静态图')
  click('[data-tab=home]')
  if upgrade_page:
   click('#btnEssayUpgrade')
   expect(page.locator('#deckModalTitle')).to_have_text('大作文升级句')
   expect(page.locator('#deckModalBody .assessment-tag')).to_have_count(2)
   click('#deckModalBody button:has-text("优先背")')
   expect(page.locator('#cardAssessment')).to_have_attribute('data-assessment','夯')
   expect(page.locator('#cardBlocks')).to_contain_text('示例句回背')
   click('#cardBlocks .cloze')
   expect(page.locator('#cardBlocks .recall-source').filter(has_text='换题用')).to_be_visible()
   click('[data-tab=home]')
   click('#btnEssayUpgrade')
   click('#deckModalBody button:has-text("小作文")')
   expect(page.locator('#studyCounter')).to_have_text('1 / 4')
   click('[data-tab=home]')
   click('#btnEssayUpgrade')
   click('#deckModalBody button:has-text("阅读讲义")')
   expect(page.locator('#sprintReaderStatus')).to_have_text(f'第 {upgrade_page} 页 / 共 {page_count} 页')
   page.wait_for_function('document.querySelector("#sprintReader img")?.naturalWidth>0')
   click('#sprintReader button:has-text("返回")')
  click('#wordsHome')
  expect(page.locator('#wordQuery')).to_be_visible()
  page.locator('#wordQuery').fill('observation')
  expect(page.locator('#wordResults')).to_contain_text('observation')
  click('[data-id="observation"]')
  expect(page.locator('.wb-en')).to_be_visible()
  click('#btnCloseModal')
  if not options.smoke_input:
   click('#btnQuiz')
   click('[data-action=quick]')
   expect(page.locator('.choice')).to_have_count(4)
   click('[data-choice="0"]')
   expect(page.locator('.analysis')).to_contain_text('回答正确')
  click('[data-tab=search]')
  page.locator('#searchInput').fill('数学二')
  expect(page.locator('#viewSearch')).to_contain_text('未找到匹配内容')
  click('[data-tab=stats]')
  expect(page.locator('#sprintLibraryCoverage')).to_contain_text(f'1 份资料共 {page_count} 页')
  with page.expect_download() as download: click('#btnExportProgress')
  d=download.value
  state=json.loads(Path(d.path()).read_bytes())
  assert state['edition']=='xiaoyanzhou-sprint-v1' and state['status']['sprint-pol-x4-38-4']=='fuzzy' and len(state['status'])==2 and state['wordStars']['observation'] and state['quizResults']
  click('#btnImportProgress')
  page.locator('#progressImportText').fill('{"status":{"old-card":"mastered"}}')
  click('#btnPreviewImport')
  expect(page.locator('#progressImportStatus')).to_contain_text('只可导入')
  # Valid same-edition import, using the OS file input path as on iPad.
  state['dailyLog']={'2026-12-12':35}
  page.locator('#sprintImportFile').set_input_files({'name':'backup.json','mimeType':'application/json','buffer':json.dumps(state).encode()})
  expect(page.locator('#progressImportStatus')).to_contain_text('将合并')
  click('#btnApplyImport')
  assert page.evaluate('JSON.parse(localStorage.getItem("xiaoyanzhou_sprint_state_v1")).dailyLog["2026-12-12"]')==35
  if not options.smoke_input:
   page.evaluate('navigator.serviceWorker.ready')
   page.wait_for_function('navigator.serviceWorker.controller !== null')
   keys=page.evaluate('caches.keys()')
   assert len(keys)==1 and keys[0].startswith('xiaoyanzhou-sprint-v1-'),keys
   assert page.evaluate('caches.open("'+keys[0]+'").then(c => c.keys()).then(a => a.length)')>90
   b.set_offline(True)
   page.reload(wait_until='networkidle')
   expect(page.locator('#topbarTitle')).to_have_text('小研舟·临考版')
   click('#btnLibrary')
   click('#deckModalBody button:has-text("大作文三段式")')
   expect(page.locator('#sprintReaderStatus')).to_have_text(f'第 {essay_page} 页 / 共 {page_count} 页')
   page.wait_for_function('document.querySelector("#sprintReader img")?.naturalWidth>0')
   if upgrade_page:
    page.locator('#sprintReader select[aria-label="跳转章节"]').select_option(str(upgrade_page))
    expect(page.locator('#sprintReaderStatus')).to_have_text(f'第 {upgrade_page} 页 / 共 {page_count} 页')
    page.wait_for_function(f'document.querySelector("#sprintReader img")?.src.endsWith("/{upgrade_page:03}.jpg") && document.querySelector("#sprintReader img")?.naturalWidth>0')
   b.set_offline(False)
   click('#sprintReader button:has-text("返回")')
  if not options.smoke_input:
   # Every visible card row, not just the underlying JSON, must have its
   # own label. Exercise all real module routes through the home screen.
   seen=set()
   expected=page.evaluate('''() => Object.fromEntries(
     [POLITICS_DATA, ENGLISH_DATA].flatMap(d => d.modules.map(m =>
       [m.id, Object.fromEntries(d.cards.filter(c => c.module === m.id).map(c => [c.id,c.assessment]))]))
   )''')
   for subject in ('politics', 'english'):
    click('[data-tab=home]')
    click(f'[data-subj={subject}]')
    modules=page.locator('#moduleList [data-mid]').evaluate_all('(els) => els.map(e=>e.dataset.mid)')
    assert len(modules)==(4 if subject=='politics' else 7+bool(upgrade_count)), modules
    for module in modules:
     click(f'#moduleList [data-mid="{module}"]')
     expect(page.locator('#cardIndexList')).to_be_visible()
     actual=page.locator('#cardIndexList .index-item').evaluate_all('''els => Object.fromEntries(els.map(e => [
       e.dataset.cid, e.querySelector('.index-item-title .assessment-tag')?.dataset.assessment || null
     ]))''')
     assert actual==expected[module], (module, set(actual.items()) ^ set(expected[module].items()))
     assert not seen.intersection(actual), module
     seen.update(actual)
     click('#btnBack')
   assert len(seen)==451+upgrade_count
   click('[data-tab=search]')
   page.locator('#searchInput').fill('相关与因果')
   click('[data-search-cid="xy-english-27-s02-23"]')
   expect(page.locator('#cardAssessment')).to_be_visible()
   expect(page.locator('#cardAssessment')).to_have_attribute('data-assessment','夯')
   click('#btnDeckOutline')
   expect(page.locator('#deckModalBody .outline-title .assessment-tag').first).to_be_visible()
   click('#btnCloseModal')
   click('[data-tab=home]')
   click('[data-subj=politics]')
   click('#btnQuickWeak')
   expect(page.locator('#cardTitle')).to_contain_text('AI 开源赋能与文明对话')
   expect(page.locator('#cardAssessment')).to_be_visible()
   click('[data-tab=home]')
   click('[data-mid=pol_xiao4_cases]')
   click('#btnStartModuleShuffle')
   expect(page.locator('#cardAssessment')).to_be_visible()
  assert not failed and not errors,(failed,errors)
  browser.close()
 print('Browser QA passed (HTML entry; touch-capable iPad viewport; local Chromium, not real Safari).')
 srv.shutdown()

