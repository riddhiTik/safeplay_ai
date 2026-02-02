// Supabase Edge Function: Get toxic messages for anonymous user (FingerprintJS visitor_id).
// POST body: { visitor_id: string } or GET ?visitor_id=xxx
// Returns messages where visitor_id = xxx, ordered by created_at desc.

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
  if (req.method !== 'GET' && req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    let visitorId = ''
    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}))
      visitorId = typeof body.visitor_id === 'string' ? body.visitor_id.trim() : ''
    } else {
      const url = new URL(req.url)
      visitorId = (url.searchParams.get('visitor_id') || '').trim()
    }
    if (!visitorId || visitorId.length > VISITOR_ID_MAX_LEN || !VISITOR_ID_VALID.test(visitorId)) {
      return new Response(JSON.stringify({ error: 'Invalid visitor_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, serviceKey)

    const { data, error } = await supabase
      .from('toxic_messages')
      .select('*')
      .eq('visitor_id', visitorId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('anonymous-get-toxic-messages error:', error)
      return new Response(JSON.stringify({ error: error.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true, data: data || [] }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('anonymous-get-toxic-messages:', e)
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
