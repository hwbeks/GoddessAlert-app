import { createClient } from "@supabase/supabase-js";

const supabaseUrl = "https://bcsyjkbhimsvbzufczyu.supabase.co";
// Publieke sleutel (sb_publishable_…), vervangt sinds 2026-12 de oude anon-JWT.
// Mag in de code staan: hij geeft alleen wat RLS en de rechten van anon toestaan.
const supabaseKey = "sb_publishable_SoWFfIB-Fd59I-NR3nm6PQ_SAFUKMiv";

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  }
});
