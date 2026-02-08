// Supabase Edge Function: Save toxic message (anonymous or logged-in). Always runs LLM categorization so detected_category is set.
// Anonymous: POST body must include visitor_id (FingerprintJS hash). Use apikey/anon in Authorization.
// Logged-in: POST with Authorization: Bearer <user_jwt>. visitor_id optional; user_id set from JWT.
// Body: { visitor_id?, game_name?, message_text?, full_message?, detected_word?, detected_category?, url?, username? }
// If GROQ_API_KEY is set, message_text is categorized via LLM; otherwise detected_category = 'Other'.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}

const VISITOR_ID_MAX_LEN = 200
const VISITOR_ID_VALID = /^[a-zA-Z0-9._-]+$/

const CATEGORIES = ['Sexual content', 'Suicidal', 'Drugs', 'Watch for Predator', 'Porn', 'Violence', 'Hate speech', 'Other'] as const

async function categorizeWithLLM(messageText: string, groqApiKey: string): Promise<string | null> {
  const text = (messageText || '').trim().slice(0, 500)
  if (!text) return null
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${groqApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'llama-3.1-8b-instant',
        messages: [
          {
            role: 'system',
            content: `You are a child-safety classifier. Reply with EXACTLY one of these phrases and nothing else: Sexual content, Suicidal, Drugs, Watch for Predator, Porn, Violence, Hate speech, Other. No explanations, no other words. If unsure, reply: Other.`,
          },
          {
            role: 'user',
            content: `Classify this chat message. Reply with only one phrase from the list: Sexual content, Suicidal, Drugs, Watch for Predator, Porn, Violence, Hate speech, Other.\n\nMessage: ${text}`,
          },
        ],
        max_tokens: 15,
        temperature: 0,
      }),
    })
    if (!res.ok) return null
    const data = await res.json().catch(() => null)
    const choice = data?.choices?.[0]?.message?.content
    if (typeof choice !== 'string') return null
    const normalized = (choice.trim().split('\n')[0] || '').trim()
    const exact = CATEGORIES.find((c) => c.toLowerCase() === normalized.toLowerCase())
    if (exact) return exact
    const contained = CATEGORIES.find((c) => normalized.toLowerCase().includes(c.toLowerCase()))
    if (contained) return contained
    return 'Other'
  } catch {
    return null
  }
}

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
    const bodyJwt = typeof body.access_token === 'string' ? body.access_token.trim() : ''

    let userId: string | null = null
    let visitorId: string | null = null

    if (bodyJwt) {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!
      const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${bodyJwt}` } },
      })
      const { data: { user }, error: authError } = await userClient.auth.getUser(bodyJwt)
      if (!authError && user?.id) {
        userId = user.id
        const rawVid = typeof body.visitor_id === 'string' ? body.visitor_id.trim() : ''
        if (rawVid && rawVid.length <= VISITOR_ID_MAX_LEN && VISITOR_ID_VALID.test(rawVid)) {
          visitorId = rawVid
        }
      }
    }

    if (!userId) {
      const rawVid = typeof body.visitor_id === 'string' ? body.visitor_id.trim() : ''
      if (!rawVid || rawVid.length > VISITOR_ID_MAX_LEN || !VISITOR_ID_VALID.test(rawVid)) {
        return new Response(JSON.stringify({ error: 'Invalid visitor_id or missing auth' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
      visitorId = rawVid
    }

    const messageText = (body.message_text || body.message_content || body.full_message || '').trim().slice(0, 500)
    const validCategories = ['Sexual content', 'Suicidal', 'Drugs', 'Watch for Predator', 'Porn', 'Violence', 'Hate speech', 'Other']
    const bodyCategory = typeof body.detected_category === 'string' ? body.detected_category.trim() : ''
    let detectedCategory: string | null = validCategories.includes(bodyCategory) ? bodyCategory : null
    const groqKey = Deno.env.get('GROQ_API_KEY')
    if (messageText && !detectedCategory) {
      if (groqKey) {
        const llmCategory = await categorizeWithLLM(messageText, groqKey)
        detectedCategory = llmCategory || 'Other'
      } else {
        detectedCategory = 'Other'
      }
    }
    if (!detectedCategory) detectedCategory = 'Other'
    console.log('save toxic message', { messageTextLen: messageText.length, detectedCategory })

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, serviceKey)

    const detectedWord = typeof body.detected_word === 'string' ? body.detected_word.trim().slice(0, 200) : null
    const row = {
      visitor_id: visitorId,
      user_id: userId,
      game_name: body.game_name || body.game || 'Unknown',
      username: body.username || null,
      message_text: body.message_text || body.message_content || '',
      full_message: body.full_message || body.message_text || body.message_content || '',
      detected_word: detectedWord,
      detected_category: detectedCategory,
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
