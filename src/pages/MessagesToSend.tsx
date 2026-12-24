import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Msg = { id: string; full_name: string | null; class_name: string | null; to_phone: string; channel: string; kind: string; body: string; created_at: string }
const KIND: Record<string, string> = { absence: 'Absence or lateness', absence_streak: 'Three days absent', results: 'Results ready', day_summary: 'Day summary' }
const digits = (p: string) => p.replace(/[^0-9]/g, '')
const OVERDUE_HOURS = 3   // a message older than this is flagged in red

// Office: send each queued parent message from the school phone, one tap each, then mark it sent.
export default function MessagesToSend() {
  const [rows, setRows] = useState<Msg[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState('')

  async function load() {
    setLoading(true); setErr('')
    const { data, error } = await supabase.rpc('outbox_pending', { p_limit: 100 })
    if (error) setErr(error.message)
    setRows((data ?? []) as Msg[]); setLoading(false)
  }
  useEffect(() => { void load() }, [])

  async function done(id: string) {
    const { error } = await supabase.rpc('outbox_mark_sent', { p_id: id })
    if (error) return setErr(error.message)
    setRows(r => r.filter(x => x.id !== id))
  }
  async function copy(m: Msg) {
    try { await navigator.clipboard.writeText(m.body); setCopied(m.id); setTimeout(() => setCopied(''), 2000) } catch { /* ignore */ }
  }

  const overdue = rows.filter(r => Date.now() - new Date(r.created_at).getTime() > OVERDUE_HOURS * 3600000).length
  return (
    <div className="card">
      <h2>Messages to send</h2>
      <p style={{ maxWidth: 680 }}>Parents who agreed to alerts are listed here. Tap <b>WhatsApp</b>, check the message in WhatsApp and send it, then come back and tap <b>Mark as sent</b>. Use the school phone, and never send these from a personal number.</p>
      <button onClick={load} disabled={loading}>{loading ? 'Loading...' : 'Refresh'}</button>
      {err && <p className="err">{err}</p>}
      {!loading && !err && rows.length === 0 && <p>No messages are waiting.</p>}
      {rows.length > 0 && <p><b>{rows.length}</b> waiting{overdue > 0 && <span style={{ color: '#c0392b' }}>, <b>{overdue}</b> overdue. Send the oldest first.</span>}</p>}
      {rows.map(m => (
        <div key={m.id} style={{ borderTop: '1px solid #e3e6ec', padding: '12px 0' }}>
          <b>{m.full_name ?? 'Pupil'}</b>{m.class_name ? ` (${m.class_name})` : ''} · <small>{KIND[m.kind] ?? m.kind} · {new Date(m.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</small>{Date.now() - new Date(m.created_at).getTime() > OVERDUE_HOURS * 3600000 && <b style={{ color: '#c0392b' }}> · OVERDUE</b>}
          <p style={{ margin: '6px 0' }}>{m.body}</p>
          <small>To: {m.to_phone}{m.channel === 'sms' ? ' (parent chose SMS)' : ''}</small><br />
          <a href={`https://wa.me/${digits(m.to_phone)}?text=${encodeURIComponent(m.body)}`} target="_blank" rel="noopener noreferrer"><button className="primary">WhatsApp</button></a>{' '}
          <a href={`sms:${m.to_phone}?body=${encodeURIComponent(m.body)}`}><button>SMS</button></a>{' '}
          <button onClick={() => copy(m)}>{copied === m.id ? 'Copied' : 'Copy text'}</button>{' '}
          <button onClick={() => done(m.id)}>Mark as sent</button>
        </div>
      ))}
    </div>
  )
}