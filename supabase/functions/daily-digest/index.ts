// Supabase Edge Function: Daily Digest Email
// Sends a daily summary of toxic messages to parents.
//
// Who gets the email?
// - The cron/edge function does NOT know "logged in" (it runs on the server).
// - Toxic messages are only SAVED to the DB (with user_id) when the user is
//   logged in in the extension (background checks safeplayai_auth_token).
// - This function queries yesterday's toxic_messages, groups by user_id,
//   and sends one digest per user who has at least one message. So only users
//   who were logged in AND had toxic messages saved yesterday get the email.
// - It does NOT send to "all users in auth" — only to user_ids that appear
//   in yesterday's toxic_messages.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || ''
const FROM_EMAIL = Deno.env.get('FROM_EMAIL') || 'noreply@safeplayai.com'

interface ToxicMessage {
  id: string
  game_name: string
  message_text: string
  username: string
  detected_word: string
  detected_category: string
  url: string
  created_at: string
  user_id: string
}

serve(async (req) => {
  try {
    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get yesterday's date range
    const today = new Date()
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    yesterday.setHours(0, 0, 0, 0)
    
    const yesterdayEnd = new Date(yesterday)
    yesterdayEnd.setHours(23, 59, 59, 999)

    // Get all users who have toxic messages
    const { data: messages, error: messagesError } = await supabase
      .from('toxic_messages')
      .select('*, user_id')
      .gte('created_at', yesterday.toISOString())
      .lte('created_at', yesterdayEnd.toISOString())
      .order('created_at', { ascending: false })

    if (messagesError) {
      throw new Error(`Error fetching messages: ${messagesError.message}`)
    }

    if (!messages || messages.length === 0) {
      console.log('No toxic messages found for yesterday')
      return new Response(JSON.stringify({ message: 'No messages to send' }), {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      })
    }

    // Group messages by user_id
    const messagesByUser = new Map<string, ToxicMessage[]>()
    messages.forEach((msg: any) => {
      if (msg.user_id) {
        if (!messagesByUser.has(msg.user_id)) {
          messagesByUser.set(msg.user_id, [])
        }
        messagesByUser.get(msg.user_id)!.push(msg)
      }
    })

    // Get user emails from auth.users
    const emailPromises = Array.from(messagesByUser.keys()).map(async (userId) => {
      const { data: user, error } = await supabase.auth.admin.getUserById(userId)
      if (error || !user) {
        console.error(`Error fetching user ${userId}:`, error)
        return null
      }
      return { userId, email: user.user.email }
    })

    const userEmails = (await Promise.all(emailPromises)).filter(Boolean) as Array<{ userId: string; email: string }>

    // Send email to each user
    const emailResults = await Promise.allSettled(
      userEmails.map(async ({ userId, email }) => {
        const userMessages = messagesByUser.get(userId) || []
        
        // Group by game
        const byGame = new Map<string, number>()
        userMessages.forEach(msg => {
          const game = msg.game_name || 'Unknown'
          byGame.set(game, (byGame.get(game) || 0) + 1)
        })

        // Create email HTML
        const gameList = Array.from(byGame.entries())
          .map(([game, count]) => `<li><strong>${escapeHtml(stripHtml(game))}</strong>: ${count} toxic message(s)</li>`)
          .join('')

        const messagesList = userMessages.slice(0, 10) // Show top 10
          .map(msg => `
            <tr>
              <td style="padding: 8px; border-bottom: 1px solid #eee;">${escapeHtml(stripHtml(msg.game_name || 'Unknown'))}</td>
              <td style="padding: 8px; border-bottom: 1px solid #eee;">${escapeHtml(stripHtml((msg.message_text || '').substring(0, 50)))}...</td>
              <td style="padding: 8px; border-bottom: 1px solid #eee;">${escapeHtml(stripHtml(msg.detected_word || 'N/A'))}</td>
              <td style="padding: 8px; border-bottom: 1px solid #eee;">${new Date(msg.created_at).toLocaleTimeString()}</td>
            </tr>
          `)
          .join('')

        const emailHtml = `
          <!DOCTYPE html>
          <html>
          <head>
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
              .container { max-width: 600px; margin: 0 auto; padding: 20px; }
              .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 8px 8px 0 0; }
              .content { background: #f9f9f9; padding: 20px; border-radius: 0 0 8px 8px; }
              .stat { background: white; padding: 15px; margin: 10px 0; border-radius: 4px; }
              table { width: 100%; border-collapse: collapse; background: white; margin-top: 15px; }
              th { background: #667eea; color: white; padding: 10px; text-align: left; }
            </style>
          </head>
          <body>
            <div class="container">
              <div class="header">
                <h1>🛡️ SafePlayAI Daily Report</h1>
                <p>Your child's online safety summary for ${yesterday.toLocaleDateString()}</p>
              </div>
              <div class="content">
                <div class="stat">
                  <h2>📊 Summary</h2>
                  <p><strong>Total Toxic Messages:</strong> ${userMessages.length}</p>
                  <p><strong>Games Monitored:</strong> ${byGame.size}</p>
                </div>
                <div class="stat">
                  <h3>Messages by Game:</h3>
                  <ul>${gameList}</ul>
                </div>
                <div class="stat">
                  <h3>Recent Messages:</h3>
                  <table>
                    <thead>
                      <tr>
                        <th>Game</th>
                        <th>Message</th>
                        <th>Detected</th>
                        <th>Time</th>
                      </tr>
                    </thead>
                    <tbody>${messagesList}</tbody>
                  </table>
                  ${userMessages.length > 10 ? `<p style="margin-top: 10px;"><em>...and ${userMessages.length - 10} more messages. View all in your dashboard.</em></p>` : ''}
                </div>
                <p style="margin-top: 20px;">
                  <a href="https://rfckejeoneliaxzsoffp.supabase.co" style="background: #667eea; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px; display: inline-block;">View Full Dashboard</a>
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
            to: email,
            subject: `SafePlayAI Daily Report - ${yesterday.toLocaleDateString()}`,
            html: emailHtml,
          }),
        })

        if (!emailResponse.ok) {
          const error = await emailResponse.text()
          throw new Error(`Failed to send email: ${error}`)
        }

        return { userId, email, success: true }
      })
    )

    const results = emailResults.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value
      } else {
        console.error(`Failed to send email to user ${userEmails[index]?.userId}:`, result.reason)
        return { userId: userEmails[index]?.userId, email: userEmails[index]?.email, success: false, error: result.reason }
      }
    })

    return new Response(
      JSON.stringify({
        message: 'Daily digest emails sent',
        sent: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length,
        results,
      }),
      {
        headers: { 'Content-Type': 'application/json' },
        status: 200,
      }
    )
  } catch (error) {
    console.error('Error in daily-digest function:', error)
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
