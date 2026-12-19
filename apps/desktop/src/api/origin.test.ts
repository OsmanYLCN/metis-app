import {it,expect} from 'vitest';
import {apiOrigin,localApi} from './origin.mjs';

it('keeps local and preview builds local and permits only a fixed HTTPS origin',()=>{
 expect(apiOrigin()).toBe(localApi);
 expect(apiOrigin('https://api.example.org',true)).toBe(localApi);
 expect(apiOrigin('https://API.example.org:443/')).toBe('https://api.example.org');
 for(const value of ['http://api.example.org','https://api.example.org/v1','https://user@api.example.org','https://api.example.org?key=x','https://api.example.org#x','https://*.example.org','https://127.0.0.1','https://x.localhost'])
  expect(()=>apiOrigin(value)).toThrow();
});
