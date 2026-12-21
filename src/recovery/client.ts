import { createClient } from '@supabase/supabase-js';
import { recoveryFlow } from './actions';
import { takeRecoveryLink } from './entry';

export function beginRecovery() {
  const client = createClient(
    import.meta.env.VITE_SUPABASE_URL,
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        storageKey: 'ozimizgo-password-recovery',
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
  return recoveryFlow(client.auth, takeRecoveryLink());
}
