// Supabase Edge Function: Stripe checkout success redirect.
// When ext_id is present, returns 302 to chrome-extension://ext_id/stripe-success.html
// so the user sees the extension page directly (like dashboard). No HTML body needed.
// Set verify_jwt = false so Stripe redirect works without auth.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"

serve((req) => {
  let extId: string | null = null;
  try {
    const u = new URL(req.url);
    extId = u.searchParams.get("ext_id");
    if (extId) extId = extId.trim();
    if (!extId) extId = null;
  } catch (_) {}
  if (extId && /^[a-zA-Z0-9]{32}$/.test(extId)) {
    const location = `chrome-extension://${extId}/stripe-success.html`;
    return new Response(null, {
      status: 302,
      headers: {
        Location: location,
        "Cache-Control": "no-store",
      },
    });
  }
  return new Response(
    "<!DOCTYPE html><html><body><p>Payment successful. Open the SafePlayAI extension from your browser toolbar.</p></body></html>",
    {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    }
  );
});
