import { useEffect, useState } from 'react'
import { supabase, grade, Role } from '../supabase'
import { subjectsFor } from '../lib/subjects'

export default function Results({ role, userId }: { role: Role; userId: string }) {
  const [students, setStudents] = useState<any[]>([]); const [subjects, setSubjects] = useState<any[]>([]); const [rows, setRows] = useState<any[]>([])
  const [sel, setSel] = useState({ student_id: '', subject_id: '', term: 1, year: new Date().getFullYear(), ca: 0, exam: 0 }); const [msg, setMsg] = useState('')
  const isExamOfficer = role === 'exam_officer'
  const load = async () => {
    setStudents((await supabase.from('students').select('id, full_name, reg_no, class_name').order('class_name').order('full_name')).data ?? [])
    setRows((await supabase.from('results').select('*, students(full_name), subjects(name)').order('year', { ascending: false })).data ?? [])
  }
  useEffect(() => { load() }, [])
  async function pickStudent(id: string) {
    const s = students.find(x => x.id === id)
    setSel({ ...sel, student_id: id, subject_id: '' })
    setSubjects(id ? await subjectsFor(s?.class_name) : [])
  }
  async function save() {
    if (!sel.student_id || !sel.subject_id) return setMsg('Choose a student and a subject.')
    if (sel.ca < 0 || sel.ca > 40 || sel.exam < 0 || sel.exam > 60) return setMsg('Continuous assessment is out of 40 and the exam out of 60.')
    const { error } = await supabase.from('results').upsert({ ...sel, subject_id: +sel.subject_id, entered_by: userId, status: 'draft' }, { onConflict: 'student_id,subject_id,term,year' })
    setMsg(error ? error.message : 'Saved as draft.'); load()
  }
  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from('results').update({ status }).eq('id', id)
    if (error) setMsg(error.message)
    load()
  }
  return (<>
    <div className="card"><h2>Enter marks</h2>
      <select value={sel.student_id} onChange={e => pickStudent(e.target.value)}><option value="">Student</option>{students.map(s => <option key={s.id} value={s.id}>{s.full_name} ({s.class_name ?? 'no class'})</option>)}</select>
      <select value={sel.subject_id} disabled={!sel.student_id} onChange={e => setSel({ ...sel, subject_id: e.target.value })}><option value="">{sel.student_id ? 'Subject' : 'Choose a student first'}</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <select value={sel.term} onChange={e => setSel({ ...sel, term: +e.target.value })}>{[1,2,3].map(t => <option key={t} value={t}>Term {t}</option>)}</select>
      <input type="number" placeholder="CA /40" onChange={e => setSel({ ...sel, ca: +e.target.value })} />
      <input type="number" placeholder="Exam /60" onChange={e => setSel({ ...sel, exam: +e.target.value })} />
      <button className="primary" onClick={save}>Save draft</button><p>{msg}</p></div>
    <div className="card"><h2>Results</h2><table><thead><tr><th>Student</th><th>Subject</th><th>Term</th><th>Total</th><th>Grade</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows.map(r => { const t = +r.ca + +r.exam; return <tr key={r.id}><td>{r.students?.full_name}</td><td>{r.subjects?.name}</td><td>{r.term}/{r.year}</td>
        <td>{t}</td><td>{grade(t).g}</td><td>{r.status}</td>
        <td>{isExamOfficer && r.status === 'draft' && <button onClick={() => setStatus(r.id, 'verified')}>Verify</button>}
            {isExamOfficer && r.status === 'verified' && <button className="primary" onClick={() => setStatus(r.id, 'published')}>Publish</button>}</td></tr> })}</tbody></table></div></>)
}