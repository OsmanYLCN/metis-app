import {defineConfig} from '@playwright/test';

export default defineConfig({
  testDir:'./',testMatch:'showcase.spec.ts',workers:1,reporter:'list',
  use:{
    baseURL:'http://127.0.0.1:1487',channel:'msedge',viewport:{width:1728,height:972},
    trace:'off',locale:'tr-TR',timezoneId:'Europe/Istanbul',deviceScaleFactor:1.5
  },
  webServer:{
    cwd:'../..',command:'npm run dev --workspace @personal-os/desktop -- --host 127.0.0.1 --port 1487',
    url:'http://127.0.0.1:1487',reuseExistingServer:false,timeout:30000,
    env:{
      VITE_SUPABASE_URL:'https://fixture.supabase.co',VITE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',
      VITE_METIS_API_URL:'',VITE_METIS_UPDATER:'disabled'
    }
  }
});
