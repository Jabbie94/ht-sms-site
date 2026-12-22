
import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'

type Correction = {
  id: string
  result_id: string
  old_ca: number | null
  old_exam: number | null
  new_ca: number
  new_exam: number
  correction_reason: string
  corrected_by: string
  corrected_at: string
}

type HistoryRow = Correction & {
  student: string
  subject: string
  term: number | null
  year: number | null
  officer: string
}

export default function CorrectionHistory({
  role
}: {
  role: Role
}) {
  const [records, setRecords] = useState<HistoryRow[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function loadHistory() {
    if (role !== 'principal') return

    setLoading(true)
    setError('')

    const { data: corrections, error: correctionError } =
      await supabase
        .from('result_mark_corrections')
        .select('*')
        .order('corrected_at', { ascending: false })

    if (correctionError) {
      setError(correctionError.message)
      setLoading(false)
      return
    }

    const correctionList = (corrections ?? []) as Correction[]

    if (!correctionList.length) {
      setRecords([])
      setLoading(false)
      return
    }

    const resultIds = [
      ...new Set(correctionList.map(item => item.result_id))
    ]

    const officerIds = [
      ...new Set(correctionList.map(item => item.corrected_by))
    ]

    const { data: results, error: resultError } = await supabase
      .from('results')
      .select('id, term, year, students(full_name), subjects(name)')
      .in('id', resultIds)

    if (resultError) {
      setError(resultError.message)
      setLoading(false)
      return
    }

    const { data: officers, error: officerError } = await supabase
      .from('profiles')
      .select('id, full_name')
      .in('id', officerIds)

    if (officerError) {
      setError(officerError.message)
      setLoading(false)
      return
    }

    const resultMap = new Map(
      (results ?? []).map((item: any) => [item.id, item])
    )

    const officerMap = new Map(
      (officers ?? []).map(item => [item.id, item.full_name])
    )

    const history: HistoryRow[] = correctionList.map(item => {
      const result: any = resultMap.get(item.result_id)

      return {
        ...item,
        student: result?.students?.full_name ?? 'Unknown student',
        subject: result?.subjects?.name ?? 'Unknown subject',
        term: result?.term ?? null,
        year: result?.year ?? null,
        officer: officerMap.get(item.corrected_by) ?? 'Name unavailable'
      }
    })

    setRecords(history)
    setLoading(false)
  }

  useEffect(() => {
    void loadHistory()
  }, [role])

  if (role !== 'principal') return null

  const filteredRecords = records.filter(record =>
    `${record.student} ${record.subject} ${record.officer}`
      .toLowerCase()
      .includes(search.toLowerCase())
  )

  return (
    <section className="card">
      <h2>Correction History</h2>

      <p>Read-only record of all principal mark corrections.</p>

      <input
        type="search"
        placeholder="Search student, subject or officer"
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      <button onClick={loadHistory} disabled={loading}>
        {loading ? 'Loading...' : 'Refresh history'}
      </button>

      {error && <p role="alert">Unable to load history: {error}</p>}

      {loading ? (
        <p>Loading correction records...</p>
      ) : !filteredRecords.length ? (
        <p>No correction records found.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Subject</th>
                <th>Term/Year</th>
                <th>Original Marks</th>
                <th>Corrected Marks</th>
                <th>Reason</th>
                <th>Corrected By</th>
                <th>Date</th>
              </tr>
            </thead>

            <tbody>
              {filteredRecords.map(record => (
                <tr key={record.id}>
                  <td>{record.student}</td>
                  <td>{record.subject}</td>
                  <td>{record.term ?? '-'} / {record.year ?? '-'}</td>
                  <td>
                    CA: {record.old_ca ?? '-'} |
                    Exam: {record.old_exam ?? '-'}
                  </td>
                  <td>
                    CA: {record.new_ca} |
                    Exam: {record.new_exam}
                  </td>
                  <td>{record.correction_reason}</td>
                  <td>{record.officer}</td>
                  <td>
                    {new Date(record.corrected_at).toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p>Total corrections: {filteredRecords.length}</p>
    </section>
  )
}
