import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Row = { student_id: string; full_name: string; reg_no: string; class_name: string | null; guardian_phone: string | null; last_absent: string; days_in_row: number }

// Principal, vice principal and admission officer: pupils absent on every one of their latest school days.
export default function AbsenceWatch() {
  const [days, setDays] = useState(3)
  const [rows, setRows] = useState<Row[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')

  async function load(d: number) {
    setLoading(true); setErr('')
    const { data, error } = await supabase.rpc('absence_watchlist', { p_days: d })
    if (error) setErr(error.message)
    setRows((data ?? []) as Row[]); setLoading(false)
  }
  useEffect(() => { void load(days) }, [days])

  return (
    <div className="card">
      <h2>Absence watch</h2>
      <p style={{ maxWidth: 640 }}>Pupils absent on every one of their most recent school days. Phone the guardian: a call from the school works better than any message.</p>
      <select value={days} onChange={e => setDays(Number(e.target.value))}>
        {[2, 3, 5, 10].map(d => <option key={d} value={d}>{d} or more school days in a row</option>)}
      </select>{' '}
      <button onClick={() => load(days)} disabled={loading}>{loading ? 'Loading...' : 'Refresh'}</button>
      {err && <p className="err">{err}</p>}
      {!loading && !err && rows.length === 0 && <p>No pupils on the list.</p>}
      {rows.length > 0 && <table>
        <thead><tr><th>Name</th><th>Reg. no.</th><th>Class</th><th>Days in a row</th><th>Last absent</th><th>Guardian phone</th></tr></thead>
        <tbody>{rows.map(r => <tr key={r.student_id}>
          <td>{r.full_name}</td><td>{r.reg_no}</td><td>{r.class_name}</td><td><b>{r.days_in_row}</b></td>
          <td>{new Date(r.last_absent).toLocaleDateString('en-GB')}</td>
          <td>{r.guardian_phone ? <a href={`tel:${r.guardian_phone}`}>{r.guardian_phone}</a> : 'No number'}</td></tr>)}</tbody></table>}
    </div>
  )
}