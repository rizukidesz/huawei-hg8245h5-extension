import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

test('build rejects extra files, version drift and permission changes', t => {
  const dir = mkdtempSync(join(tmpdir(), 'hg-package-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const name of ['manifest.json','LICENSE','content','icons','popup','options','shared','server','background','scripts']) {
    cpSync(name, join(dir,name), { recursive: true });
  }
  const build = () => spawnSync(process.execPath, ['scripts/zip.mjs'], { cwd: dir, encoding:'utf8' });
  assert.equal(build().status,0);
  const manifest = JSON.parse(readFileSync('manifest.json'));
  const save = value => writeFileSync(join(dir,'manifest.json'),JSON.stringify(value));
  save({...manifest, version:'0.0.1'});
  assert.match(build().stderr,/Version mismatch/);
  save({...manifest, permissions:[...manifest.permissions,'tabs']});
  assert.match(build().stderr,/Unexpected extension permissions/);
  save(manifest);
  writeFileSync(join(dir,'popup','extra.js'),'');
  assert.match(build().stderr,/Unexpected package entry/);
});

test('Windows launcher fails closed with inert legacy staged files', {skip:process.platform !== 'win32'}, t => {
  const dir = mkdtempSync(join(tmpdir(),'hg-launch-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync('server',join(dir,'server'),{recursive:true});
  for (const name of ['server.js','run.cmd']) writeFileSync(join(dir,'server',name + '.new'),'inert fixture');
  const launch = spawnSync('cmd.exe',['/d','/c','server\\run.cmd'],{
    cwd:dir,env:{...process.env,CI:'1'},encoding:'utf8',timeout:5000
  });
  assert.equal(launch.status,1);
  assert.match(launch.stderr,/interactive terminal/);
  for (const name of ['server.js','run.cmd']) {
    assert.ok(readFileSync(join(dir,'server',name)).equals(readFileSync(join('server',name))));
    assert.equal(readFileSync(join(dir,'server',name + '.new'),'utf8'),'inert fixture');
  }
});
