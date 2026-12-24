import { useMemo, useState } from 'react'
import { supabase } from '../supabase'

const CLASSES = ['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3']
const DONE = '__completed'

type Row = { student_id: string; full_name: string; reg_no: string; admitted: number | null; class_name: string; stream: string | null; year_avg: number | null; results_count: number; outcome: string; suggested_class: string }

// Registers continuing pupils for a new academic year. They keep their original registration number, so no new application is needed.
export default function ContinuingPupils() {
  const [year, setYear] = useState(new Date().getFullYear() + 1)
  const [rows, setRows] = useState<Row[]>([])
  const [pick, setPick] = useState<Set<string>>(new Set())
  const [cls, setCls] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState('')
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [loaded, setLoaded] = useState(false)

  async function load() {
    setBusy(true); setMsg('')
    const { data, error } = await supabase.rpc('continuing_preview', { p_year: year })
    setBusy(false)
    if (error) { setMsg(error.message.includes('does not exist') ? 'This screen is not ready yet. The school needs to finish an update.' : error.message); return }
    const list = (data ?? []) as Row[]
    setRows(list); setLoaded(true)
    setPick(new Set(list.filter(r => r.outcome !== 'manual').map(r => r.student_id)))
    setCls(Object.fromEntries(list.map(r => [r.student_id, r.outcome === 'completed' ? DONE : r.suggested_class])))
  }

  const shown = useMemo(() => rows.filter(r => !filter || r.class_name === filter), [rows, filter])
  const classesNow = useMemo(() => Array.from(new Set(rows.map(r => r.class_name))).sort(), [rows])
  const toggle = (id: string) => setPick(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function save() {
    const chosen = rows.filter(r => pick.has(r.student_id))
    if (!chosen.length) { setMsg('Tick at least one pupil.'); return }
    if (!confirm(`Register ${chosen.length} pupils for ${year}? Their classes will be changed to the new classes.`)) return
    const items = chosen.map(r => {
      const c = cls[r.student_id]
      const outcome = c === DONE ? 'completed' : r.year_avg == null ? 'manual' : c === r.class_name ? 'repeated' : 'promoted'
      return { student_id: r.student_id, class_name: c === DONE ? null : c, outcome }
    })
    setBusy(true); setMsg('')
    const { data, error } = await supabase.rpc('register_continuing', { p_year: year, p_items: items })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    setMsg(`Registered ${data} pupils for ${year}.`); load()
  }

  return (<div className="card">
    <h2>Continuing pupils</h2>
    <p className="muted">Pupils already in the school do not apply again. They keep their registration number, which shows the year they were admitted. Choose the new year, load the pupils, check each suggested class, and register them. Suggestions follow last year's published results: an average of 50 or more is promoted, and below 50 repeats. JSS 3 goes to SSS 1. Pupils with no published results need you to choose their class.</p>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <label>Register for year <input type="number" style={{ width: 90 }} value={year} onChange={e => { setYear(+e.target.value); setLoaded(false) }} /></label>
      <button className="primary" disabled={busy} onClick={load}>{busy ? 'Please wait...' : 'Load pupils'}</button>
      {loaded && <select value={filter} onChange={e => setFilter(e.target.value)}><option value="">All classes</option>{classesNow.map(c => <option key={c}>{c}</option>)}</select>}
    </div>
    {msg && <p className="muted" style={{ marginTop: 8 }}>{msg}</p>}
    {loaded && rows.length === 0 && <p className="muted">Every continuing pupil is already registered for {year}.</p>}
    {shown.length > 0 && (<>
      <div style={{ margin: '10px 0' }}>
        <button onClick={() => setPick(new Set(rows.map(r => r.student_id)))}>Tick all</button>{' '}
        <button onClick={() => setPick(new Set())}>Untick all</button>{' '}
        <button className="primary" disabled={busy} onClick={save}>Register ticked ({pick.size})</button>
      </div>
      <div style={{ overflowX: 'auto' }}><table><thead><tr><th></th><th>Pupil</th><th>Reg no</th><th>Admitted</th><th>Class now</th><th>Last year average</th><th>New class for {year}</th></tr></thead><tbody>
        {shown.map(r => (<tr key={r.student_id} style={r.outcome === 'manual' ? { background: '#fff4d6' } : undefined}>
          <td><input type="checkbox" checked={pick.has(r.student_id)} onChange={() => toggle(r.student_id)} /></td>
          <td>{r.full_name}</td><td>{r.reg_no}</td><td>{r.admitted ?? ''}</td><td>{r.class_name}</td>
          <td>{r.year_avg == null ? 'No published results' : `${r.year_avg}`}</td>
          <td><select value={cls[r.student_id] ?? r.class_name} onChange={e => setCls(c => ({ ...c, [r.student_id]: e.target.value }))}>
            {Array.from(new Set([...CLASSES, r.class_name, r.suggested_class])).filter(Boolean).map(c => <option key={c} value={c}>{c}</option>)}
            <option value={DONE}>Completed school</option></select></td>
        </tr>))}
      </tbody></table></div></>)}
  </div>)
}