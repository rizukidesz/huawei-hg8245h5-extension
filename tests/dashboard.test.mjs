import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { CONTENT_JS } from '../shared/content-files.js';
import { boundedFetch } from '../shared/request.js';
import { validateOta, RELEASES, serverStatus } from '../shared/ota-check.js';
import { canonicalList, validPrivateOrigin, addOrigin, removeOrigin, authorized } from '../shared/origin-check.js';

const context = vm.createContext({ performance, TextDecoder, URL, AbortController, console, setTimeout, clearTimeout });
for (const file of CONTENT_JS.slice(0,-1)) vm.runInContext(readFileSync(file,'utf8'), context, { filename: file });
const c = context;
const device = 'new USERDeviceNew("path","10.0.0.2","02:00:00:00:00:01","","","","Online","wifi","","A, B")';
const identity = 'new stDeviceInfo("dev","fake-serial","A","V5R019C00S105","HG8245H5")';
const empty = 'var UserDevices = new Array();';
const grant = 'https://192.168.1.1';

test('strict private origin parsing and canonical list', () => {
  for (const address of ['https://bob@10.0.0.1','https://:x@10.0.0.1','http://10.0.0.1/?a',
    'http://10.0.0.1#','http://10.0.0.1/a','http://10.0.0.1:8080','http://127.0.0.1',
    'http://10.1','http://010.0.0.1','http://10.0.0.256','http://172.32.0.1','https://8.8.8.8',null,1,{}]) {
    assert.equal(validPrivateOrigin(address), null);
  }
  assert.deepEqual(canonicalList([grant, grant + ':443/', null, 'http://172.31.0.1/']), [grant,'http://172.31.0.1']);
});

test('serialized approvals, revoke one without disturbing the other, quota rollback', async t => {
  let tail = Promise.resolve(), saved = [], fail = false;
  const grants = new Set();
  const locks = { request: (_, task) => {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  }};
  Object.defineProperty(globalThis, 'navigator', { value: { locks }, configurable: true });
  globalThis.chrome = {
    permissions: {
      contains: async p => grants.has(p.origins[0]),
      request: async p => !!grants.add(p.origins[0]),
      remove: async p => grants.delete(p.origins[0])
    },
    storage: { local: {
      get: async () => ({ customOrigins: saved }),
      set: async o => { if (fail) throw Error('quota'); saved = o.customOrigins; }
    }}
  };
  t.after(() => { delete globalThis.chrome; delete globalThis.navigator; });
  const other = 'https://10.0.0.1';
  await Promise.all([addOrigin(grant), addOrigin(other), addOrigin(grant)]);
  assert.deepEqual(saved, [grant, other]);
  grants.delete(other + '/*');
  assert.equal(await authorized(other), false);
  assert.equal(await authorized(grant), true);
  await removeOrigin(other);
  fail = true;
  await assert.rejects(addOrigin(other), /quota/);
  assert.equal(grants.has(other + '/*'), false);
  assert.deepEqual(saved, [grant]);
});

test('model and firmware check fails closed on unrelated, login and unknown pages', () => {
  assert.equal(c.identify(identity).model,'HG8245H5');
  assert.ok(!JSON.stringify(c.identify(identity)).includes('fake-serial'));
  for (const text of ['<html></html>', identity + identity, identity.replace('HG8245H5','Other'),
    'var LoginTimes=2;' + identity, identity.replace('V5R019C00S105','unknown')]) assert.throws(() => c.identify(text));
});

test('no role grants writes and WiFi parsing discards secrets', () => {
  for (const type of [null,'', '1','other','0']) {
    c.S.role = type === null ? null : { type };
    assert.equal(c.isLimited(), true);
  }
  assert.equal(c.parseRole("var UserName='test';"),null);
  assert.equal(c.parseRole("var UserName='test'; var curUserType='9';"),null);
  assert.equal(c.parseRole("var UserName='test'; var curUserType='0';").type,'0');
  const data = c.parseWlan('new stWlan("WLANConfiguration.1","wl","1","example","1","0","1","11i");new stPreSharedKey("WLANConfiguration.1.PreSharedKey.1","PRIVATE")');
  assert.equal(data.length, 1);
  assert.doesNotMatch(JSON.stringify(data), /PRIVATE|password/i);
});

test('login metadata is read separately and no retries, redirects or CGI paths are allowed', async () => {
  const paths = [];
  const api = c.routerApi(grant, async () => true, async (url, init) => {
    paths.push(url);
    assert.equal(init.body, undefined);
    return "var LoginTimes = '3'; var LockLeftTime = '21';";
  });
  const signal = new AbortController().signal;
  await assert.rejects(api.read(c.SYS_PAGE,signal));
  assert.equal((await api.read('login.asp',signal)).lockLeft,21);
  assert.equal(c.loginMetadata('404'),null);
  assert.equal(c.loginMetadata("var LoginTimes='bad'").times,null);
  await assert.rejects(api.read('set.cgi',signal));
  await assert.rejects(api.read('//example.org',signal));
  assert.equal(paths.length,2);
});

test('parser recognizes quoted commas, nested expressions, escapes and explicit empty only', () => {
  assert.deepEqual([...c.splitJsArgs('"a,b",f(1,2),[3,4],"a\\"b"')], ['a,b','f(1,2)','[3,4]','a"b']);
  assert.throws(() => c.splitJsArgs('a,(b'));
  assert.equal(c.deviceList('\uFEFF' + device)[0].name, 'A, B');
  assert.equal(c.deviceList(empty).length,0);
  for (const text of ['','<html><body></body></html>','404', 'new USERDevice(1)', empty + 'error',
    'var LoginTimes=3;',device + 'new USERDeviceNew(',device.replace('Online','?')]) assert.throws(() => c.deviceList(text));
  assert.equal(c.esc('"<x>'), '&quot;&lt;x&gt;');
});

test('no stale rows or misleading timestamps on empty, partial and aborted refresh', async () => {
  const pages = new Map([
    [c.SYS_PAGE, identity], ['index.asp', "var UserName='test'; var curUserType='1';"], [c.DEV_PAGE,device],
    [c.OPTIC_PAGE, 'new stOpticInfo("a","1","-18","3","30","4")'],
    [c.WAN_INFO_PAGE, 'new WanIP(' + Array.from({ length:25 }, (_,i) => JSON.stringify(({3:'Connected',24:'INTERNET'})[i] || '')).join(',') + ')']
  ]);
  const api = { read: async path => pages.get(path) || '' };
  const controller = new AbortController();
  const sample = () => c.sample(api, 'help', controller.signal);
  assert.equal((await sample()).devices.length,1);
  pages.set(c.DEV_PAGE,empty);
  const result = await sample();
  assert.equal(result.devices.length,0);
  assert.ok(result.sampledAt);
  pages.set(c.DEV_PAGE,'<html>Not found</html>');
  const partial = await sample();
  assert.equal(partial.state,'partial');
  assert.equal(partial.sampledAt,null);
  assert.ok(partial.missing.includes('Devices'));
  controller.abort();
  await assert.rejects(sample());
});

const pool = { gw:'10.0.0.1',mask:'255.255.255.0',start:'10.0.0.2',end:'10.0.0.100',enable:true,lease:'3600' };
const profile = { name:'Office',at:1,dhcp:pool };
test('CIDR boundaries, gateway, reservations and invalid fields', () => {
  assert.equal(c.validProfile(profile),true);
  assert.equal(c.validPool({ ...pool,mask:'255.255.254.0',start:'10.0.0.255',end:'10.0.1.0' }),true);
  assert.equal(c.validPool({ ...pool,mask:'255.255.255.128' }),true);
  for (const edit of [{mask:'255.0.255.0'}, {start:'10.0.0.0'}, {end:'10.0.0.255'}, {start:'10.0.0.101'},
    {end:'10.0.1.2'}, {gw:'10.0.0.50'}, {mask:'255.255.255.128',end:'10.0.0.127'}, {lease:true}]) {
    assert.equal(c.validPool({...pool,...edit}),false);
  }
  assert.equal(c.validProfile(profile,['10.0.0.40']),false);
  for (const extra of [{firewall:{level:'???'}}, {upnp:{on:'1'}}, {wlanAdv:{unknown:{}}},
    {wlanAdv:{'2G':{power:999,channel:9,ht20:999}}}, {password:'x'}]) assert.equal(c.validProfile({...profile,...extra}),false);
});

test('versioned import counts duplicates and conflicts without overwriting', () => {
  const plan = c.planImport([], {v:1,profiles:[profile,profile,{...profile,at:2},{}]},[]);
  assert.deepEqual({...plan.report},{added:1,skipped:1,conflict:1,invalid:1});
  assert.equal(plan.next.length,1);
  assert.throws(() => c.planImport([],{v:2,profiles:[]},[]));
});

test('shared report and all tabs discard unknown fields and escape data', () => {
  c.S = c.freshState();
  c.S.devices = [{name:'<img src=x>',ip:'10.0.0.8',mac:'PRIVATE',online:true}];
  c.S.optic = {rx:'PRIVATE'};
  c.S.wan = [{service:'INTERNET',status:'PRIVATE',dns:[]}];
  c.S.sys = { serial:'PRIVATE' };
  c.S.dbglog = 'PRIVATE';
  assert.doesNotMatch(c.reportText(), /PRIVATE|img|10\.0/);
  assert.doesNotMatch(c.tabOverview(),/<img/);
  for (const [key] of c.TABS) {
    c.S = c.freshState();
    const html = c['tab' + key[0].toUpperCase() + key.slice(1)]();
    assert.doesNotMatch(html,/type="password"|PRIVATE/);
    if (c.SUBS[key]) assert.equal((html.match(/<h2 class="sec">/g) || []).length,c.SUBS[key].length,key);
  }
});

test('speed transfer reserves fixed byte budgets and stops after cancellation', async () => {
  const control = new AbortController();
  let calls = 0;
  const result = await c.measureSpeed(async (url, init, options) => {
    calls++;
    if (calls === 1) { assert.equal(options.limit,8000000); options.progress(options.limit); return options.limit; }
    assert.equal(init.body.length,1000000);
    return 0;
  },control.signal,() => 10);
  assert.equal(calls,2);
  assert.equal(result.partial,false);
  assert.ok(Number.isFinite(result.down) && Number.isFinite(result.up));
  calls = 0;
  const stopped = await c.measureSpeed(async () => { calls++; control.abort(); return 8000000; },control.signal);
  assert.equal(calls,1);
  assert.equal(stopped.partial,true);
});

test('stream deadline, abort, byte cap, malformed UTF-8 and JSON', async t => {
  let cancelled = 0;
  let bytes;
  t.mock.method(globalThis,'fetch',async (url,init) => {
    assert.equal(init.redirect,'error');
    return new Response(new ReadableStream({
      start(controller) { if (bytes) controller.enqueue(bytes); },
      cancel() { cancelled++; }
    }));
  });
  const read = (signal) => boundedFetch('https://example.invalid',{signal},{limit:4,timeout:40});
  await assert.rejects(read());
  const controller = new AbortController();
  const waiting = read(controller.signal);
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await assert.rejects(waiting);
  bytes = new Uint8Array(5);
  await assert.rejects(read(), RangeError);
  bytes = new Uint8Array([255]);
  await assert.rejects(read(), TypeError);
  assert.equal(cancelled,4);
  globalThis.fetch = async () => new Response('{');
  await assert.rejects(read().then(JSON.parse),SyntaxError);
});

test('release data has a single strict schema and independent server status', () => {
  const notice = {id:'demo',text:'test',url: RELEASES + '/tag/v0.4.1'};
  const data = {v:1,presets:[grant],notices:[notice]};
  assert.ok(validateOta(data));
  for (const url of ['http://github.com',RELEASES + '/../../other',RELEASES + '?next=x','https://example.org',null]) {
    assert.equal(validateOta({...data,notices:[{...notice,url}]}),null);
  }
  assert.equal(validateOta({...data,v:'1'}),null);
  assert.equal(validateOta({...data,notices:[notice,notice]}),null);
  assert.match(serverStatus({version:'0.3.0',protocol:1},'0.4.0'),/Server is older/);
  assert.match(serverStatus({version:'0.4.1',protocol:1},'0.4.0'),/Extension is older/);
  assert.match(serverStatus({version:'0.4.1',protocol:2},'0.4.1'),/Unsupported/);
  assert.match(serverStatus({},'0.4.1'),/Unknown/);
});
