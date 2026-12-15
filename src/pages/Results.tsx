
import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'
import { subjectsFor } from '../lib/subjects'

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

export default function Results({
  role,
  userId
}: {
  role: Role
  userId: string
}) {
  const [students, setStudents] = useState<Student[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [rows, setRows] = useState<any[]>([])
  const [gradeResults, setGradeResults] = useState<
    Record<string, GradeResult>
  >({})
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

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
const isVicePrincipal = role === 'vice_principal'
console.log('Results page role:', role)

  // Load grades using the school's configurable grading scales.
  async function loadGrades(
    resultRows: any[],
    studentList: Student[]
  ) {
    const studentMap = new Map(
      studentList.map(student => [student.id, student])
    )

    const requiredYears = [
      ...new Set(resultRows.map(r => Number(r.year)))
    ]

    const requiredLevels = [
      ...new Set(
        studentList
          .map(student => {
            const className = (student.class_name ?? '')
              .trim()
              .toUpperCase()

            if (className.startsWith('JSS')) return 'JSS'
            if (className.startsWith('SSS')) return 'SSS'
            return null
          })
          .filter(Boolean)
      )
    ] as string[]

    if (!requiredYears.length || !requiredLevels.length) {
      setGradeResults({})
      return
    }

    const { data, error } = await supabase
      .from('grading_scales')
      .select(
        'academic_year, level, grade_code, min_score, max_score, remark, is_pass'
      )
      .in('academic_year', requiredYears)
      .in('level', requiredLevels)

    if (error) {
  console.error('FULL SUPABASE ERROR:', error)

  setMsg(
    `Update failed: ${JSON.stringify(
      error,
      Object.getOwnPropertyNames(error)
    )}`
  )
  return
}

    const grades: Record<string, GradeResult> = {}

    for (const result of resultRows) {
      const student = studentMap.get(result.student_id)

      if (!student) continue

      const className = (student.class_name ?? '')
        .trim()
        .toUpperCase()

      const level = className.startsWith('JSS')
        ? 'JSS'
        : className.startsWith('SSS')
          ? 'SSS'
          : null

      if (!level) continue

      const total = Number(result.ca) + Number(result.exam)

      const matchingGrade = (data ?? []).find(
        grade =>
          Number(grade.academic_year) === Number(result.year) &&
          grade.level === level &&
          total >= Number(grade.min_score) &&
          total <= Number(grade.max_score)
      )

      if (matchingGrade) {
        grades[result.id] = {
          g: matchingGrade.grade_code,
          r: matchingGrade.remark,
          isPass: matchingGrade.is_pass
        }
      }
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

    await loadGrades(resultList, studentList)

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

    setSubjects(subjectList ?? [])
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
      .upsert(
        {
          ...sel,
          subject_id: Number(sel.subject_id),
          entered_by: userId,
          status: 'draft'
        },
        {
          onConflict: 'student_id,subject_id,term,year'
        }
      )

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
 
async function setStatus(id: string, status: string) {
  setMsg('Processing approval...')

  console.log('Updating result:', { id, status, role })

  const { data, error } = await supabase
    .from('results')
    .update({ status })
    .eq('id', id)
    .select('id, status')
    .single()

  if (error) {
    console.error('Supabase approval error:', error)
    setMsg(
      `Update failed: ${error.message} | Code: ${error.code} | Details: ${error.details} | Hint: ${error.hint}`
    )
    return
  }

  console.log('Update successful:', data)

  setMsg(`Result successfully updated to ${data.status}.`)

  await load()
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
                    <td>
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
    </>
  )
}
