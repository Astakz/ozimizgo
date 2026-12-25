import { registryHandler } from './handler.ts';

Deno.serve(
  registryHandler({
    projectUrl: Deno.env.get('SUPABASE_URL')!,
    anonKey: Deno.env.get('SUPABASE_ANON_KEY')!,
    registryKey: Deno.env.get('EGOV_API_KEY'),
  }),
);
