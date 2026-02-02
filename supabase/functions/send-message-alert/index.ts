// Supabase Edge Function: Send email for a single toxic message (triggered from parent dashboard).
// POST with Authorization: Bearer <user_jwt>, body: { message_id: "uuid" }.
// Verifies the message belongs to the user, then sends the same alert email as realtime-alert.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || ''
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@safeplayai.com'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}

function stripHtml(text: string): string {
  return (text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

function escapeHtml(text: string): string {
  const t = typeof text === 'string' ? text : ''
  const map: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;',
  }
  return t.replace(/[&<>"']/g, (m) => map[m])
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
    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing or invalid Authorization' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const body = await req.json().catch(() => ({}))
    const messageId = body.message_id
    if (!messageId || typeof messageId !== 'string') {
      return new Response(JSON.stringify({ error: 'message_id required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabaseUser = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    const { data: { user }, error: authError } = await supabaseUser.auth.getUser(authHeader.replace('Bearer ', '').trim())
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: message, error: msgError } = await supabaseAdmin
      .from('toxic_messages')
      .select('*')
      .eq('id', messageId)
      .eq('user_id', user.id)
      .single()

    if (msgError || !message) {
      return new Response(JSON.stringify({ error: 'Message not found or access denied' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const userEmail = user.email
    if (!userEmail) {
      return new Response(JSON.stringify({ error: 'User email not found' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    if (!RESEND_API_KEY) {
      return new Response(JSON.stringify({ error: 'Email not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const msg = message as Record<string, unknown>
    const messageText = stripHtml(String(msg.message_text || msg.full_message || 'No content'))
    const gameName = stripHtml(String(msg.game_name || 'Unknown'))
    const detectedWord = stripHtml(String(msg.detected_word || 'N/A'))
    const detectedCategory = stripHtml(String(msg.detected_category || 'N/A'))
    const username = stripHtml(String(msg.username || 'Unknown'))
    const sourceUrl = String(msg.url || msg.source_url || '#')
    const createdAt = msg.created_at ? new Date(String(msg.created_at)).toLocaleString() : ''

    const emailHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <style>
          body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .alert { background: #ff4444; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
          .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
          .message-box { background: white; padding: 15px; margin: 15px 0; border-left: 4px solid #ff4444; border-radius: 4px; }
          .details { background: white; padding: 15px; margin: 10px 0; border-radius: 4px; }
          .btn { background: #667eea; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; display: inline-block; margin-top: 15px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="alert">
            <h1>SafePlayAI: Content Alert</h1>
            <p>Parent dashboard – message details</p>
          </div>
          <div class="content">
            <p><strong>You requested an email for this toxic message.</strong></p>
            <div class="message-box">
              <h3>Detected Message:</h3>
              <p style="font-size: 16px; font-weight: bold; color: #ff4444;">${escapeHtml(messageText)}</p>
            </div>
            <div class="details">
              <h3>Details:</h3>
              <p><strong>Game/Platform:</strong> ${escapeHtml(gameName)}</p>
              <p><strong>Detected Word/Phrase:</strong> <span style="color: #ff4444; font-weight: bold;">${escapeHtml(detectedWord)}</span></p>
              <p><strong>Category:</strong> ${escapeHtml(detectedCategory)}</p>
              <p><strong>Username:</strong> ${escapeHtml(username)}</p>
              <p><strong>Time:</strong> ${createdAt}</p>
              <p><strong>Source URL:</strong> <a href="${escapeHtml(sourceUrl)}">${escapeHtml(sourceUrl)}</a></p>
            </div>
            <p style="margin-top: 20px;"><a href="https://rfckejeoneliaxzsoffp.supabase.co" class="btn">View in Dashboard</a></p>
            <p style="margin-top: 30px; font-size: 12px; color: #666;">SafePlayAI – Parent Dashboard</p>
          </div>
        </div>
      </body>
      </html>
    `

    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: userEmail,
        subject: `SafePlayAI: content alert – ${gameName}`,
        html: emailHtml,
      }),
    })

    if (!emailResponse.ok) {
      const err = await emailResponse.text()
      console.error('Resend error:', err)
      return new Response(JSON.stringify({ error: 'Failed to send email' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    return new Response(JSON.stringify({ success: true, message: 'Email sent' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('send-message-alert error:', err)
    return new Response(JSON.stringify({ error: String(err?.message || err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
