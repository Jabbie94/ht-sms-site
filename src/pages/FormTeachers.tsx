import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

// The Principal of a section names one form teacher (and an optional deputy) for each class.
export default function FormTeachers({ canAssign }: { canAssign: boolean }) {
  const [rows, setRows] = useState<any[]>([])
  const [teachers, setTeachers] = useState<{ id: string; full_name: string }[]>([])
  const [pick, setPick] = useState<Record<string, { t: string; d: string }>>({})
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false); const [ready, setReady] = useState(false)

  async function load() {
    const a = await supabase.rpc('form_teacher_list')
    if (a.error) { setMsg('This screen is not ready yet. The school needs to run form_teachers.sql.'); setReady(true); return }
    const b = await supabase.rpc('teachers_for_forms')
    setRows(a.data ?? []); setTeachers(b.data ?? []); setPick({}); setReady(true)
  }
  useEffect(() => { load() }, [])

  const cur = (r: any) => pick[r.class_name] ?? { t: r.teacher_id ?? '', d: r.deputy_id ?? '' }
  const set = (c: string, r: any, v: Partial<{ t: string; d: string }>) => setPick({ ...pick, [c]: { ...cur(r), ...v } })

  async function save(r: any) {
    const p = cur(r)
    if (!p.t) { setMsg('Choose the form teacher first.'); return }
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('assign_form_teacher', { p_class: r.class_name, p_teacher: p.t, p_deputy: p.d || null })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    setMsg(`Saved for ${r.class_name}.`); load()
  }
  async function clear(r: any) {
    if (!window.confirm(`Remove the form teacher of ${r.class_name}?`)) return
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('clear_form_teacher', { p_class: r.class_name })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    setMsg(`Removed for ${r.class_name}.`); load()
  }

  const missing = rows.filter(r => !r.teacher_id).length
  return (<div className="card">
    <h2>Form teachers</h2>
    <p className="muted">Each class has one form teacher. The form teacher calls the morning and afternoon register and rates conduct and skills. The deputy can do the same on days the form teacher is away.</p>
    {msg && <p className="muted">{msg}</p>}
    {ready && rows.length > 0 && <p className="muted">{missing === 0 ? 'Every class has a form teacher.' : `${missing} class(es) still have no form teacher.`}</p>}
    <table><thead><tr><th>Class</th><th>Form teacher</th><th>Deputy (optional)</th><th></th></tr></thead><tbody>
      {rows.map(r => { const p = cur(r); return (<tr key={r.class_name}>
        <td>{r.class_name}</td>
        <td>{canAssign
          ? <select value={p.t} onChange={e => set(r.class_name, r, { t: e.target.value })}><option value="">Choose teacher</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
          : (r.teacher_name ?? <i>not set</i>)}</td>
        <td>{canAssign
          ? <select value={p.d} onChange={e => set(r.class_name, r, { d: e.target.value })}><option value="">None</option>{teachers.filter(t => t.id !== p.t).map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>
          : (r.deputy_name ?? '-')}</td>
        <td>{canAssign && <><button className="primary" disabled={busy} onClick={() => save(r)}>Save</button>{r.teacher_id && <> <button disabled={busy} onClick={() => clear(r)}>Remove</button></>}</>}</td>
      </tr>) })}
    </tbody></table>
  </div>)
}