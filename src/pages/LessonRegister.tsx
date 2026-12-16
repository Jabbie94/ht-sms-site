import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Mark = '' | 'present' | 'late' | 'absent'
const OPTIONS: [Mark, string][] = [['', 'Not marked'], ['present', 'Present'], ['late', 'Late'], ['absent', 'Absent']]

// The teacher marks who attended a lesson. Saving alerts each parent; finishing the lesson alerts them again.
export default function LessonRegister({ lesson, onClose, onFinished }: { lesson: any; onClose: () => void; onFinished: () => void }) {
  const [pupils, setPupils] = useState<any[]>([]); const [marks, setMarks] = useState<Record<string, Mark>>({})
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => {
    (async () => {
      const st = await supabase.from('students').select('id, full_name, reg_no').eq('class_name', lesson.class_name).order('full_name')
      const la = await supabase.from('lesson_attendance').select('student_id, status').eq('lesson_id', lesson.id)
      const m: Record<string, Mark> = {}
      ;(st.data ?? []).forEach((p: any) => (m[p.id] = ''))
      ;(la.data ?? []).forEach((r: any) => (m[r.student_id] = r.status))
      setPupils(st.data ?? []); setMarks(m)
    })()
  }, [lesson.id])
  const count = (k: Mark) => pupils.filter(p => marks[p.id] === k).length
  async function save(): Promise<boolean> {
    const rows = pupils.filter(p => marks[p.id]).map(p => ({ lesson_id: lesson.id, student_id: p.id, status: marks[p.id] }))
    if (!rows.length) { setMsg('Mark at least one pupil.'); return false }
    const { error } = await supabase.from('lesson_attendance').upsert(rows, { onConflict: 'lesson_id,student_id' })
    if (error) { setMsg(error.message); return false }
    setMsg(`Attendance saved. Parents have been alerted (${rows.length} pupil${rows.length === 1 ? '' : 's'}).`); return true
  }
  async function saveClick() { setBusy(true); await save(); setBusy(false) }
  async function finish() {
    const unmarked = pupils.filter(p => !marks[p.id]).length
    const ask = unmarked ? `${unmarked} pupil(s) have no attendance recorded. Finish the lesson and alert all parents anyway?` : 'Finish this lesson and alert the parents?'
    if (!confirm(ask)) return
    setBusy(true)
    if (pupils.some(p => marks[p.id]) && !(await save())) { setBusy(false); return }
    const { error } = await supabase.rpc('finish_lesson', { p_lesson: lesson.id })
    setBusy(false)
    if (error) return setMsg(error.message)
    onFinished()
  }
  return (<div className="card" style={{ border: '2px solid #14213d' }}>
    <h3>Attendance: {lesson.subjects?.name ?? lesson.title} ({lesson.class_name})</h3>
    <button onClick={() => { const m: Record<string, Mark> = { ...marks }; pupils.forEach(p => { if (!m[p.id]) m[p.id] = 'present' }); setMarks(m) }}>Mark unmarked pupils present</button>
    <p>Present {count('present')} · Late {count('late')} · Absent {count('absent')} · Not marked {count('')}</p>
    {pupils.length === 0 && <p>No pupils are recorded in this class.</p>}
    {pupils.length > 0 && <table><thead><tr><th>Reg. no.</th><th>Name</th><th>Attendance</th></tr></thead><tbody>
      {pupils.map(p => <tr key={p.id}><td>{p.reg_no}</td><td>{p.full_name}</td>
        <td><select value={marks[p.id] ?? ''} onChange={e => setMarks({ ...marks, [p.id]: e.target.value as Mark })}>{OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td></tr>)}
    </tbody></table>}
    <div style={{ marginTop: 8 }}><button className="primary" disabled={busy} onClick={saveClick}>Save attendance</button>{' '}
      {lesson.status === 'scheduled' && <button className="primary" disabled={busy} onClick={finish}>Finish lesson and alert parents</button>}{' '}
      <button disabled={busy} onClick={onClose}>Close</button></div>
    <p>{msg}</p></div>)
}
