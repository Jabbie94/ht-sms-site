import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'

// The Principal of a section approves or rejects the subjects teachers say they teach.
export default function TeachingApprovals() {
  const [rows, setRows] = useState<any[]>([])
  const [off, setOff] = useState<Set<string>>(new Set())   // rows the Principal has unticked
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [ready, setReady] = useState(false)

  async function load() {
    const { data, error } = await supabase.rpc('pending_teaching')
    if (error) setMsg('This screen is not ready yet. The school needs to finish an update.')
    setRows(data ?? []); setOff(new Set()); setReady(true)
  }
  useEffect(() => { load() }, [])

  const cards = useMemo(() => {
    const m = new Map<string, { key: string; name: string; email: string; level: string; items: any[] }>()
    for (const r of rows) {
      const k = r.teacher_id + r.level
      if (!m.has(k)) m.set(k, { key: k, name: r.teacher_name, email: r.email, level: r.level, items: [] })
      m.get(k)!.items.push(r)
    }
    return Array.from(m.values())
  }, [rows])

  const toggle = (id: string) => setOff(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function decide(items: any[], approve: boolean) {
    const ids = items.filter(i => !off.has(i.id)).map(i => i.id)
    if (!ids.length) { setMsg('Tick at least one subject.'); return }
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('decide_teaching', { p_ids: ids, p_approve: approve })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    setMsg(approve ? 'Approved.' : 'Rejected.'); load()
  }

  return (<div className="card">
    <h2>Teaching approvals</h2>
    <p className="muted">Teachers choose the subjects they teach. Approve the ones that are correct for your section. Untick any subject you do not agree with, and approve the rest.</p>
    {msg && <p className="muted">{msg}</p>}
    {ready && cards.length === 0 && <p className="muted">No requests are waiting.</p>}
    {cards.map(c => (
      <div key={c.key} style={{ border: '1px solid #ddd', borderRadius: 8, padding: 12, marginTop: 10 }}>
        <div><b>{c.name}</b> <span className="muted">({c.email})</span> wants to teach in <b>{c.level}</b></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px', margin: '8px 0' }}>
          {c.items.map(i => (<label key={i.id}><input type="checkbox" checked={!off.has(i.id)} onChange={() => toggle(i.id)} /> {i.subject_name}</label>))}
        </div>
        <button className="primary" disabled={busy} onClick={() => decide(c.items, true)}>Approve ticked</button>{' '}
        <button disabled={busy} onClick={() => decide(c.items, false)}>Reject ticked</button>
      </div>))}
  </div>)
}