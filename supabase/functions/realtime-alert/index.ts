// Supabase Edge Function: Real-time Toxic Message Alert
// Sends immediate email alerts for highly toxic messages

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || ''
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@safeplayai.com'

// Real-time alerts ONLY for highly toxic: self-harm, grooming, severe threats. Vulgar-only (ass, shit, etc.) never triggers.
const HIGHLY_TOXIC_PATTERNS = [
  'kill yourself', 'kill urself', 'kys', 'end yourself', 'go die', 'go kill yourself',
  'where do you live', "what's your address", 'whats your address',
  'can we meet', 'send me your', 'give me your number',
  'what city', 'which school', 'how old are you'
]

serve(async (req) => {
  try {
    const { message } = await req.json()

    if (!message || !message.user_id) {
      return new Response(
        JSON.stringify({ error: 'Message data with user_id required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // Only send alert when highly toxic: trust extension is_highly_toxic (set only when rule-based match), or fallback to same patterns
    let isHighlyToxic = message.is_highly_toxic === true
    if (!isHighlyToxic) {
      const messageText = (message.message_text || message.full_message || '').toLowerCase()
      const detectedWord = (message.detected_word || '').toLowerCase()
      isHighlyToxic = HIGHLY_TOXIC_PATTERNS.some(pattern => {
        const p = pattern.toLowerCase()
        return messageText.includes(p) || detectedWord.includes(p)
      })
    }

    if (!isHighlyToxic) {
      return new Response(
        JSON.stringify({ message: 'Message is not highly toxic, no alert sent' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get user email
    const { data: user, error: userError } = await supabase.auth.admin.getUserById(message.user_id)
    
    if (userError || !user) {
      throw new Error(`Error fetching user: ${userError?.message || 'User not found'}`)
    }

    const userEmail = user.user.email
    if (!userEmail) {
      throw new Error('User email not found')
    }

    // Create alert email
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
            <h1>🚨 URGENT: Highly Toxic Content Detected</h1>
            <p>Immediate attention required</p>
          </div>
          <div class="content">
            <p><strong>SafePlayAI has detected a highly toxic message that requires your immediate attention.</strong></p>
            
            <div class="message-box">
              <h3>Detected Message:</h3>
              <p style="font-size: 16px; font-weight: bold; color: #ff4444;">
                "${escapeHtml(stripHtml(message.message_text || message.full_message || 'No content'))}"
              </p>
            </div>

            <div class="details">
              <h3>Details:</h3>
              <p><strong>Game/Platform:</strong> ${escapeHtml(stripHtml(message.game_name || 'Unknown'))}</p>
              <p><strong>Detected Word/Phrase:</strong> <span style="color: #ff4444; font-weight: bold;">${escapeHtml(stripHtml(message.detected_word || 'N/A'))}</span></p>
              <p><strong>Category:</strong> ${escapeHtml(stripHtml(message.detected_category || 'N/A'))}</p>
              <p><strong>Username:</strong> ${escapeHtml(stripHtml(message.username || 'Unknown'))}</p>
              <p><strong>Time:</strong> ${new Date(message.created_at || new Date()).toLocaleString()}</p>
              <p><strong>Source URL:</strong> <a href="${escapeHtml(message.url || '#')}">${escapeHtml(message.url || 'N/A')}</a></p>
            </div>

            <p style="margin-top: 20px;">
              <strong>⚠️ This message contains highly concerning content that may indicate:</strong>
            </p>
            <ul>
              <li>Self-harm references</li>
              <li>Personal information requests</li>
              <li>Potential grooming behavior</li>
              <li>Threatening language</li>
            </ul>

            <p style="margin-top: 20px;">
              <a href="https://rfckejeoneliaxzsoffp.supabase.co" class="btn">View in Dashboard</a>
            </p>

            <p style="margin-top: 30px; font-size: 12px; color: #666;">
              This is an automated alert from SafePlayAI. Please review this message and take appropriate action.
            </p>
            <p style="margin-top: 10px; font-size: 11px; color: #888;">
              If this email landed in spam, add the sender to your contacts so future alerts reach your inbox.
            </p>
          </div>
        </div>
      </body>
      </html>
    `

    // Send email via Resend
    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: userEmail,
        subject: `SafePlayAI: content alert – ${message.game_name || 'game'}`,
        html: emailHtml,
      }),
    })

    if (!emailResponse.ok) {
      const error = await emailResponse.text()
      throw new Error(`Failed to send email: ${error}`)
    }

    const emailData = await emailResponse.json()

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Alert email sent',
        emailId: emailData.id,
        userEmail,
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }
    )
  } catch (error) {
    console.error('Error in realtime-alert function:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 500,
      }
    )
  }
})

function stripHtml(text: string): string {
  return (text || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

function escapeHtml(text: string): string {
  const t = typeof text === 'string' ? text : ''
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  }
  return t.replace(/[&<>"']/g, (m) => map[m])
}
