
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { SCHOOL } from '../school'

type StudentResult = {
  id: string
  student_id: string
  subject_id: number
  ca: number
  exam: number
  term: number
  year: number
  status: string
 subjects: { name: string }[] | null
}

function getGrade(score: number) {
  if (score >= 75) return { code: 'A1', remark: 'Outstanding performance' }
  if (score >= 70) return { code: 'B2', remark: 'Excellent performance' }
  if (score >= 65) return { code: 'B3', remark: 'Very good performance' }
  if (score >= 60) return { code: 'C4', remark: 'Good performance' }
  if (score >= 55) return { code: 'C5', remark: 'Satisfactory performance' }
  if (score >= 50) return { code: 'C6', remark: 'Credit achieved; satisfactory understanding' }

  return { code: 'F9', remark: 'Fail; significant improvement required' }
}

const gradeColour = (grade: string) =>
  grade.startsWith('A') ? '#166534' :
  grade.startsWith('B') ? '#1d4ed8' :
  grade.startsWith('C') ? '#92400e' :
  '#b91c1c'

export default function StudentResults({ userId }: { userId: string }) {
  const [rows, setRows] = useState<StudentResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [year, setYear] = useState('all')
  const [term, setTerm] = useState('all')

  useEffect(() => {
    let active = true

    async function loadResults() {
      setLoading(true)
      setError('')

      try {
        const { data: student, error: studentError } = await supabase
          .from('students')
          .select('id')
          .eq('user_id', userId)
          .single()

        if (studentError) throw studentError

        const { data, error: resultError } = await supabase
          .from('results')
          .select('id, student_id, subject_id, ca, exam, term, year, status')
          .eq('student_id', student.id)
          .eq('status', 'published')
          .order('year', { ascending: false })
          .order('term', { ascending: true })

        if (resultError) throw resultError

        if (active) setRows((data ?? []) as StudentResult[])
      } catch (err) {
  console.error(
  'Student results loading error:',
  JSON.stringify(err, Object.getOwnPropertyNames(err), 2)
)

  if (active) {
    setRows([])
    setError(
      err instanceof Error ? err.message : String(err)
    )
  }
}
    }

    void loadResults()

    return () => {
      active = false
    }
  }, [userId])

  const years = useMemo(
    () => [...new Set(rows.map(r => String(r.year)))].sort((a, b) => Number(b) - Number(a)),
    [rows]
  )

  const terms = useMemo(
    () => [...new Set(rows.map(r => String(r.term)))].sort((a, b) => Number(a) - Number(b)),
    [rows]
  )

  const filteredRows = rows.filter(r =>
    (year === 'all' || String(r.year) === year) &&
    (term === 'all' || String(r.term) === term)
  )

  const total = filteredRows.reduce(
    (sum, r) => sum + Number(r.ca) + Number(r.exam), 0
  )

  const average = filteredRows.length ? total / filteredRows.length : 0

  return (
    <div className="card">
      <div style={{ textAlign: 'center', borderBottom: '3px solid #c9a227', paddingBottom: 12 }}>
        <img src={SCHOOL.badge} alt="" style={{ height: 65 }} />
        <h2>{SCHOOL.name}</h2>
        <p>{SCHOOL.address} · {SCHOOL.phone}</p>
        <h3>My Academic Results</h3>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '16px 0' }}>
        <select value={year} onChange={e => setYear(e.target.value)}>
          <option value="all">All academic years</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>

        <select value={term} onChange={e => setTerm(e.target.value)}>
          <option value="all">All terms</option>
          {terms.map(t => <option key={t} value={t}>Term {t}</option>)}
        </select>

        <button onClick={() => window.print()}>Print results</button>
      </div>

      {loading && <p>Loading your results...</p>}

      {!loading && error && <p className="err">{error}</p>}

      {!loading && !error && filteredRows.length === 0 && (
        <p>No published results found for the selected period.</p>
      )}

      {!loading && !error && filteredRows.length > 0 && (
        <>
          <div style={{ overflowX: 'auto' }}>
            <table>
              <thead>
                <tr>
                  <th>Academic year</th>
                  <th>Term</th>
                  <th>Subject</th>
                  <th>CA /30</th>
                  <th>Exam /70</th>
                  <th>Total</th>
                  <th>Grade</th>
                  <th>Remark</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map(r => {
                  const score = Number(r.ca) + Number(r.exam)
                  const grade = getGrade(score)

                  return (
                    <tr key={r.id}>
                      <td>{r.year}</td>
                      <td>{r.term}</td>
                      <td>{r.subjects?.[0]?.name ?? 'Unknown subject'}</td>
                      <td>{r.ca}</td>
                      <td>{r.exam}</td>
                      <td><b>{score}</b></td>
                      <td style={{ color: gradeColour(grade.code), fontWeight: 700 }}>
                        {grade.code}
                      </td>
                      <td>{grade.remark}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 16, padding: 12, background: '#f3f5f9' }}>
            <b>Subjects displayed:</b> {filteredRows.length}
            <p><b>Total marks:</b> {total}</p>
            <p><b>Average:</b> {average.toFixed(1)}%</p>
          </div>
        </>
      )}
    </div>
  )
}
