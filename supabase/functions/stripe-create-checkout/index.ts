// Supabase Edge Function: Create Stripe Checkout Session for monthly or yearly plan
// Body: { plan_key: 'monthly' | 'yearly', success_url?, cancel_url? }
// Uses subscription_plans.stripe_price_id; fallback: STRIPE_PRICE_ID_MONTHLY

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function formEncode(obj: Record<string, string>): string {
  return Object.entries(obj)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&')
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Missing or invalid Authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    })

    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', '').trim())
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized', detail: authError?.message }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    let body: { plan_key?: string; success_url?: string; cancel_url?: string } = {}
    try {
      body = await req.json().catch(() => ({}))
    } catch (_) {}
    const planKey = (body.plan_key === 'yearly' ? 'yearly' : 'monthly') as 'monthly' | 'yearly'

    const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')
    if (!stripeSecret) {
      return new Response(
        JSON.stringify({ error: 'Stripe not configured (STRIPE_SECRET_KEY)' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const adminClient = createClient(supabaseUrl, supabaseServiceKey)
    const { data: plan } = await adminClient
      .from('subscription_plans')
      .select('stripe_price_id')
      .eq('plan_key', planKey)
      .single()

    let priceId = plan?.stripe_price_id?.trim() || null
    if (!priceId && planKey === 'monthly') {
      priceId = Deno.env.get('STRIPE_PRICE_ID_MONTHLY') || null
    }
    if (!priceId) {
      return new Response(
        JSON.stringify({ error: `No Stripe price configured for ${planKey}. Set in Admin dashboard or STRIPE_PRICE_ID_MONTHLY.` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    let successUrl = Deno.env.get('STRIPE_SUCCESS_URL') || ''
    let cancelUrl = Deno.env.get('STRIPE_CANCEL_URL') || ''
    if (body.success_url) successUrl = body.success_url
    if (body.cancel_url) cancelUrl = body.cancel_url
    if (!successUrl || !cancelUrl) {
      return new Response(
        JSON.stringify({ error: 'success_url and cancel_url required in body or STRIPE_SUCCESS_URL/STRIPE_CANCEL_URL env' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const params: Record<string, string> = {
      mode: 'subscription',
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: user.id,
      'metadata[user_id]': user.id,
      'subscription_data[metadata][user_id]': user.id,
      'subscription_data[metadata][plan_key]': planKey,
    }
    if (user.email) params.customer_email = user.email

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stripeSecret}`,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: formEncode(params),
    })

    const data = await stripeRes.json()
    if (!stripeRes.ok) {
      console.error('Stripe API error:', data)
      return new Response(
        JSON.stringify({ error: data.error?.message ?? 'Stripe request failed' }),
        { status: stripeRes.status >= 400 ? stripeRes.status : 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const url = data.url ?? null
    if (!url) {
      return new Response(
        JSON.stringify({ error: 'No checkout URL in Stripe response' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ url }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    console.error('stripe-create-checkout error:', error)
    return new Response(
      JSON.stringify({ error: error?.message ?? 'Internal error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
