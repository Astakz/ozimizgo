export const designs = ['original', 'liquid', 'crystal', 'classic', 'atlas'] as const;
export const seasons = ['none', 'winter', 'summer', 'autumn'] as const;
export const effects = ['none', 'snow', 'lights', 'leaves'] as const;
export type Design = typeof designs[number];
export type Season = typeof seasons[number];
export type Effect = typeof effects[number];
export interface Appearance {
  design: Design;
  season: Season;
  effect: Effect;
  density: 1 | 2 | 3;
  holiday: boolean;
  music: boolean;
  sounds: boolean;
}
export interface Revision { revision: number; settings: Appearance }
export const original: Appearance = {
  design:'original', season:'none', effect:'none', density:2, holiday:false, music:false, sounds:false,
};
const seasonalEffects: Record<Season, Effect> = {
  none:'none', winter:'snow', summer:'lights', autumn:'leaves',
};
export function withSeason(current: Appearance, season: Season): Appearance {
  return { ...current, season, effect:seasonalEffects[season], holiday:season === 'winter',
    music:season !== 'none' && (current.season === 'none' || current.music) };
}
export function sameLook(a: Appearance, b: Appearance) {
  return (Object.keys(original) as Array<keyof Appearance>).every(key=>a[key]===b[key]);
}
export function readRevision(raw:unknown): Revision {
  const data=raw as Revision;
  const a=data?.settings;
  if(!Number.isSafeInteger(data?.revision) || data.revision<0 || !a ||
    !designs.includes(a.design) || !seasons.includes(a.season) || !effects.includes(a.effect) ||
    ![1,2,3].includes(a.density) || typeof a.holiday!=='boolean' || typeof a.music!=='boolean' ||
    typeof a.sounds!=='boolean' || (a.holiday && a.season!=='winter') || (a.music && a.season==='none')) {
    throw new Error('invalid-settings');
  }
  return data;
}
export function scene(a:Appearance) {
  if(a.season==='winter') return a.holiday?'winter':'park';
  if(a.season!=='none') return a.season;
  return (a.design==='liquid'||a.design==='atlas')?'scales':a.design==='crystal'?'globe':null;
}
export function appearanceAttrs(a: Appearance) {
  return {
    'data-oz-design': a.design==='original'?undefined:a.design,
    'data-oz-season': a.season==='none'?undefined:a.season,
    'data-oz-holiday': a.holiday?'true':undefined,
  };
}
