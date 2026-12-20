import {ui} from '../ui/language';
export type Profile={firstName:string;lastName:string};

export function cleanName(value:unknown){
  if(typeof value!=='string')return '';
  const name=value.trim().replace(/\s+/gu,' ').normalize('NFC');
  return name.length<=60&&/\p{L}/u.test(name)&&!/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)?name:'';
}
export function profileData(profile:Profile){
  const first_name=cleanName(profile.firstName),last_name=cleanName(profile.lastName);
  if(!first_name||!last_name)throw new Error(ui("Adını ve soyadını kontrol et.","Check your first and last names."));
  return {first_name,last_name,full_name:first_name+' '+last_name};
}
export function readProfile(user:unknown,userId:string):Profile|undefined{
  if(!user||typeof user!=='object'||!('id' in user)||user.id!==userId||!('user_metadata' in user))return;
  const data=user.user_metadata as Record<string,unknown>|null;
  const firstName=cleanName(data?.first_name)||cleanName(data?.given_name);
  const lastName=cleanName(data?.last_name)||cleanName(data?.family_name);
  if(firstName)return {firstName,lastName};
  if(typeof data?.full_name==='string'){
    const [first,...rest]=data.full_name.trim().split(/\s+/);
    if(cleanName(first))return {firstName:cleanName(first),lastName:cleanName(rest.join(' '))};
  }
}
