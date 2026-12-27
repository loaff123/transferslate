"""Exercise only the staged build or its exact hosted counterpart."""
from contextlib import contextmanager
from functools import partial
from hashlib import sha256
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import shutil
import subprocess
import sys
import tempfile
import threading
import xml.etree.ElementTree as ET

from playwright.sync_api import sync_playwright, expect
from release import ROOT, WEB, get, stage

SLUG = "transferslate"


@contextmanager
def website(live):
    if live:
        yield f"https://loaff123.github.io/{SLUG}/"
        return
    with tempfile.TemporaryDirectory() as d:
        stage(Path(d)/SLUG)
        handler = partial(SimpleHTTPRequestHandler, directory=d)
        with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            t = threading.Thread(target=server.serve_forever, daemon=True)
            t.start()
            try:
                yield f"http://127.0.0.1:{server.server_port}/{SLUG}/"
            finally:
                server.shutdown()
                t.join()


def exercise(browser, url, dest, width, height):
    ctx = browser.new_context(viewport={"width": width, "height": height}, accept_downloads=True)
    page = ctx.new_page()
    page.set_default_timeout(6000)
    loc = page.locator
    errors, requests = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type in ('warning','error') else None)
    ctx.on('request', lambda r: requests.append((r.method,r.url)))
    ctx.on('requestfailed', lambda r: errors.append(r.url))
    page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)

    def size():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), width
        assert not page.evaluate("""()=>[...document.querySelectorAll('button,select,input,textarea')]
          .filter(e=>e.getClientRects().length && !(e.textContent.trim() || e.getAttribute('aria-label') || e.labels?.length))
          .map(e=>e.outerHTML)""")

    def shot(lang):
        size()
        page.mouse.move(1,1)
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=dest/f"{lang}-{width}.png",full_page=True)

    page.goto(url)
    expect(loc('#winners')).to_have_text('A · C · D')
    page.reload()
    expect(loc('#count')).to_have_text('5 / 120')
    expect(loc('#scenario')).to_contain_text('E → B → D → C → A')
    shot('en')
    loc('#lang').click()
    expect(loc('html')).to_have_attribute('lang','zh-Hans')
    expect(loc('#note')).to_contain_text('7')
    shot('zh')
    loc('#help').click()
    page.keyboard.press('Escape')
    expect(loc('#method')).to_be_hidden()
    loc('#lang').click()
    loc('#budget').fill('3')
    expect(loc('#winners')).to_have_text('C · D')
    expect(loc('#scenario')).to_contain_text('Outside budget')
    loc('#up').focus()
    page.keyboard.press('Space')
    expect(loc('#winners')).to_have_text('A · C · D')
    loc('#options button').nth(1).click()
    expect(loc('#scenario')).to_contain_text('57')
    loc('#options button').first.click()
    loc('#steps button').nth(1).click()
    loc('#choices button').first.focus()
    page.keyboard.press('Enter')
    expect(loc('#scenario')).to_contain_text('E → A → B')
    loc('#options button').first.click()
    loc('summary').first.click()
    expect(loc('#table')).to_contain_text('92')
    loc('summary').last.click()
    expect(loc('#ballots')).to_contain_text('BEACD')
    for btn in loc('#files button, #svg').all():
        with page.expect_download() as pending:
            btn.click()
        dl = pending.value
        name = dl.suggested_filename
        if name == 'rounds.svg':
            tree = ET.fromstring(dl.path().read_bytes())
            assert 'Winner A' in ''.join(tree.itertext())
        else:
            assert dl.path().read_bytes() == (dest/'cli'/name).read_bytes(),name
    assert loc('#files button').count() == 4
    for s in ['-1','1.2','10000001','100000000','']:
        loc('#budget').fill(s)
        expect(loc('#alert')).not_to_be_empty()
        expect(loc('#status')).to_be_empty()
        expect(loc('#results')).to_be_hidden()
        expect(loc('#up')).to_be_disabled()
    loc('#edit').click()
    loc('#apply').click()
    expect(loc('#budget')).to_have_value('')
    expect(loc('#results')).to_be_hidden()
    loc('#budget').fill('4')
    loc('#samples').select_option('classroom')
    expect(loc('#winners')).to_have_text('D')
    expect(loc('#table')).to_contain_text('31')
    loc('#samples').select_option('macnamara')
    expect(loc('#count')).to_have_text('36 / 40,320')
    expect(loc('#winners')).to_have_text('B · C · G')
    expect(loc('#credit')).to_be_visible()
    expect(loc('#scenario')).to_contain_text('C wins')
    loc('#edit').click()
    loc('#apply').click()
    expect(loc('#count')).to_have_text('36 / 40,320')
    expect(loc('#credit')).to_be_visible()
    with page.expect_download() as export:
        loc('#svg').click()
    raw=export.value.path().read_text()
    assert 'Hypothetical count' in raw and 'HouseDivisionPage' in raw
    size()
    loc('#samples').select_option('nine')
    expect(loc('#count')).to_contain_text('362,880')
    size()
    loc('#budget').fill('10000000')
    expect(loc('#up')).to_be_disabled()
    loc('#samples').select_option('tie')
    expect(loc('#winners')).to_have_text('A')
    count = len(requests)
    ctx.set_offline(True)
    loc('#edit').click()
    size()
    loc('#raw').fill('ABC\n6 AB?\n2 CC')
    loc('#apply').click()
    expect(loc('#error')).to_contain_text('Line 3')
    loc('#file').set_input_files(dict(name='too-large.txt',mimeType='text/plain',buffer=b'A'*16385))
    expect(loc('#error')).to_contain_text('16 KiB')
    loc('#file').set_input_files(ROOT/'examples'/'club.txt')
    expect(loc('#raw')).to_have_value(get('examples/club.txt').decode())
    loc('#apply').click()
    expect(loc('#winners')).to_have_text('C · D')
    loc('#budget').fill('4')
    expect(loc('#winners')).to_have_text('A · C · D')
    assert len(requests)==count
    ctx.set_offline(False)
    assert all(m=='GET' and u.startswith(url) and u[len(url):] in WEB+[''] for m,u in requests),requests
    assert not errors,errors
    if width==1366:
        # Use the same browser network stack for verification. A separate
        # APIRequestContext can have different DNS and proxy routing.
        assets=ctx.new_page()
        for name in WEB:
            if name=='.nojekyll':
                continue
            resp=assets.goto(url+('' if name=='index.html' else name),wait_until='load')
            assert resp.ok and sha256(resp.body()).digest()==sha256(get(name)).digest(),name
        assets.close()
        assert not errors,errors
    ctx.close()
    print('PASS',width,height,'assets, layout, keyboard, both languages, count, branches, local import, downloads',flush=True)


if __name__=='__main__':
    if not __debug__:
        sys.exit('Assertions required')
    dest=Path(sys.argv[1]).resolve()
    dest.mkdir()
    subprocess.run(['node','cli.mjs','export','examples/club.txt','4','EBDCA',dest/'cli'],
                   cwd=ROOT,check=True,stdout=subprocess.DEVNULL)
    with website('--live' in sys.argv) as url, sync_playwright() as p:
        browser=p.chromium.launch(executable_path=shutil.which('chromium'))
        print(url,browser.version,flush=True)
        for dims in [(1366,900),(390,844),(320,720),(768,1024)]:
            exercise(browser,url,dest,*dims)
        browser.close()
