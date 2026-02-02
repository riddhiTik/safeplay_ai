// Supabase Edge Function: Save toxic message for anonymous user (FingerprintJS visitor_id).
// POST body: { visitor_id: string, game_name?, message_text?, full_message?, detected_word?, detected_category?, url?, username? }
// No auth required. visitor_id must be a non-empty string (FingerprintJS hash).

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}

const VISITOR_ID_MAX_LEN = 200
const VISITOR_ID_VALID = /^[a-zA-Z0-9._-]+$/

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const visitorId = typeof body.visitor_id === 'string' ? body.visitor_id.trim() : ''
    if (!visitorId || visitorId.length > VISITOR_ID_MAX_LEN || !VISITOR_ID_VALID.test(visitorId)) {
      return new Response(JSON.stringify({ error: 'Invalid visitor_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, serviceKey)

    const row = {
      visitor_id: visitorId,
      user_id: null,
      game_name: body.game_name || 'Unknown',
      username: body.username || null,
      message_text: body.message_text || body.message_content || '',
      full_message: body.full_message || body.message_text || body.message_content || '',
      detected_word: body.detected_word || null,
      detected_category: body.detected_category || body.detection_method || null,
      url: body.url || body.source_url || null,
    }

    const { data, error } = await supabase
      .from('toxic_messages')
      .insert(row)
      .select('id, created_at')
      .single()

    if (error) {
      console.error('anonymous-save-toxic-message error:', error)
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true, id: data?.id, created_at: data?.created_at }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('anonymous-save-toxic-message:', e)
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
