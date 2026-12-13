import { createClient } from "@supabase/supabase-js";

export function supabaseServer(useSecret = false) {
  const url = process.env.SUPABASE_URL;
  const key = useSecret ? process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY : process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase server environment variables are missing.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
}

export async function verifyHostedAccount(email: string, password: string, authUserId: string) {
  const provider = supabaseServer();
  const { data, error } = await provider.auth.signInWithPassword({ email, password });
  if (data.session) await provider.auth.signOut({ scope: "local" }).catch(() => undefined);
  return !error && data.user?.id === authUserId;
}
