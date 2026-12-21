import {ui} from '../ui/language';
import type {TaskOwner} from '../tasks/client';
import {isPreview} from '../distribution';
export const providers={demo:ui('Yerel demo','Local demo'),openai:ui('OpenAI · Metis sunucusu','OpenAI · Metis server'),ollama:ui('Ollama · Bu bilgisayar','Ollama · This computer'),personal:ui('OpenAI · Kişisel anahtar','OpenAI · Personal key')};
export type Provider=keyof typeof providers;

const messages:Record<string,string>={
  storage:ui("Windows anahtar alanına ulaşılamadı.","Windows key storage unavailable."),
  invalidKey:ui("OpenAI anahtar biçimini kontrol et.","Check the OpenAI key format."),
  noKey:ui("Önce Asistan ayarlarına kişisel anahtarını ekle.","Add your personal key in Assistant settings."),
  denied:ui("Sağlayıcı erişimi reddetti. Anahtarını ve model erişimini kontrol et.","Access denied. Check key and model access."),
  limit:ui("Sağlayıcının kullanım sınırına ulaşıldı.","Provider usage limit reached."),
  model:ui("Model bulunamadı veya kullanıma uygun değil.","Model missing or unavailable."),
  response:ui("Modelin yanıtı doğrulanamadı.","Could not verify model response."),
  permission:ui("Gönderim onayı veya bekleyen mesaj bulunamadı.","Missing confirmation or pending message."),
};
export async function device<T>(owner:TaskOwner,op:'status'|'models'|'save'|'remove'|'reply',args:Record<string,unknown>={}){
  if(isPreview||!window.__TAURI__)throw Error(ui("Model bağlantısı Windows uygulamasında kullanılabilir.","Connect models in the Windows app."));
  try{return await window.__TAURI__.core.invoke('assistant_device',{owner,op,...args}) as T}
  catch(e){throw Error(messages[String(e)]??(op==='models'?ui("Ollama açılamadı. Bu bilgisayarda çalıştığını kontrol et.","Cannot reach Ollama. Check it is running locally."):ui("Modelle bağlantı kurulamadı. Ayarları kontrol et.","Cannot connect to model. Check settings.")))}
}
export type DeviceReply={text:string;model:string;inputTokens:number;outputTokens:number;truncated:boolean};
