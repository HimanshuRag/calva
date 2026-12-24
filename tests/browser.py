"""Run after npm run build with Playwright and Chromium installed."""
import os, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright

origin = "http://127.0.0.1:18088"
server = subprocess.Popen(["node", "server/index.js"], env={**os.environ,"PORT":"18088","HOST":"127.0.0.1"})
try:
    for attempt in range(50):
        if server.poll() is not None:
            raise RuntimeError("Test server stopped")
        try:
            urllib.request.urlopen(origin+"/api/health", timeout=1).close()
            break
        except OSError:
            time.sleep(.1)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("BROWSER_EXE"))
        for width,height in [(1440,900),(390,844),(360,800)]:
            page = browser.new_page(viewport=dict(width=width,height=height),has_touch=width<600,is_mobile=width<600)
            page.set_default_timeout(5000)
            errors=[]
            page.on("pageerror",lambda err:errors.append(str(err)))
            page.goto(origin)
            page.get_by_title("Settings & Sync").wait_for()
            assert page.evaluate("innerWidth")==width
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            if width<600:
                page.get_by_role('button',name='New',exact=True).tap()
            else:
                page.keyboard.press('c')
            page.get_by_placeholder("Event title").fill("Browser test")
            page.locator('form button[type=submit]').last.click()
            page.get_by_placeholder("Event title").wait_for(state="hidden")
            page.reload()
            page.get_by_text("Browser test",exact=True).first.wait_for()
            page.get_by_role("button",name="Contacts",exact=True).click()
            page.get_by_placeholder("Search name",exact=False).fill("Marcus")
            page.get_by_text("Marcus Vance",exact=True).first.wait_for()
            page.get_by_title("Settings & Sync").click()
            page.get_by_text("CalDAV / CardDAV",exact=True).wait_for()
            assert not errors,errors
            print("PASS",width,flush=True)
            page.close()
        # A cached DAV profile can stage edits even after the password is gone.
        page=browser.new_page()
        page.set_default_timeout(6000)
        page.goto(origin)
        page.get_by_title('Settings & Sync').wait_for()
        page.evaluate('''() => {
          localStorage.calva_dav_config_v1=JSON.stringify({mode:'dav',username:'fixture',serverUrl:'https://example.org/'});
          localStorage.calva_calendars_v1=JSON.stringify([{id:'work',url:'https://example.org/work/',name:'Work',visible:true,color:'#000'}]);
          localStorage.calva_events_v1='[]';
        }''')
        page.reload()
        page.get_by_text('Reconnect to sync',exact=False).wait_for()
        page.context.set_offline(True)
        page.keyboard.press('c')
        page.get_by_placeholder('Event title').fill('Offline appointment')
        page.locator('form button[type=submit]').last.click()
        page.get_by_text('1 pending change',exact=False).wait_for()
        page.context.set_offline(False)
        page.reload()
        page.get_by_text('1 pending change',exact=False).wait_for()
        page.get_by_text('Offline appointment',exact=True).first.wait_for()
        print('PASS queued edit across reload')
        browser.close()
finally:
    server.terminate()
    server.wait()
