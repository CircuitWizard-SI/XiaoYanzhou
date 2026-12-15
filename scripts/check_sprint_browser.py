"""Run HTML through Chromium headless at an iPad-sized viewport."""
import argparse,contextlib,functools,http.server,json,os,re,tempfile,threading
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
app=Path(__file__).resolve().parents[1]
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
  page=b.new_page()
  page.on('pageerror',lambda x:errors.append(str(x)))
  page.on('response',lambda r:failed.append(r.url) if r.status>=400 and r.url.startswith(url) else None)
  page.goto(url,wait_until='networkidle')
  click=lambda s:page.locator(s).first.click()
  expect(page.locator('#topbarTitle')).to_have_text('小研舟·临考版')
  expect(page.locator('#sprintCount')).to_contain_text('80 问')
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
  expect(page.locator('#sprintReaderTitle')).to_contain_text('肖四')
  click('#sprintReader button:has-text("下一页")')
  expect(page.locator('#sprintReaderStatus')).to_have_text('第 2 页 / 共 15 页')
  page.wait_for_function('document.querySelector("#sprintReader img")?.naturalWidth>0')
  page.locator('#sprintReader select[aria-label="跳转章节"]').select_option('11')
  expect(page.locator('#sprintReaderStatus')).to_have_text('第 11 页 / 共 15 页')
  click('#sprintReader button:has-text("返回")')
  click('#btnLibrary')
  expect(page.locator('#deckModalBody')).to_contain_text('续读 11 / 15 页')
  click('#btnCloseModal')
  click('#shanhePromoBanner')
  expect(page.locator('#conferenceTitle')).to_be_visible()
  click('[data-conference-reveal="year"]')
  expect(page.locator('body')).to_contain_text('1935')
  click('[data-mtab=timeline]')
  expect(page.locator('#mapPanelTimeline')).to_be_visible()
  click('[data-tab=home]')
  click('[data-subj=english]')
  expect(page.locator('#wordsHome')).to_contain_text('310 词')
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
  expect(page.locator('#sprintLibraryCoverage')).to_contain_text('3 份资料共 41 页')
  with page.expect_download() as download: click('#btnExportProgress')
  d=download.value
  state=json.loads(Path(d.path()).read_bytes())
  assert state['edition']=='xiaoyanzhou-sprint-v1' and len(state['status'])==1 and state['quizResults']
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
   assert page.evaluate('caches.open("'+keys[0]+'").then(c => c.keys()).then(a => a.length)')>100
   b.set_offline(True)
   page.reload(wait_until='networkidle')
   expect(page.locator('#topbarTitle')).to_have_text('小研舟·临考版')
   click('#btnLibrary')
   click('#deckModalBody button:has-text("精选押题")')
   expect(page.locator('#sprintReaderStatus')).to_have_text('第 1 页 / 共 8 页')
   page.wait_for_function('document.querySelector("#sprintReader img")?.naturalWidth>0')
   b.set_offline(False)
  assert not failed and not errors,(failed,errors)
  browser.close()
 print('Browser QA passed (HTML entry; touch-capable iPad viewport; local Chromium, not real Safari).')
 srv.shutdown()

