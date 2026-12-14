import { useEffect, useState } from 'react'
import { supabase, getGrade, Role } from '../supabase'
import { subjectsFor } from '../lib/subjects'

export default function Results({ role, userId }: { role: Role; userId: string }) {
  const [students, setStudents] = useState<any[]>([]); const [subjects, setSubjects] = useState<any[]>([]); const [rows, setRows] = useState<any[]>([]); const [gradeResults, setGradeResults] = useState<Record<string, any>>({});
const [gradingYear, setGradingYear] = useState(2026);
  const [sel, setSel] = useState({ student_id: '', subject_id: '', term: 1, year: new Date().getFullYear(), ca: 0, exam: 0 }); const [msg, setMsg] = useState('')
  const isExamOfficer = role === 'exam_officer'
  const load = async () => {
    const load = async () => {
  const { data: studentData, error: studentError } = await supabase
    .from('students')
    .select('id, full_name, reg_no, class_name, stream')
    .order('class_name')
    .order('full_name')

  if (studentError) {
    setMsg(studentError.message)
    return
  }

  const { data: resultData, error: resultError } = await supabase
    .from('results')
    .select('*, students(full_name), subjects(name)')
    .order('year', { ascending: false })

  if (resultError) {
    setMsg(resultError.message)
    return
  }

  const studentList = studentData ?? []
  const resultList = resultData ?? []

  setStudents(studentList)
  setRows(resultList)

  await loadGrades(resultList, studentList)
}}
  async function loadGrades(resultRows: any[], studentList: any[]) {
  const grades: Record<string, any> = {}

  for (const r of resultRows) {
    const student = studentList.find(s => s.id === r.student_id)

    if (!student) continue

    const level = student.class_name?.trim().toUpperCase().startsWith('JSS')
      ? 'JSS'
      : student.class_name?.trim().toUpperCase().startsWith('SSS')
        ? 'SSS'
        : null

    if (!level) continue

    const total = Number(r.ca) + Number(r.exam)

    const { data, error } = await supabase
      .from('grading_scales')
      .select('grade_code, remark, is_pass')
      .eq('academic_year', r.year)
      .eq('level', level)
      .lte('min_score', total)
      .gte('max_score', total)
      .maybeSingle()

    if (error) {
      console.error('Grade loading error:', error.message)
      continue
    }

    if (data) grades[r.id] = {
      g: data.grade_code,
      r: data.remark,
      isPass: data.is_pass
    }
  }

  setGradeResults(grades)
}
  useEffect(() => { load() }, [])
  async function pickStudent(id: string) {
  const s = students.find(x => x.id === id)

  setSel(prev => ({
    ...prev,
    student_id: id,
    subject_id: ''
  }))

  setSubjects(
    id
      ? await subjectsFor(s?.class_name, s?.stream)
      : []
  )
}
  async function save() {
    if (!sel.student_id || !sel.subject_id) return setMsg('Choose a student and a subject.')
    if (
  sel.ca < 0 || sel.ca > 30 ||
  sel.exam < 0 || sel.exam > 70
) {
  return setMsg('CA must be between 0 and 30. Examination must be between 0 and 70.')
}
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
      <input
  type="number"
  min="0"
  max="30"
  placeholder="CA /30"
  value={sel.ca}
  onChange={e => setSel({ ...sel, ca: Number(e.target.value) })}
/>

<input
  type="number"
  min="0"
  max="70"
  placeholder="Exam /70"
  value={sel.exam}
  onChange={e => setSel({ ...sel, exam: Number(e.target.value) })}
/>
      <button className="primary" onClick={save}>Save draft</button><p>{msg}</p></div>
    <div className="card"><h2>Results</h2><table><thead><tr><th>Student</th><th>Subject</th><th>Term</th><th>Total</th><th>Grade</th><th>Status</th><th></th></tr></thead>
      <tbody>{rows.map(r => { const t = +r.ca + +r.exam; return <tr key={r.id}><td>{r.students?.full_name}</td><td>{r.subjects?.name}</td><td>{r.term}/{r.year}</td>
        <td>{t}</td><td>{gradeResults[r.id]?.g ?? 'Loading...'}</td><td>{r.status}</td>
        <td>{isExamOfficer && r.status === 'draft' && <button onClick={() => setStatus(r.id, 'verified')}>Verify</button>}
            {isExamOfficer && r.status === 'verified' && <button className="primary" onClick={() => setStatus(r.id, 'published')}>Publish</button>}</td></tr> })}</tbody></table></div></>)
}