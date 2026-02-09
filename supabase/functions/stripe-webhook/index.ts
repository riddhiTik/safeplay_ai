// Supabase Edge Function: Stripe webhook for subscription events
// Set verify_jwt = false for this function (webhooks use Stripe signature, not JWT)
// Secrets: STRIPE_WEBHOOK_SECRET, STRIPE_SECRET_KEY (for constructEvent)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14?target=deno'

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'stripe-signature, content-type',
      },
    })
  }

  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')
  if (!webhookSecret || !stripeSecret) {
    console.error('STRIPE_WEBHOOK_SECRET or STRIPE_SECRET_KEY not set')
    return new Response(JSON.stringify({ error: 'Webhook not configured' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }

  const signature = req.headers.get('stripe-signature')
  if (!signature) {
    return new Response(JSON.stringify({ error: 'Missing stripe-signature' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  }

  const rawBody = await req.text()
  const stripe = new Stripe(stripeSecret, { apiVersion: '2023-10-16' })
  const cryptoProvider = Stripe.createSubtleCryptoProvider()

  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(
      rawBody,
      signature,
      webhookSecret,
      undefined,
      cryptoProvider
    )
  } catch (err) {
    console.error('Webhook signature verification failed:', err?.message ?? err)
    return new Response(JSON.stringify({ error: 'Invalid signature' }), { status: 400, headers: { 'Content-Type': 'application/json' } })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  try {
    if (event.type === 'checkout.session.completed') {
      const session = event.data.object as Stripe.Checkout.Session
      const userId = (session.client_reference_id || session.metadata?.user_id) as string | null
      const subscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
      const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id

      if (!userId || !subscriptionId) {
        console.error('checkout.session.completed missing user_id or subscription_id', { userId, subscriptionId })
        return new Response(JSON.stringify({ received: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }

      const sub = await stripe.subscriptions.retrieve(subscriptionId)
      const priceId = sub.items.data[0]?.price?.id ?? null
      const periodEnd = sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null
      const planKey = (sub.metadata?.plan_key === 'yearly' ? 'yearly' : 'monthly') as string

      const { error } = await supabase.from('subscriptions').upsert(
        {
          user_id: userId,
          stripe_customer_id: customerId || null,
          stripe_subscription_id: subscriptionId,
          status: sub.status,
          current_period_end: periodEnd,
          stripe_price_id: priceId,
          plan_key: planKey,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      if (error) {
        console.error('subscriptions upsert error:', error)
        throw error
      }
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const sub = event.data.object as Stripe.Subscription
      const priceId = sub.items.data[0]?.price?.id ?? null
      const periodEnd = sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null
      const planKey = (sub.metadata?.plan_key === 'yearly' ? 'yearly' : 'monthly') as string

      const { error } = await supabase.from('subscriptions').update({
        status: sub.status,
        current_period_end: periodEnd,
        stripe_price_id: priceId,
        plan_key: planKey,
        updated_at: new Date().toISOString(),
      }).eq('stripe_subscription_id', sub.id)
      if (error) {
        console.error('subscriptions update error:', error)
        throw error
      }
    }
  } catch (err) {
    console.error('Webhook handler error:', err)
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { 'Content-Type': 'application/json' } })
  }

  return new Response(JSON.stringify({ received: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })
})
