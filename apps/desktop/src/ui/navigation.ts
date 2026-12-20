import {useEffect} from 'react';

// Within a navigation group focus moves without opening a different page.
export function groupNavigation(e:KeyboardEvent){
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!(e.target instanceof HTMLButtonElement))return;
  const group=e.target.parentElement;
  if(!group?.matches('nav.pref-tabs,.sidebar nav'))return;
  const vertical=group.matches('.sidebar nav');
  const keys=vertical?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
  if(![...keys,'Home','End'].includes(e.key))return;
  const all=Array.from(group.querySelectorAll<HTMLButtonElement>(':scope > button:enabled')).filter(b=>b.getClientRects().length);
  const i=all.indexOf(e.target);
  if(i<0)return;
  e.preventDefault();
  const next=e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key===keys[0]?-1:1)+all.length)%all.length;
  all[next].focus();
}

function region(direction:number){
  const groups=['#primary-sidebar','.topbar','main#main'].map(s=>document.querySelector<HTMLElement>(s))
    .filter((el):el is HTMLElement=>!!el&&el.getClientRects().length>0&&!el.closest('[inert]'));
  const i=groups.findIndex(el=>el.contains(document.activeElement));
  const target=groups[i===-1?direction>0?0:groups.length-1:(i+direction+groups.length)%groups.length];
  if(!target)return;
  if(target.matches('main')){target.focus();return}
  const active=target.querySelector<HTMLElement>('button[aria-current=page],.search-field input');
  (active??target.querySelector<HTMLElement>('button:enabled'))?.focus();
}
export function useWorkspaceKeys(help:()=>void,collapse:()=>void){
  useEffect(()=>{
    function handler(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing)return;
      const modal=document.querySelector('dialog[open]');
      if(modal&&(e.key!=='F1'||!modal.matches('.utility-panel')||document.querySelector('dialog[open]:not(.utility-panel)')))return;
      if(!e.metaKey&&!e.ctrlKey&&!e.altKey){
        if(e.key==='F1'&&!e.shiftKey){e.preventDefault();help();return}
        if(e.key==='F6'){e.preventDefault();region(e.shiftKey?-1:1);return}
        if(e.key==='Escape'&&window.matchMedia('(max-width:850px)').matches&&
          document.querySelector('.app-shell[data-collapsed=false]')){
          collapse();document.querySelector<HTMLButtonElement>('.sidebar-toggle')?.focus();return;
        }
      }
      groupNavigation(e);
    }
    window.addEventListener('keydown',handler);
    return ()=>window.removeEventListener('keydown',handler);
  });
}
