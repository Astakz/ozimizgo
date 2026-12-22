import { supabase } from '@/integrations/supabase/client';
import { readRevision, type Revision } from './model';

type Call = (name:'oz_appearance'|'oz_apply_appearance', args:Record<string,unknown>) =>
  PromiseLike<{ data:unknown; error:{code:string}|null }>;
const rpc = supabase.rpc.bind(supabase) as unknown as Call;
export const appearanceKey = ['oz-site-appearance'] as const;
export async function readAppearance() {
  const {data,error}=await rpc('oz_appearance',{});
  if(error) throw new Error(error.code);
  return readRevision(data);
}
export async function saveAppearance({revision,settings}:Revision) {
  const {data,error}=await rpc('oz_apply_appearance',{p_revision:revision,p_settings:settings});
  if(error) throw new Error(error.code);
  return readRevision(data);
}
