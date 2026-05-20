// Supabase Edge Function: Get toxic messages for anonymous or logged-in user.
// Anonymous: POST body { visitor_id: string } or GET ?visitor_id=xxx → returns rows where visitor_id = xxx.
// Logged-in: POST with Authorization: Bearer <jwt> and optional body { visitor_id } → returns rows where user_id = JWT user OR visitor_id = body.visitor_id (so messages saved with user_id or fallback visitor_id are shown).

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
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabase = createClient(supabaseUrl, serviceKey)

    let userId: string | null = null
    let visitorId = ''

    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}))
      visitorId = typeof body.visitor_id === 'string' ? body.visitor_id.trim() : ''
      const bodyJwt = typeof body.access_token === 'string' ? body.access_token.trim() : ''
      if (bodyJwt) {
        const userClient = createClient(supabaseUrl, anonKey, {
          global: { headers: { Authorization: `Bearer ${bodyJwt}` } },
        })
        const { data: { user }, error: authError } = await userClient.auth.getUser(bodyJwt)
        if (!authError && user?.id) userId = user.id
      }
    } else {
      const url = new URL(req.url)
      visitorId = (url.searchParams.get('visitor_id') || '').trim()
    }

    if (userId) {
      const visitorIdValid = visitorId && visitorId.length <= VISITOR_ID_MAX_LEN && VISITOR_ID_VALID.test(visitorId)
      if (visitorIdValid) {
        const { error: linkErr } = await supabase
          .from('toxic_messages')
          .update({ user_id: userId })
          .eq('visitor_id', visitorId)
          .is('user_id', null)
        if (linkErr) {
          console.error('anonymous-get-toxic-messages link visitor error:', linkErr)
        }
      }
      const { data: dataUser, error: errUser } = await supabase
        .from('toxic_messages')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
      if (errUser) {
        console.error('anonymous-get-toxic-messages (user) error:', errUser)
        return new Response(JSON.stringify({ error: errUser.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      let combined = (dataUser || []) as Record<string, unknown>[]
      if (visitorIdValid) {
        const { data: dataVisitor, error: errVisitor } = await supabase
          .from('toxic_messages')
          .select('*')
          .eq('visitor_id', visitorId)
          .is('user_id', null)
          .order('created_at', { ascending: false })
        if (!errVisitor && dataVisitor?.length) {
          const seen = new Set(combined.map((r) => r.id))
          for (const row of dataVisitor) {
            if (!seen.has((row as Record<string, unknown>).id)) {
              combined.push(row as Record<string, unknown>)
              seen.add((row as Record<string, unknown>).id as string)
            }
          }
          combined.sort((a, b) => new Date((b.created_at as string) || 0).getTime() - new Date((a.created_at as string) || 0).getTime())
        }
      }
      return new Response(JSON.stringify({ success: true, data: combined }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (!visitorId || visitorId.length > VISITOR_ID_MAX_LEN || !VISITOR_ID_VALID.test(visitorId)) {
      return new Response(JSON.stringify({ error: 'Invalid visitor_id' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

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
