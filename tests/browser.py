"""Offline dashboard checks against synthetic data. Use a fresh disposable profile."""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'https://10.0.0.1'
BASE = 'https://dashboard.invalid'
MOCK = r"""
const nativeFetch = window.fetch.bind(window);
window.events = [];
window.mode = 'good';
window.fetch = async (url, init) => {
  if (url === 'http://127.0.0.1:18746/status') return nativeFetch(url,init);
  window.events.push([url, init.method || 'GET', init.body]);
  if (!url.startsWith('https://10.0.0.1/')) throw Error('Outbound request blocked');
  let text = '<html>Unknown</html>';
  if (url.endsWith('deviceinfo.asp')) {
    text = window.mode === 'good' ? 'new stDeviceInfo("Device","PRIVATE","A","V5R019C00S105","HG8245H5")' :
      window.mode === 'locked' ? "var LoginTimes='3';" : '<h1>Other product</h1>';
  }
  if (url.endsWith('/login.asp')) text = "var LoginTimes='3'; var LockLeftTime='24';";
  if (url.endsWith('/index.asp')) text = "var UserName='test'; var curUserType='1';";
  if (url.endsWith('GetLanUserDevInfo.asp')) text = 'new USERDeviceNew("d","10.0.0.5","02:00:00:00:00:02","","","","Online","wifi","","Example phone")';
  if (url.endsWith('WlanBasic.asp')) text = 'new stWlan("WLANConfiguration.1","wl","1","Example","1","0","1","11i");new stPreSharedKey("WLANConfiguration.1.PreSharedKey.1","PRIVATE")';
  if (url.endsWith('/opticinfo.asp')) text = 'new stOpticInfo("a","1","-18","3","30","4")';
  return new Response(text);
};
"""
API = r"""
const event = { addListener() {} };
const memory = { customOrigins: ['https://10.0.0.1'] };
Object.assign(window.chrome, {
  permissions: { contains: async () => true, onRemoved: event, onAdded: event },
  storage: { local: { get: async key => ({ [key]: memory[key] }), set: async obj => Object.assign(memory, obj) }, onChanged: event },
  runtime: { getManifest: () => ({ version:'0.4.1' }), id:'a'.repeat(32) }
});
"""

def check_pairing(page):
    """Real, ephemeral loopback status only, with a new test-only token."""
    page.locator('summary').click()
    page.wait_for_function("() => document.querySelector('#client').textContent === chrome.runtime.id")
    client = page.evaluate("chrome.runtime.id")
    assert len(client) == 32
    script = """
      const {createBridge, pair} = require('./server/server.js');
      const client = pair(process.argv[1]);
      const server = createBridge(client,18746);
      server.listen(18746, '127.0.0.1', () => console.log(client.token));
      setTimeout(() => process.exit(1), 20000).unref();
      process.stdin.on('data', () => { server.close(); process.stdin.unref(); });
    """
    with subprocess.Popen(['node','-e',script,client], cwd=ROOT, stdin=subprocess.PIPE,
                          stdout=subprocess.PIPE, text=True) as process:
        try:
            token = process.stdout.readline().strip()
            if len(token) != 64:
                raise RuntimeError('Fixture failed to start on test port 18746')
            page.locator('#token').fill(token)
            page.locator('#probe').click()
            page.wait_for_function("() => !document.querySelector('#probe').disabled")
            status = page.locator('#server').inner_text()
            assert 'Protocol 1' in status, status
            assert not page.locator('#token').input_value()
        finally:
            if token and process.poll() is None:
                process.stdin.write('stop')
                process.stdin.flush()

def check(page, base, real):
    errors = []
    page.on('pageerror', lambda e: (print('Page error', str(e)), errors.append(str(e))))
    page.on('console', lambda e: print('Browser error', e.text[:160]) if e.type == 'error' else None)
    page.set_default_timeout(10000)
    if real:
        page.goto(base + '/options/options.html')
        check_pairing(page)
        page.evaluate("() => chrome.storage.local.set({customOrigins:['https://10.0.0.1']})")
    page.goto(base + '/popup/popup.html')
    try:
        page.wait_for_selector('#open:enabled')
    except Exception:
        print('Popup diagnostics', errors, page.locator('body').inner_text(), page.evaluate(
            "async () => [await chrome.storage.local.get('customOrigins'),await chrome.permissions.contains({origins:['https://10.0.0.1/*']})]"))
        raise
    page.goto(base + '/content/dashboard.html?origin=' + ORIGIN)
    try:
        page.get_by_text('Example phone', exact=False).first.wait_for()
        page.locator('#dev-search').fill('phone')
        page.locator('#tab-overview').focus()
        page.keyboard.press('ArrowDown')
        page.wait_for_selector('#tab-wifi[aria-selected=true]')
        page.get_by_text('Example', exact=True).first.wait_for()
        page.keyboard.press('Control+k')
        page.wait_for_selector('#pal-input')
        page.keyboard.press('Escape')
        for width in [360, 768, 1440]:
            page.set_viewport_size({'width': width, 'height': 900})
            for tab in ['overview', 'wifi', 'diagnostics', 'advanced', 'network', 'system', 'help']:
                page.locator('#tab-' + tab).click()
                page.wait_for_function("key => S.tab === key && !activeRead", arg=tab)
                assert 'PRIVATE' not in page.content()
                assert not page.locator('input[type=password]').count()
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (width, tab)
                for sub in page.evaluate("() => (SUBS[S.tab] || []).map(x => x[0])"):
                    page.locator('[data-sub="' + tab + ':' + sub + '"], [data-subm="' + tab + ':' + sub + '"]').filter(visible=True).first.click()
                    if sub == 'sup':
                        assert page.locator('#clear-local').evaluate("el => !!el.onclick")
                    assert page.locator('#tab-body h2').count() > 0, (tab, sub)
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), (width, tab, sub)
        page.evaluate("window.mode='other'")
        page.locator('#btn-reload').click()
        page.get_by_text('Unknown model or firmware', exact=False).first.wait_for()
        assert not page.locator('#tab-body').count()
        page.reload()
        page.get_by_text('Example phone', exact=False).first.wait_for()
        page.evaluate("window.mode='locked'")
        page.locator('#btn-reload').click()
        page.get_by_text('Wait at least 24 seconds', exact=False).first.wait_for()
        assert not page.locator('#tab-body').count()
        for url, method, body in page.evaluate('window.events'):
            assert url.startswith(ORIGIN + '/') and '.cgi' not in url, url
            if method != 'GET':
                assert method == 'POST' and body == ''
                assert url.endswith(('GetLanUserDevInfo.asp', 'GetLanUserDhcpInfo.asp', 'GetDeviceState.asp'))
        assert not errors, errors
    except Exception:
        print('Script errors', errors, 'View', page.locator('body').inner_text()[:300])
        raise

def run(channel):
    real = channel == 'chromium'
    with tempfile.TemporaryDirectory() as folder, sync_playwright() as playwright:
        ext = Path(folder) / 'extension'
        args = ['--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
        if real:
            for name in ['shared', 'background', 'content', 'popup', 'options', 'icons']:
                shutil.copytree(ROOT / name, ext / name)
            options = ext / 'options/options.js'
            options.write_text(options.read_text(encoding='utf8').replace('127.0.0.1:18745/', '127.0.0.1:18746/'), encoding='utf8')
            manifest = json.loads((ROOT / 'manifest.json').read_text())
            # Fixture-only grant, never included in the distributed manifest.
            manifest['host_permissions'] = [ORIGIN + '/*']
            (ext / 'manifest.json').write_text(json.dumps(manifest))
            args += ['--disable-extensions-except=' + str(ext), '--load-extension=' + str(ext)]
        context = playwright.chromium.launch_persistent_context(str(Path(folder) / 'profile'),
            headless=True, channel=channel, args=args, timeout=20000)
        try:
            def route(request):
                url = request.request.url
                if url.startswith('chrome-extension://') or (real and url == 'http://127.0.0.1:18746/status'):
                    return request.continue_()
                if url.startswith(BASE + '/'):
                    path = (ROOT / url[len(BASE)+1:].split('?')[0]).resolve()
                    if ROOT in path.parents and path.is_file():
                        mime = {'.js':'text/javascript','.html':'text/html','.css':'text/css'}.get(path.suffix)
                        return request.fulfill(path=path,content_type=mime)
                request.abort()
            context.route('**/*', route)
            context.add_init_script(MOCK + ('' if real else API))
            if real:
                worker = context.service_workers[0] if context.service_workers else context.wait_for_event('serviceworker', timeout=10000)
                base = worker.url.split('/background/')[0]
            else:
                base = BASE
            page = context.new_page()
            check(page, base, real)
            print(channel, page.evaluate('navigator.userAgent'), 'PASS', 'MV3' if real else 'mock browser APIs')
        finally:
            context.close()

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('channel', choices=['chromium','msedge','chrome'])
    run(parser.parse_args().channel)
