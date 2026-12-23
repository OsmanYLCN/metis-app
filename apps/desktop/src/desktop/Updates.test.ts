import {vi,expect,it,beforeEach,afterEach} from 'vitest';

const stub=vi.hoisted(()=>({check:vi.fn(),confirm:vi.fn(),install:vi.fn(),download:vi.fn(),close:vi.fn(),dirty:vi.fn()}));
vi.mock('@tauri-apps/plugin-updater',()=>({check:stub.check}));
vi.mock('../ui/Interactions',()=>({confirmAction:stub.confirm}));
beforeEach(()=>{
  vi.resetModules();
  vi.stubEnv('VITE_METIS_UPDATER','enabled');
  vi.stubGlobal('window',{__TAURI__:{}});
  vi.stubGlobal('localStorage',{getItem:()=>null});
  vi.stubGlobal('navigator',{onLine:true});
  vi.stubGlobal('document',{querySelector:stub.dirty});
  stub.check.mockResolvedValue(stub);
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetAllMocks()});

it('downloads once and waits for explicit approval and saved changes',async()=>{
  const {checkForUpdates,installUpdate}=await import('./Updates');
  await Promise.all([checkForUpdates(),checkForUpdates()]);
  expect(stub.download).toHaveBeenCalledTimes(1);
  stub.confirm.mockResolvedValueOnce(false).mockResolvedValue(true);
  await installUpdate();
  stub.dirty.mockReturnValueOnce({});
  await installUpdate();
  expect(stub.install).not.toHaveBeenCalled();
  await installUpdate();
  expect(stub.install).toHaveBeenCalledTimes(1);
});
it('blocks installation after failed verification and allows another check',async()=>{
  const {checkForUpdates,installUpdate}=await import('./Updates');
  stub.download.mockRejectedValueOnce(Error('verification failed'));
  await checkForUpdates();
  await installUpdate();
  expect(stub.close).toHaveBeenCalledOnce();
  expect(stub.confirm).not.toHaveBeenCalled();
  await checkForUpdates();
  expect(stub.check).toHaveBeenCalledTimes(2);
});
it('skips requests while offline',async()=>{
  vi.stubGlobal('navigator',{onLine:false});
  const {checkForUpdates}=await import('./Updates');
  await checkForUpdates();
  expect(stub.check).not.toHaveBeenCalled();
});
