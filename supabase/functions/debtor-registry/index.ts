import { registryHandler } from './handler.ts';

Deno.serve(registryHandler({
  projectUrl: Deno.env.get('SUPABASE_URL')!,
  anonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
}));
