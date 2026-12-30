// Immutable revision keys provide compare-and-set without overwriting another admin's selection.
export const initial = {
  design: 'original', season: 'none', effect: 'none', density: 2,
  holiday: false, music: false, sounds: false,
};
export type Look = typeof initial;
export type Snapshot = {revision:number; settings:Look};
export function valid(value: unknown): value is Look {
  const s = value as Look;
  return !!s && typeof s==='object' && Object.keys(s).length===Object.keys(initial).length &&
    ['original','liquid','crystal','classic','atlas'].includes(s.design) &&
    ['none','winter','summer','autumn'].includes(s.season) &&
    ['none','snow','lights','leaves'].includes(s.effect) && [1,2,3].includes(s.density) &&
    typeof s.music==='boolean' && typeof s.sounds==='boolean' && typeof s.holiday==='boolean' &&
    (!s.holiday || s.season==='winter') && (!s.music || s.season!=='none');
}
export const key = (revision:number) => String(revision).padStart(12,'0')+'.json';
type Store = {
  admin:()=>Promise<boolean>;
  read:()=>Promise<Snapshot>;
  append:(value:Snapshot)=>Promise<boolean>;
};
export async function processRequest(input:unknown, store:Store) {
  const body=input as {action?:string;revision?:number;settings?:unknown};
  if(body?.action==='read') return {status:200,data:await store.read()};
  if(body?.action!=='save' && body?.action!=='check') return {status:400};
  if(!await store.admin()) return {status:403};
  if(body.action==='check')return {status:200,data:{allowed:true}};
  if(typeof body.revision!=='number' || !Number.isSafeInteger(body.revision) ||
    body.revision<0 || body.revision>=999999999999 || !valid(body.settings))return {status:400};
  const previous=await store.read();
  if(previous.revision!==body.revision)return {status:409};
  const next={revision:previous.revision+1,settings:body.settings};
  if(!await store.append(next))return {status:409};
  return {status:200,data:next};
}
