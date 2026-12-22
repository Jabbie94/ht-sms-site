// @ts-nocheck
// Supabase Edge Function: supabase/functions/send-alerts/index.ts
// Sends the queued guardian messages through Twilio: WhatsApp (approved templates) or SMS.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const env = (k: string) => Deno.env.get(k) ?? ''
const SID = env('TWILIO_ACCOUNT_SID'), TOKEN = env('TWILIO_AUTH_TOKEN')
const WA_FROM = env('TWILIO_WHATSAPP_FROM')           // for example whatsapp:+232XXXXXXXX (or the sandbox number while testing)
const SMS_FROM = env('TWILIO_SMS_SENDER') || 'HillTopSch'   // alphanumeric sender name, 11 characters at most
const TEMPLATES: Record<string, string> = {            // Twilio Content SIDs of the approved WhatsApp templates
  absence: env('TWILIO_TEMPLATE_ABSENCE'),
  day_summary: env('TWILIO_TEMPLATE_SUMMARY'),
}
const SECRET = env('WEBHOOK_SECRET')
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'))

async function twilio(form: Record<string, string>): Promise<string> {
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${SID}/Messages.json`, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + btoa(`${SID}:${TOKEN}`), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j.message ?? `Twilio error ${r.status}`)
  return j.sid as string
}

async function sendOne(m: any): Promise<string> {
  if (m.channel === 'sms') return twilio({ From: SMS_FROM, To: m.to_phone, Body: m.body })
  const content = m.template ? TEMPLATES[m.template] : ''
  if (content) {
    const vars: Record<string, string> = {}
    ;(m.vars as string[]).forEach((v, i) => (vars[String(i + 1)] = String(v)))
    return twilio({ From: WA_FROM, To: `whatsapp:${m.to_phone}`, ContentSid: content, ContentVariables: JSON.stringify(vars) })
  }
  // No approved template configured: free text works only inside WhatsApp's 24-hour window or in the sandbox
  return twilio({ From: WA_FROM, To: `whatsapp:${m.to_phone}`, Body: m.body })
}

Deno.serve(async (req: Request) => {
  if (!SECRET || req.headers.get('x-webhook-secret') !== SECRET) return new Response('Unauthorized', { status: 401 })
  const { data: rows, error } = await db.rpc('claim_outbox', { p_limit: 50 })
  if (error) return new Response(error.message, { status: 500 })
  let sent = 0, failed = 0
  for (const m of rows ?? []) {
    try {
      const id = await sendOne(m)
      await db.from('message_outbox').update({ status: 'sent', provider_id: id, sent_at: new Date().toISOString(), error: null }).eq('id', m.id)
      sent++
    } catch (e) {
      // Try again later up to 3 times, then keep the row as failed so the office can see it
      await db.from('message_outbox').update({ status: m.attempts >= 3 ? 'failed' : 'pending', error: String((e as Error).message).slice(0, 300) }).eq('id', m.id)
      failed++
    }
  }
  return new Response(JSON.stringify({ sent, failed }), { headers: { 'Content-Type': 'application/json' } })
})