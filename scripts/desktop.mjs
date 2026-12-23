import {apiOrigin,localApi} from '../apps/desktop/src/api/origin.mjs';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { checkVersion } from './desktop-version.mjs';
import { checkDesktopCommands } from './desktop-commands.mjs';

import {windowsConfig,collectInstaller} from './windows-release.mjs';
const version=checkVersion();
checkDesktopCommands();

// Add only the selected public project origin to Tauri CSP; no wildcard hosts or remote IPC.
const desktop = fileURLToPath(new URL('../apps/desktop/', import.meta.url));
const preview = process.argv[2] === 'preview';
const signed=process.argv[2]==='release';
const installer=signed||process.argv[2]==='setup';
const command = preview||installer ? 'build' : process.argv[2];
if (!['dev', 'build'].includes(command)) throw new Error('Expected dev or build.');
const env = loadEnv(preview ? 'metis-preview' : command === 'dev' ? 'development' : 'production', desktop, 'VITE_');
let origin = '';
if (env.VITE_SUPABASE_URL || env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  try {
    const url = new URL(env.VITE_SUPABASE_URL);
    if (url.protocol !== 'https:' || !/^[a-z0-9][a-z0-9-]*\.supabase\.co$/.test(url.hostname)
      || url.port || url.username || url.password || url.search || url.hash || url.pathname !== '/'
      || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')) throw new Error();
    origin = url.origin;
  } catch { throw new Error('Invalid public Supabase configuration. See apps/desktop/.env.example.'); }
}
const api=apiOrigin(env.VITE_METIS_API_URL,preview);
const remote=api!==localApi;
if(remote&&!origin)throw Error('Central API requires a Supabase project.');
const base = JSON.parse(readFileSync(new URL('../apps/desktop/src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
const security = {};
for (const key of ['csp', 'devCsp']) {
  security[key] = origin ? base.app.security[key].replace("connect-src 'self'", `connect-src 'self' ${origin}`) : base.app.security[key];
  if(remote)security[key]=security[key].replace(localApi,api);
}
const cli = fileURLToPath(new URL('../node_modules/@tauri-apps/cli/tauri.js', import.meta.url));
const config = { app: { security } };
const notes=installer?readFileSync(new URL('../releases/'+version+'.txt',import.meta.url),'utf8').trim():'';
if(installer){
  if(process.platform!=='win32'||process.arch!=='x64'||!origin||!remote||!notes)
    throw Error('Setup needs Windows x64, Supabase Auth, a central HTTPS API and release notes.');
  Object.assign(config,windowsConfig(process.env,signed));
}
if (preview) {
  if (process.platform !== 'win32' || process.arch !== 'x64' || !origin)
    throw new Error('Preview requires Windows x64 and public Supabase Auth settings.');
  // The preview has its own app data, session vault, WebView profile and frontend.
  config.identifier = 'com.personalos.preview';
  config.productName = 'Metis Preview';
  config.build = {
    beforeBuildCommand: 'npm run build -- --mode metis-preview --outDir src-tauri/target/preview-web',
    frontendDist: 'target/preview-web',
  };
  security.csp = security.csp.replace(' http://127.0.0.1:5080', '').replace(origin, origin + '/auth/v1/');
  security.devCsp = security.csp;
}
const args = [cli, command, '--config', JSON.stringify(config)];
if (command === 'build'&&!installer) args.push('--no-bundle');
if(installer)args.push('--bundles','nsis','--target','x86_64-pc-windows-msvc','--','--locked');
// Only the published executable and the public issuer are embedded. Never copy
// an API project directory, local settings or the developer's user secrets.
const runtime = { ...process.env };
runtime.VITE_METIS_UPDATER=signed?'enabled':'disabled';
if(installer)runtime.CARGO_TARGET_DIR=fileURLToPath(new URL('../work/installer-target',import.meta.url));
if(remote){
  delete runtime.METIS_API_BINARY;
  delete runtime.METIS_API_ISSUER;
} else if (preview) {
  delete runtime.METIS_API_BINARY;
  delete runtime.METIS_API_ISSUER;
  runtime.CARGO_TARGET_DIR = fileURLToPath(new URL('../work/preview-target', import.meta.url));
  runtime.CARGO_ENCODED_RUSTFLAGS = '--remap-path-prefix=' + process.env.USERPROFILE + '=/build';
} else if (process.platform === 'win32') {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const rid = process.arch === 'arm64' ? 'win-arm64' : 'win-x64';
  const artifacts = join(desktop, 'src-tauri', 'target', 'api-artifacts');
  const output = join(artifacts, 'desktop', rid);
  mkdirSync(output, { recursive: true });
  // Isolate the RID-specific restore from dev:api and keep its dependencies locked.
  const lock = JSON.parse(readFileSync(join(root, 'services/api/packages.lock.json'), 'utf8'));
  lock.dependencies['net10.0/' + rid] ??= {};
  const lockPath = join(output, 'packages.lock.json');
  writeFileSync(lockPath, JSON.stringify(lock, null, 2));
  const publish = spawnSync('dotnet', [
    'publish', 'services/api/PersonalOS.Api.csproj', '-c', 'Release', '-r', rid,
    '--self-contained', 'false', '--artifacts-path', artifacts, '--output', output,
    '-p:PublishSingleFile=true', '-p:EnableSingleFileAnalyzer=false',
    '-p:NuGetLockFilePath=' + lockPath, '-p:RestoreLockedMode=true',
    '-p:DebugType=None', '-p:DebugSymbols=false', '--nologo',
  ], {cwd:root, stdio:'inherit'});
  if (publish.error) throw publish.error;
  if (publish.status !== 0) process.exit(publish.status ?? 1);
  runtime.METIS_API_BINARY = join(output, 'PersonalOS.Api.exe');
  runtime.METIS_API_ISSUER = origin ? origin + '/auth/v1' : '';
}
const result = spawnSync(process.execPath, args, { cwd: desktop, stdio: 'inherit', env: runtime });
if (result.error) throw result.error;
if(installer&&result.status===0){
  const out=fileURLToPath(new URL('../outputs/Metis-'+version+(signed?'-release':'-setup'),import.meta.url));
  collectInstaller(join(runtime.CARGO_TARGET_DIR,'x86_64-pc-windows-msvc','release','bundle','nsis'),
    out,version,signed?runtime.METIS_UPDATE_BASE:null,notes);
  console.log('Windows x64: '+out);
}
process.exit(result.status ?? 1);
