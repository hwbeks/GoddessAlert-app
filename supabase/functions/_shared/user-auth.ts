// Gedeelde controle voor Edge Functions die de app (ingelogde gebruiker) aanroept.
//
// De gebruiker komt altijd uit het inlogtoken (Authorization: Bearer <access token>),
// nooit uit de body van het verzoek: een userId uit de body is door iedereen te vervalsen.
// Let op: verify_jwt laat ook de publieke anon key door; dit is de echte controle.

import type { SupabaseClient, User } from "https://esm.sh/@supabase/supabase-js@2";

export async function getSessionUser(req: Request, adminClient: SupabaseClient): Promise<User | null> {
  const match = (req.headers.get("authorization") || "").match(/^Bearer\s+(\S+)$/i);
  if (!match) return null;
  const { data, error } = await adminClient.auth.getUser(match[1]);
  if (error || !data?.user) return null;
  return data.user;
}
