export type Language='tr'|'en';
const key='metis.ui.language';
function saved():Language {
  try{return localStorage.getItem(key)==='en'?'en':'tr'}catch{return 'tr'}
}
// Some menus are declared at module scope. Switch the complete UI on reload.
export const language=saved();
export const dateLocale=language==='en'?'en-GB':'tr-TR';
export const ui=(tr:string,en:string)=>language==='en'?en:tr;
export function saveLanguage(value:Language){
  localStorage.setItem(key,value);
  if(saved()!==value)throw Error();
}
