import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {windowsConfig,collectInstaller} from './windows-release.mjs';

const base='https://updates.example.test/metis';
test('manual setup keeps the updater off and blocks downgrades',()=>{
  const config=windowsConfig({},false);
  assert.equal(config.plugins,undefined);
  assert.equal(config.bundle.windows.allowDowngrades,false);
  assert.equal(config.bundle.windows.nsis.installMode,'currentUser');
});
test('release needs HTTPS and signing material, never serializes private key',()=>{
  const env={METIS_UPDATE_BASE:base};
  assert.throws(()=>windowsConfig({...env,METIS_UPDATE_BASE:'http://example.test'},true),/HTTPS/);
  assert.throws(()=>windowsConfig(env,true),/key/);
  env.METIS_UPDATE_PUBLIC_KEY=Buffer.from('untrusted comment: fixture\n'+Buffer.alloc(42).toString('base64')).toString('base64');
  env.TAURI_SIGNING_PRIVATE_KEY='fixture-only';
  const config=windowsConfig(env,true);
  assert.deepEqual(config.plugins.updater.endpoints,[base+'/latest.json']);
  assert.equal(JSON.stringify(config).includes('fixture-only'),false);
});
test('publishes matching installer metadata once and rejects missing signature',t=>{
  const dir=mkdtempSync(join(tmpdir(),'metis-fixture-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'Metis_1.2.3_x64-setup.exe');
  writeFileSync(file,'dummy');
  const out=join(dir,'out');
  const collect=()=>collectInstaller(dir,out,'1.2.3',base,'notes');
  assert.throws(collect);
  writeFileSync(file+'.sig','test-signature\n');
  collect();
  const info=JSON.parse(readFileSync(join(out,'latest.json'),'utf8'));
  assert.equal(info.version,'1.2.3');
  assert.deepEqual(info.platforms['windows-x86_64'],{url:base+'/Metis-1.2.3-x64-setup.exe',signature:'test-signature'});
  assert.throws(collect,/already exists/);
});
