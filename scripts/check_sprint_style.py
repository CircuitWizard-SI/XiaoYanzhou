"""Verify art placement and five-tier chip styles on touch viewport, dark mode, and forced colors."""
import argparse, functools, http.server, json, os, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
P=argparse.ArgumentParser(description=__doc__)
P.add_argument('--screens',type=Path)
args=P.parse_args()
if args.screens:args.screens.mkdir(parents=True,exist_ok=True)
class Static(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

PALETTE=['rgb(122, 49, 44)','rgb(180, 122, 42)','rgb(43, 76, 126)','rgb(109, 101, 95)','rgb(222, 216, 208)']
with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Static,directory=str(ROOT/'web'))) as srv:
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    url=f'http://127.0.0.1:{srv.server_port}/'
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
        for width,height,theme,forced in [(820,1180,'paper',False),(390,844,'dark',False),(360,800,'paper',False),(360,800,'paper',True),(820,1180,'sage',False)]:
            case=f'{width}-{theme}'+('-forced' if forced else '')
            context=browser.new_context(viewport={'width':width,'height':height},is_mobile=True,has_touch=True,reduced_motion='reduce',forced_colors='active' if forced else 'none')
            context.add_init_script('localStorage.setItem("xiaoyanzhou_sprint_state_v1", JSON.stringify({prefs:{theme:'+json.dumps(theme)+',motion:false},edition:"xiaoyanzhou-sprint-v1"}))')
            page=context.new_page()
            errors=[]; missing=[]
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('response',lambda r:missing.append((r.status,r.url)) if r.status>=400 and r.url.startswith(url) else None)
            page.goto(url,wait_until='networkidle')
            click=lambda selector:page.locator(selector).first.click()
            snap=lambda name:page.screenshot(path=str(args.screens/f'{case}-{name}.png'),animations='disabled') if args.screens else None
            expect(page.locator('#topbarTitle')).to_have_text('小研舟·临考版')
            style=page.evaluate('''() => {
              const frame = document.querySelector('#subjectSwitcher');
              const art = getComputedStyle(frame,'::before');
              const rect = frame.getBoundingClientRect();
              const width = parseFloat(art.width);
              return {
                shown:art.display!=='none', image:art.backgroundImage, opacity:Number(art.opacity),
                clear:[...frame.querySelectorAll('button')].every(n=>{
                  const r=document.createRange(); r.selectNodeContents(n);
                  const t=r.getBoundingClientRect();
                  return t.right <= rect.left+rect.width/2-width/2 || t.left >= rect.left+rect.width/2+width/2;
                }),
                horizontalOverflow:document.documentElement.scrollWidth > window.innerWidth
              };
            }''')
            assert style['shown'] != forced and not style['horizontalOverflow'],(case,style)
            assert forced or (style['clear'] and 'sprint-paper-art.svg' in style['image'] and 0<style['opacity']<.5),(case,style)
            snap('home')
            click('#btnLibrary')
            click('#deckModalBody button:has-text("五档评级目录")')
            expect(page.locator('#deckModalBody .assessment-tag')).to_have_count(5)
            actual=page.locator('#deckModalBody .assessment-tag').evaluate_all('''nodes=>nodes.map(n=>{
                const s=getComputedStyle(n);
                return [s.backgroundColor,s.boxShadow,s.outlineStyle,s.animationName,s.transitionDuration];
            })''')
            if not forced:
                assert [a[0] for a in actual]==PALETTE,(case,actual)
                assert all('inset' in style[1] and style[3]=='none' and style[4]=='0s' for style in actual),(case,actual)
            else:
                assert all(style[1]=='none' and style[2]=='solid' for style in actual),(case,actual)
            snap('tiers')
            click('#btnCloseModal')
            click('[data-subj="english"]')
            expect(page.locator('#btnEssayUpgrade .assessment-tag')).to_have_attribute('data-assessment','夯')
            click('#btnEssayUpgrade')
            expect(page.locator('#deckModalTitle')).to_have_text('大作文升级句')
            assert all(page.locator('#deckModalBody button[data-grouped-pick]').evaluate_all(
                'els => els.map(el => el.scrollWidth <= el.clientWidth+2)')), case
            snap('essay-upgrade')
            click('#btnCloseModal')
            expect(page.locator('#btnAdvancedWriting .assessment-tag')).to_have_attribute('data-assessment','夯')
            click('#btnAdvancedWriting')
            expect(page.locator('#cardTitle')).to_contain_text('高级三段式')
            expect(page.locator('#cardAssessment')).to_be_visible()
            assert page.locator('#mainView').evaluate('n=>getComputedStyle(n).backgroundImage')=='none'
            snap('study')
            click('[data-tab="home"]')
            click('#wordsHome')
            expect(page.locator('.wb-chips button .assessment-tag')).to_have_count(6)
            click('.wb-chips button[data-i="1"]')
            expect(page.locator('.wb-chips button[data-i="1"]')).to_have_attribute('aria-pressed','true')
            click('#btnCloseModal')
            click('[data-tab="search"]')
            expect(page.locator('#searchDiscover')).to_be_visible()
            assert page.locator('#searchDiscover').evaluate('n=>getComputedStyle(n,"::after").display!=="none"') != forced
            page.locator('#searchInput').fill('观察')
            expect(page.locator('#searchDiscover')).not_to_be_visible()
            click('[data-tab="stats"]')
            expect(page.locator('.app-about')).to_contain_text('1.0.4')
            assert not errors and not missing,(case,errors,missing)
            print(case,'art, palette, contrast mode and study layout passed',flush=True)
            context.close()
        browser.close()
    srv.shutdown()

