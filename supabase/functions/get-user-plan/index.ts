// Return current user's plan and usage. Requires Authorization: Bearer <jwt>.
// Set verify_jwt = false for this function (gateway); we validate the JWT inside via getUser().
import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const authHeader = req.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Missing or invalid Authorization header' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })
    const adminClient = createClient(supabaseUrl, supabaseServiceKey)

    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', '').trim())
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized', detail: authError?.message }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const { data: sub } = await adminClient
      .from('subscriptions')
      .select('plan_key, status, current_period_end')
      .eq('user_id', user.id)
      .maybeSingle()

    let planKey = 'basic'
    const now = new Date()
    const isActivePaid = sub?.status === 'active' && sub?.current_period_end && new Date(sub.current_period_end) > now
    if (isActivePaid && (sub.plan_key === 'monthly' || sub.plan_key === 'yearly')) {
      planKey = sub.plan_key
    }

    const { data: plan } = await adminClient
      .from('subscription_plans')
      .select('plan_key, messages_per_month, full_dashboard, email_report, control_toxicity')
      .eq('plan_key', planKey)
      .single()

    const messagesPerMonth = plan?.messages_per_month ?? 10
    let messagesUsedThisMonth: number | null = null
    if (messagesPerMonth >= 0) {
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
      const { count } = await adminClient
        .from('toxic_messages')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .gte('created_at', startOfMonth)
      messagesUsedThisMonth = count ?? 0
    }

    return new Response(JSON.stringify({
      plan_key: planKey,
      messages_per_month: messagesPerMonth,
      messages_used_this_month: messagesUsedThisMonth,
      full_dashboard: plan?.full_dashboard ?? false,
      email_report: plan?.email_report ?? false,
      control_toxicity: plan?.control_toxicity ?? false,
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    console.error('get-user-plan:', e)
    return new Response(JSON.stringify({ error: String(e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
