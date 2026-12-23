import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Ev = { id: number; at: string; event: string; detail: any; students: { full_name: string; reg_no: string } | null }

const LABEL: Record<string, string> = {
  account_activated: 'Account activated',
  password_reset: 'Password reset',
  code_issued: 'Code issued',
  code_revoked: 'Code cancelled',
  lockout: 'Locked after wrong attempts',
  login_ok: 'Student signed in',
}
const WARN = new Set(['lockout'])

// Principal and vice principal only (the database enforces this as well).
export default function SecurityLog() {
  const [rows, setRows] = useState<Ev[]>([])
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')

  async function load() {
    setLoading(true); setErr('')
    const { data, error } = await supabase.from('security_events')
      .select('id, at, event, detail, students(full_name, reg_no)')
      .order('at', { ascending: false }).limit(300)
    if (error) setErr(error.message)
    setRows(((data ?? []) as any[]).map(r => ({ ...r, students: Array.isArray(r.students) ? r.students[0] ?? null : r.students })))
    setLoading(false)
  }
  useEffect(() => { void load() }, [])

  const shown = rows.filter(r => filter === 'all' || r.event === filter)
  const lockouts = rows.filter(r => r.event === 'lockout' && Date.now() - new Date(r.at).getTime() < 86400000).length

  return (
    <div className="card">
      <h2>Security log</h2>
      <p>Activations, codes, lockouts and student sign-ins. Only the principal and vice principal can see this page.</p>
      {lockouts > 0 && <p style={{ color: '#b91c1c' }}><b>{lockouts}</b> lockout{lockouts === 1 ? '' : 's'} in the last 24 hours. Repeated lockouts for one pupil can mean someone is guessing their password.</p>}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '12px 0' }}>
        <select value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="all">All events</option>
          {Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button onClick={load} disabled={loading}>{loading ? 'Loading...' : 'Refresh'}</button>
      </div>
      {err && <p className="err">{err}</p>}
      {!loading && !err && shown.length === 0 && <p>No events recorded yet.</p>}
      {shown.length > 0 && (
        <table>
          <thead><tr><th>When</th><th>Event</th><th>Pupil</th><th>Note</th></tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id}>
                <td>{new Date(r.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td style={{ fontWeight: WARN.has(r.event) ? 700 : 400, color: WARN.has(r.event) ? '#b91c1c' : undefined }}>{LABEL[r.event] ?? r.event}</td>
                <td>{r.students ? `${r.students.full_name} (${r.students.reg_no})` : 'Not linked'}</td>
                <td><small>{r.detail?.kind ? `${r.detail.kind} code` : r.detail?.during ? `during ${r.detail.during}` : ''}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}