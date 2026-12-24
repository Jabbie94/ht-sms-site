import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

// A parent gives their own number and agrees to receive messages about their linked children.
export default function MyAlerts() {
  const [phone, setPhone] = useState(''); const [channel, setChannel] = useState<'whatsapp' | 'sms'>('whatsapp')
  const [agree, setAgree] = useState(false); const [active, setActive] = useState(false)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [ready, setReady] = useState(false)

  async function load() {
    const { data, error } = await supabase.rpc('my_alert_contact')
    if (error) { setMsg('This screen is not ready yet. The school needs to finish an update.'); setReady(true); return }
    const row = Array.isArray(data) ? data[0] : data
    if (row) { setPhone(row.phone ?? ''); setChannel(row.channel === 'sms' ? 'sms' : 'whatsapp'); setActive(!!row.agreed); setAgree(!!row.agreed) }
    setReady(true)
  }
  useEffect(() => { load() }, [])

  async function save(stop = false) {
    setBusy(true); setMsg('')
    if (!stop && !agree) { setBusy(false); return setMsg('Tick the box to agree to receive messages.') }
    const { error } = await supabase.rpc('set_my_alert_contact', { p_phone: phone, p_channel: channel, p_agree: !stop })
    setBusy(false)
    if (error) return setMsg(error.message)
    setMsg(stop ? 'Messages stopped. You will still see alerts inside the app.' : 'Saved. You will now receive messages about your children on this number.')
    if (stop) setAgree(false)
    load()
  }

  if (!ready) return <div className="card"><p>Loading...</p></div>
  return (<div className="card"><h2>Messages to my phone</h2>
    <p>The school can send a message to your phone the moment your child is marked absent or late, when a lesson is missed, and when results are published.
      This applies to every child linked to your account.</p>
    <p><b>Status:</b> {active ? `On, by ${channel === 'sms' ? 'SMS' : 'WhatsApp'} to ${phone}` : 'Off'}</p>
    <label>Phone number<br /><input value={phone} placeholder="076 123456" onChange={e => setPhone(e.target.value)} /></label>
    <p>I prefer to receive messages by:<br />
      <label><input type="radio" checked={channel === 'whatsapp'} onChange={() => setChannel('whatsapp')} /> WhatsApp (recommended)</label>{' '}
      <label><input type="radio" checked={channel === 'sms'} onChange={() => setChannel('sms')} /> SMS</label></p>
    <p><label><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /> I agree that Hill Top may send messages about my children to this number. I can stop at any time.</label></p>
    {msg && <p>{msg}</p>}
    <button className="primary" disabled={busy} onClick={() => save(false)}>{busy ? 'Saving...' : 'Save'}</button>{' '}
    {active && <button disabled={busy} onClick={() => save(true)}>Stop messages</button>}
  </div>)
}