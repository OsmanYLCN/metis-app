import {ui} from '../ui/language';
import type {TaskOwner} from '../tasks/client';
import {isPreview} from '../distribution';
export const providers={demo:ui('Yerel demo','Local demo'),openai:ui('OpenAI · Metis sunucusu','OpenAI · Metis server'),ollama:ui('Ollama · Bu bilgisayar','Ollama · This computer'),personal:ui('OpenAI · Kişisel anahtar','OpenAI · Personal key')};
export type Provider=keyof typeof providers;

const messages:Record<string,string>={
  storage:'Windows anahtar alanına ulaşılamadı.',
  invalidKey:'OpenAI anahtar biçimini kontrol et.',
  noKey:'Önce Asistan ayarlarına kişisel anahtarını ekle.',
  denied:'Sağlayıcı erişimi reddetti. Anahtarını ve model erişimini kontrol et.',
  limit:'Sağlayıcının kullanım sınırına ulaşıldı.',
  model:'Model bulunamadı veya kullanıma uygun değil.',
  response:'Modelin yanıtı doğrulanamadı.',
  permission:'Gönderim onayı veya bekleyen mesaj bulunamadı.',
};
export async function device<T>(owner:TaskOwner,op:'status'|'models'|'save'|'remove'|'reply',args:Record<string,unknown>={}){
  if(isPreview||!window.__TAURI__)throw Error('Model bağlantısı Windows uygulamasında kullanılabilir.');
  try{return await window.__TAURI__.core.invoke('assistant_device',{owner,op,...args}) as T}
  catch(e){throw Error(messages[String(e)]??(op==='models'?'Ollama açılamadı. Bu bilgisayarda çalıştığını kontrol et.':'Modelle bağlantı kurulamadı. Ayarları kontrol et.'))}
}
export type DeviceReply={text:string;model:string;inputTokens:number;outputTokens:number;truncated:boolean};
