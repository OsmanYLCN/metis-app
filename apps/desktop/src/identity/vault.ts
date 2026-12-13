import {cleanName,type Profile} from './profile';
export type LocalLease = {userId:string; until:number;profile?:Profile};
const prefix = 'metis-v2:';
export interface SessionVault {
  read(): Promise<string | (LocalLease & {token:string}) | null>;
  write(token: string, lease?: LocalLease): Promise<void>;
  clear(): Promise<void>;
}
export class SessionVaultBusyError extends Error { }
type NativeWindow = Window & { __TAURI__?: { core?: { invoke<T>(command: string, args: Record<string, unknown>): Promise<T> } } };
export function nativeVault(issuer: string): SessionVault | undefined {
  const invoke = typeof window !== 'undefined' ? (window as NativeWindow).__TAURI__?.core?.invoke : undefined;
  if (!invoke) return undefined;
  const projectRef = new URL(issuer).hostname.split('.')[0];
  const call = async <T>(command: string, args: Record<string, unknown>): Promise<T> => {
    try { return await invoke<T>(command, args); }
    catch (error) {
      if (error === 'busy') throw new SessionVaultBusyError('Session vault is in use');
      throw error;
    }
  };
  return {
    read: async () => {
      const value = await call<unknown>('session_vault_read', { projectRef });
      if (value === null) return null;
      if (typeof value !== 'string' || !value.length || value.length > 8192) throw Error('Invalid saved session');
      if (!value.startsWith(prefix)) return value; // Legacy encrypted token, online restore only.
      const entry = JSON.parse(value.slice(prefix.length));
      if (typeof entry?.token !== 'string' || !entry.token || typeof entry.userId !== 'string'
        || !Number.isSafeInteger(entry.until)) throw Error('Invalid saved session');
      const firstName=cleanName(entry.profile?.firstName),lastName=cleanName(entry.profile?.lastName);
      return {token:entry.token, userId:entry.userId, until:entry.until,profile:firstName?{firstName,lastName}:undefined};
    },
    write: (token, lease) => {
      const wrapped = lease ? prefix + JSON.stringify({token, ...lease}) : token;
      return call<void>('session_vault_write', {projectRef, token:new TextEncoder().encode(wrapped).length <= 8192 ? wrapped : token});
    },
    clear: () => call<void>('session_vault_clear', { projectRef }),
  };
}
