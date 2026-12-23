import {readFileSync, mkdirSync, copyFileSync, writeFileSync, readdirSync, existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

export function windowsConfig(env, signed) {
  const certificateThumbprint=env.METIS_WINDOWS_CERT;
  if(certificateThumbprint && !/^[a-f0-9]{40}$/i.test(certificateThumbprint))
    throw Error('Invalid Windows certificate thumbprint.');
  const windows={
    allowDowngrades:false,
    webviewInstallMode:{type:'embedBootstrapper',silent:true},
    nsis:{installMode:'currentUser',languages:['Turkish','English'],displayLanguageSelector:true},
    ...(certificateThumbprint?{certificateThumbprint,digestAlgorithm:'sha256',
      timestampUrl:'http://timestamp.digicert.com',tsp:true}:{})
  };
  const bundle={active:true,targets:['nsis'],windows,createUpdaterArtifacts:signed};
  if(!signed)return {bundle};
  const base=env.METIS_UPDATE_BASE;
  if(!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}(\/[a-z0-9_-]+)*$/i.test(base??''))
    throw Error('Set METIS_UPDATE_BASE to a public HTTPS directory without a trailing slash.');
  const pubkey=env.METIS_UPDATE_PUBLIC_KEY?.trim();
  const decoded=Buffer.from(pubkey??'','base64').toString().trim().split(/\r?\n/);
  if(decoded.length!==2||!decoded[0].startsWith('untrusted comment:')||
    Buffer.from(decoded[1],'base64').length!==42||!env.TAURI_SIGNING_PRIVATE_KEY)
    throw Error('Set a Tauri public key and a private signing key.');
  return {bundle,plugins:{updater:{pubkey,endpoints:[base+'/latest.json'],windows:{installMode:'passive'}}}};
}

export function collectInstaller(dir,out,version,base,notes){
  const installers=readdirSync(dir).filter(f=>f.endsWith('_x64-setup.exe')&&f.includes('_'+version+'_'));
  if(installers.length!==1)throw Error('Expected one Windows x64 installer for this version.');
  const source=join(dir,installers[0]);
  const name='Metis-'+version+'-x64-setup.exe';
  const signature=base?readFileSync(source+'.sig','utf8').trim():'';
  if(base&&!signature)throw Error('Missing updater signature.');
  if(existsSync(out))throw Error('Release folder already exists. Keep published releases immutable.');
  mkdirSync(out,{recursive:true});
  copyFileSync(source,join(out,name));
  const digest=createHash('sha256').update(readFileSync(source)).digest('hex');
  writeFileSync(join(out,'SHA256SUMS'),digest+'  '+name+'\n');
  writeFileSync(join(out,'notes.txt'),notes);
  if(base){
    writeFileSync(join(out,name+'.sig'),signature);
    writeFileSync(join(out,'latest.json'),JSON.stringify({
      version,notes,pub_date:new Date().toISOString(),
      platforms:{'windows-x86_64':{url:base+'/'+name,signature}}
    },null,2)+'\n');
  }
}
