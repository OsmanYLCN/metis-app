import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root),'utf8');
const manifests=['package.json','apps/desktop/package.json','apps/desktop/src-tauri/tauri.conf.json'];
const cargo='apps/desktop/src-tauri/Cargo.toml';
const lock='apps/desktop/src-tauri/Cargo.lock';
const crateVersion=/(name = "personal-os-desktop"\r?\nversion = ")([^"]+)"/;
export function checkVersion(){
  const current=JSON.parse(read(manifests[0])).version;
  const npm=JSON.parse(read('package-lock.json'));
  const versions=[...manifests.map(path=>JSON.parse(read(path)).version),
    npm.version,npm.packages[''].version,npm.packages['apps/desktop'].version,
    ...[cargo,lock].map(path=>read(path).match(crateVersion)?.[2])];
  if(!versions.every(value=>value===current))throw new Error('Desktop versions disagree. Check the npm, Tauri and Cargo manifests.');
  return current;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const old=checkVersion(),next=process.argv[2];
  if(!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(next??''))throw new Error('Use npm run release:version -- x.y.z');
  const files=new Map();
  for(const path of manifests) files.set(path,read(path).replace('"version": "'+old+'"','"version": "'+next+'"'));
  const npm=JSON.parse(read('package-lock.json'));
  npm.version=npm.packages[''].version=npm.packages['apps/desktop'].version=next;
  files.set('package-lock.json',JSON.stringify(npm,null,2)+'\n');
  for(const path of [cargo,lock]) files.set(path,read(path).replace(crateVersion,(_,prefix)=>prefix+next+'"'));
  files.set('README.md',read('README.md').replace('Windows masaüstü v'+old,'Windows masaüstü v'+next)
    .replace('releases/'+old+'.txt','releases/'+next+'.txt'));
  for(const [path,contents] of files)writeFileSync(new URL(path,root),contents);
  console.log('Metis Pre '+checkVersion());
}
