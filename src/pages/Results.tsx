import CorrectionHistory from './CorrectionHistory'
import { useEffect, useState } from 'react'
import ReportSigning from './ReportSigning'
import { supabase, Role } from '../supabase'
import { subjectsFor, levelOf } from '../lib/subjects'
import { myTeaching, onlyMine, Teaching } from '../lib/teaching'

type Student = {
  id: string
  full_name: string
  reg_no: string
  class_name: string | null
  stream: string | null
}

type Subject = {
  id: number
  name: string
}

type GradeResult = {
  g: string
  r: string
  isPass: boolean
}


function getGradeResult(score: number): GradeResult {
  if (score >= 75) {
    return { g: 'A1', r: 'Outstanding performance', isPass: true }
  }
  if (score >= 70) {
    return { g: 'B2', r: 'Excellent performance', isPass: true }
  }
  if (score >= 65) {
    return { g: 'B3', r: 'Very good performance', isPass: true }
  }
  if (score >= 60) {
    return { g: 'C4', r: 'Good performance', isPass: true }
  }
  if (score >= 55) {
    return { g: 'C5', r: 'Satisfactory performance', isPass: true }
  }
  if (score >= 50) {
    return { g: 'C6', r: 'Credit achieved; satisfactory understanding', isPass: true }
  }

  return {
    g: 'F9',
    r: 'Fail; significant improvement required',
    isPass: false
  }
}

export default function Results({
  role,
  userId
}: {
  role: Role
  userId: string
}) {
  const [tch, setTch] = useState<Teaching>({ any: false, JSS: null, SSS: null })
  useEffect(() => { myTeaching(role, userId).then(setTch) }, [role, userId])
  const [students, setStudents] = useState<Student[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [rows, setRows] = useState<any[]>([])
  const [authors, setAuthors] = useState<Record<string, { name: string; approved: boolean }>>({})
  const [gradeResults, setGradeResults] = useState<
    Record<string, GradeResult>
  >({})
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
const [correctingId, setCorrectingId] = useState<string | null>(null)
const [newCA, setNewCA] = useState(0)
const [newExam, setNewExam] = useState(0)
const [editingId, setEditingId] = useState<string | null>(null)
const [editCA, setEditCA] = useState(0)
const [editExam, setEditExam] = useState(0)
const [editing, setEditing] = useState(false)
const [correctionReason, setCorrectionReason] = useState('')
const [correcting, setCorrecting] = useState(false)
  const [sel, setSel] = useState({
    student_id: '',
    subject_id: '',
    term: 1,
    year: new Date().getFullYear(),
    ca: 0,
    exam: 0
  })

  const isTeacher = role === 'teacher'
const isExamOfficer = role === 'exam_officer'
const isPrincipal = role === 'principal'

  // Load grades using the school's configurable grading scales.
 
async function loadGrades(resultRows: any[]) {
  const grades: Record<string, GradeResult> = {}

  for (const result of resultRows) {
    const total = Number(result.ca) + Number(result.exam)

    grades[result.id] = getGradeResult(total)
  }

  setGradeResults(grades)
}


  // Load registered students and existing results.
  async function load() {
    setLoading(true)
    setMsg('')

    const { data: studentData, error: studentError } =
      await supabase
        .from('students')
        .select('id, full_name, reg_no, class_name, stream')
        .order('class_name')
        .order('full_name')

    if (studentError) {
      console.error('Student loading error:', studentError)
      setStudents([])
      setMsg(`Cannot load students: ${studentError.message}`)
      setLoading(false)
      return
    }

    const studentList = (studentData ?? []) as Student[]
    setStudents(studentList)

    const { data: resultData, error: resultError } =
      await supabase
        .from('results')
        .select('*, students(full_name), subjects(name)')
        .order('year', { ascending: false })

    if (resultError) {
      console.error('Results loading error:', resultError)
      setRows([])
      setMsg(`Cannot load results: ${resultError.message}`)
      setLoading(false)
      return
    }

    const resultList = resultData ?? []
    setRows(resultList)

    await loadGrades(resultList)

    // Exam Officer and Principals see who entered each mark, and whether that person is approved for the subject.
    if ((role === 'exam_officer' || role === 'principal' || role === 'vice_principal') && resultList.length > 0) {
      const { data: a } = await supabase.rpc('result_authors', { p_ids: resultList.map((r: any) => r.id) })
      const map: Record<string, { name: string; approved: boolean }> = {}
      for (const x of (a ?? []) as any[]) map[x.result_id] = { name: x.teacher_name, approved: !!x.approved }
      setAuthors(map)
    }

    setLoading(false)
  }

  useEffect(() => {
    void load()
  }, [])

  // Load subjects according to the selected student's class and stream.
  async function pickStudent(id: string) {
    const student = students.find(s => s.id === id)

    setSel(prev => ({
      ...prev,
      student_id: id,
      subject_id: ''
    }))

    if (!id || !student) {
      setSubjects([])
      return
    }

    const subjectList = await subjectsFor(
      student.class_name,
      student.stream
    )

    setSubjects(onlyMine((subjectList ?? []) as any[], levelOf(student.class_name) as any, tch) as any)
  }

  // Save marks as a draft.
  async function save() {
    if (saving) return

    if (!sel.student_id || !sel.subject_id) {
      setMsg('Choose a student and a subject.')
      return
    }

    if (
      !Number.isInteger(sel.term) ||
      sel.term < 1 ||
      sel.term > 3
    ) {
      setMsg('Select a valid term.')
      return
    }

    if (
      !Number.isFinite(sel.ca) ||
      !Number.isFinite(sel.exam) ||
      sel.ca < 0 ||
      sel.ca > 30 ||
      sel.exam < 0 ||
      sel.exam > 70
    ) {
      setMsg(
        'CA must be between 0 and 30. Examination must be between 0 and 70.'
      )
      return
    }

    setSaving(true)
    setMsg('')

   const { error } = await supabase
  .from('results')
  .insert({
    ...sel,
    subject_id: Number(sel.subject_id),
    entered_by: userId,
    status: 'draft'
  })

    if (error) {
      setMsg(`Unable to save marks: ${error.message}`)
      setSaving(false)
      return
    }

    setMsg('Marks saved successfully as a draft.')

    await load()
    setSaving(false)
  }

  // Examination officer verifies or publishes results.
 
async function setStatus(
  id: string,
  status: 'verified' | 'approved' | 'published'
) {
  setMsg('Processing approval...')

  let functionName = ''

  if (status === 'verified' && isExamOfficer) {
    functionName = 'exam_officer_verify_result'
  } else if (status === 'approved' && isPrincipal) {
    functionName = 'principal_approve_result'
  } else if (status === 'published' && isPrincipal) {
    functionName = 'principal_publish_result'
  } else {
    setMsg('You are not authorised to perform this action.')
    return
  }

  const { error } = await supabase.rpc(functionName, {
    p_result_id: id
  })

  if (error) {
    setMsg(`Update failed: ${error.message}`)
    return
  }

  setMsg(`Result successfully updated to ${status}.`)

  await load()
}

async function correctMarks(id: string) {
  if (correcting) return

  if (!correctionReason.trim()) {
    setMsg('Enter a reason for correcting these marks.')
    return
  }

  if (
    !Number.isFinite(newCA) ||
    !Number.isFinite(newExam) ||
    newCA < 0 ||
    newCA > 30 ||
    newExam < 0 ||
    newExam > 70
  ) {
    setMsg('CA must be 0–30 and examination must be 0–70.')
    return
  }

  setCorrecting(true)
  setMsg('Submitting mark correction...')

  const { error } = await supabase.rpc(
    'principal_correct_result_marks',
    {
      p_result_id: id,
      p_new_ca: newCA,
      p_new_exam: newExam,
      p_reason: correctionReason.trim()
    }
  )

 if (error) {
  console.error('FULL SAVE ERROR:', error)

  setMsg(
    `Save failed: ${error.message} | Code: ${error.code} | Details: ${error.details} | Hint: ${error.hint}`
  )

  setCorrecting(false)
  return
}

  setMsg('Marks corrected successfully. The correction has been recorded.')

  setCorrectingId(null)
  setCorrectionReason('')
  setNewCA(0)
  setNewExam(0)

  await load()
  setCorrecting(false)
}
  async function updateTeacherMarks(id: string) {
  if (editing) return

  if (
    !Number.isFinite(editCA) ||
    !Number.isFinite(editExam) ||
    editCA < 0 ||
    editCA > 30 ||
    editExam < 0 ||
    editExam > 70
  ) {
    setMsg('CA must be 0–30 and examination must be 0–70.')
    return
  }

  setEditing(true)
  setMsg('Updating draft marks...')

  const { error } = await supabase.rpc(
    'teacher_update_draft_marks',
    {
      p_result_id: id,
      p_new_ca: editCA,
      p_new_exam: editExam
    }
  )

  if (error) {
    console.error('Teacher mark update error:', error)
    setMsg(`Unable to update marks: ${error.message}`)
    setEditing(false)
    return
  }

  setMsg('Draft marks updated successfully.')
  setEditingId(null)

  await load()
  setEditing(false)
}
  return (
    <>
      {isTeacher && (
        <div className="card">
          <h2>Enter marks</h2>

          {msg && <p>{msg}</p>}

          <select
            value={sel.student_id}
            onChange={e => pickStudent(e.target.value)}
            disabled={loading}
          >
            <option value="">
              {loading
                ? 'Loading students...'
                : students.length
                  ? 'Select student'
                  : 'No students available'}
            </option>

            {students.map(student => (
              <option key={student.id} value={student.id}>
                {student.full_name} ({student.class_name ?? 'No class'})
              </option>
            ))}
          </select>

          <select
            value={sel.subject_id}
            disabled={!sel.student_id}
            onChange={e =>
              setSel(prev => ({
                ...prev,
                subject_id: e.target.value
              }))
            }
          >
            <option value="">
              {sel.student_id ? 'Select subject' : 'Choose a student first'}
            </option>

            {subjects.map(subject => (
              <option key={subject.id} value={subject.id}>
                {subject.name}
              </option>
            ))}
          </select>

          <select
            value={sel.term}
            onChange={e =>
              setSel(prev => ({
                ...prev,
                term: Number(e.target.value)
              }))
            }
          >
            {[1, 2, 3].map(term => (
              <option key={term} value={term}>
                Term {term}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="0"
            max="30"
            placeholder="CA /30"
            value={sel.ca}
            onChange={e =>
              setSel(prev => ({
                ...prev,
                ca: Number(e.target.value)
              }))
            }
          />

          <input
            type="number"
            min="0"
            max="70"
            placeholder="Exam /70"
            value={sel.exam}
            onChange={e =>
              setSel(prev => ({
                ...prev,
                exam: Number(e.target.value)
              }))
            }
          />

          <button
            className="primary"
            onClick={save}
            disabled={saving || loading}
          >
            {saving ? 'Saving...' : 'Save draft'}
          </button>
        </div>
      )}

      <div className="card">
        <h2>Results</h2>

        {msg && <p>{msg}</p>}

        {loading ? (
          <p>Loading results...</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Subject</th>
                <th>Term</th>
                <th>Total</th>
                <th>Grade</th>
                <th>Status</th>
                {(isExamOfficer || isPrincipal || role === 'vice_principal') && <th>Entered by</th>}
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {rows.map(result => {
                const total = Number(result.ca) + Number(result.exam)
                const grade = gradeResults[result.id]

                return (
                  <tr key={result.id}>
                    <td>{result.students?.full_name}</td>
                    <td>{result.subjects?.name}</td>
                    <td>{result.term}/{result.year}</td>
                    <td>{total}</td>
                    <td>
                      {grade
                        ? `${grade.g} - ${grade.r}`
                        : 'Grade unavailable'}
                    </td>
                    <td>{result.status}</td>
                    {(isExamOfficer || isPrincipal || role === 'vice_principal') && (
                      <td>
                        {authors[result.id]
                          ? authors[result.id].approved
                            ? authors[result.id].name
                            : `${authors[result.id].name} (NOT approved for this subject)`
                          : '-'}
                      </td>
                    )}
                    <td>
                      {isTeacher && result.status === 'draft' &&
  result.entered_by === userId && (
    <button
      onClick={() => {
        setEditingId(
          editingId === result.id ? null : result.id
        )
        setEditCA(Number(result.ca))
        setEditExam(Number(result.exam))
        setMsg('')
      }}
    >
      {editingId === result.id ? 'Cancel editing' : 'Edit marks'}
    </button>
    
)}

{isTeacher &&
  editingId === result.id &&
  result.status === 'draft' &&
  result.entered_by === userId && (
    <div className="card">
      <h3>Edit draft marks</h3>

      <label>CA /30</label>
      <input
        type="number"
        min="0"
        max="30"
        value={editCA}
        onChange={e => setEditCA(Number(e.target.value))}
        disabled={editing}
      />

      <label>Examination /70</label>
      <input
        type="number"
        min="0"
        max="70"
        value={editExam}
        onChange={e => setEditExam(Number(e.target.value))}
        disabled={editing}
      />

      <button
        className="primary"
        onClick={() => updateTeacherMarks(result.id)}
        disabled={editing}
      >
        {editing ? 'Updating...' : 'Save changes'}
      </button>

      <button
        onClick={() => setEditingId(null)}
        disabled={editing}
      >
        Cancel
      </button>
    </div>
)}
                      {isPrincipal && (
  <button
    onClick={() => {
      setCorrectingId(
        correctingId === result.id ? null : result.id
      )
      setNewCA(Number(result.ca))
      setNewExam(Number(result.exam))
      setCorrectionReason('')
      setMsg('')
    }}
  >
    {correctingId === result.id ? 'Cancel correction' : 'Correct marks'}
  </button>
)}
                      {isExamOfficer && result.status === 'draft' && (
                        <button
                          onClick={() => setStatus(result.id, 'verified')}
                        >
                          Verify
                        </button>
                      )}

                      {isPrincipal && result.status === 'verified' && (
                        <button
                          onClick={() => setStatus(result.id, 'approved')}
                        >
                          Approve
                        </button>
                      )}

                      {isPrincipal && result.status === 'approved' && (
                        <button
                          className="primary"
                          onClick={() => setStatus(result.id, 'published')}
                        >
                          Publish
                        </button>
                        
                      )}
                      {isPrincipal && correctingId === result.id && (
  <div className="card">
    <h3>Correct marks</h3>

    <p>
      Student: {result.students?.full_name}
    </p>

    <label>CA /30</label>
    <input
      type="number"
      min="0"
      max="30"
      value={newCA}
      onChange={e => setNewCA(Number(e.target.value))}
      disabled={correcting}
    />

    <label>Examination /70</label>
    <input
      type="number"
      min="0"
      max="70"
      value={newExam}
      onChange={e => setNewExam(Number(e.target.value))}
      disabled={correcting}
    />

    <label>Reason for correction</label>
    <textarea
      value={correctionReason}
      maxLength={500}
      onChange={e => setCorrectionReason(e.target.value)}
      placeholder="Explain why these marks are being corrected."
      disabled={correcting}
    />

    <button
      className="primary"
      onClick={() => correctMarks(result.id)}
      disabled={correcting}
    >
      {correcting ? 'Correcting...' : 'Save correction'}
    </button>
  </div>
)}
                    </td>
                  </tr>
                )
              })}

              {!rows.length && (
                <tr>
                  <td colSpan={7}>No results available.</td>
                </tr>
              )}
            </tbody>
          </table>
        )}
            </div>

      <ReportSigning role={role} userId={userId} />
<CorrectionHistory role={role} />
    </>
  )
}