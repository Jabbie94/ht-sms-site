import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { SCHOOL } from '../school'
import { schoolFor } from '../lib/schoolFor'

type Band = { min: number; max: number; code: string; remark: string; pass: boolean | null }
type Scales = Record<string, Band[]>
type Row = { id: string; ca: number; exam: number; term: number; year: number; subject: string }

// Used only when the grading_scales table has no band for the pupil's level
const FALLBACK: Band[] = [
  { min: 75, max: 100, code: 'A1', remark: 'Outstanding performance', pass: true },
  { min: 70, max: 74, code: 'B2', remark: 'Excellent performance', pass: true },
  { min: 65, max: 69, code: 'B3', remark: 'Very good performance', pass: true },
  { min: 60, max: 64, code: 'C4', remark: 'Good performance', pass: true },
  { min: 55, max: 59, code: 'C5', remark: 'Satisfactory performance', pass: true },
  { min: 50, max: 54, code: 'C6', remark: 'Credit achieved; satisfactory understanding', pass: true },
  { min: 45, max: 49, code: 'D7', remark: 'Pass', pass: true },
  { min: 40, max: 44, code: 'E8', remark: 'Pass', pass: true },
  { min: 0, max: 39, code: 'F9', remark: 'Fail; significant improvement required', pass: false },
]

const levelOf = (c?: string | null) => {
  const u = (c ?? '').trim().toUpperCase()
  return u.startsWith('JSS') ? 'JSS' : u.startsWith('SSS') ? 'SSS' : ''
}

async function loadScales(): Promise<Scales> {
  const { data, error } = await supabase.from('grading_scales')
    .select('academic_year, level, grade_code, remark, is_pass, min_score, max_score')
  if (error) { console.error('Grading scales:', error.message); return {} }
  const out: Scales = {}
  ;(data ?? []).forEach((b: any) => {
    const k = `${b.academic_year}|${String(b.level).trim().toUpperCase()}`
    if (!out[k]) out[k] = []
    out[k].push({ min: Number(b.min_score), max: Number(b.max_score), code: b.grade_code, remark: b.remark ?? '', pass: b.is_pass ?? null })
  })
  return out
}

// The scale of that academic year, or the latest earlier one, or the standard scale
function gradeOf(scales: Scales, year: number, level: string, score: number): Band {
  const years = Object.keys(scales).filter(k => k.endsWith(`|${level}`)).map(k => Number(k.split('|')[0])).sort((a, b) => b - a)
  const y = years.find(v => v <= year) ?? years[0]
  const bands = y == null ? FALLBACK : scales[`${y}|${level}`]
  const r = Math.round(score)
  return bands.find(b => score >= b.min && score <= b.max) ?? bands.find(b => r >= b.min && r <= b.max)
    ?? FALLBACK.find(b => r >= b.min && r <= b.max) ?? FALLBACK[FALLBACK.length - 1]
}

const gradeColour = (g: string) =>
  g.startsWith('A') ? '#166534' : g.startsWith('B') ? '#1d4ed8' : g.startsWith('C') ? '#92400e' : g.startsWith('D') || g.startsWith('E') ? '#9a3412' : '#b91c1c'

const printCss = `@media print{header,nav,footer,.noprint{display:none!important} body{background:#fff}}`

export default function StudentResults({ userId }: { userId: string }) {
  const [pupil, setPupil] = useState<any>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [scales, setScales] = useState<Scales>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [year, setYear] = useState('all')
  const [term, setTerm] = useState('all')

  useEffect(() => {
    let active = true
    async function loadResults() {
      setLoading(true); setError('')
      try {
        const st = await supabase.from('students').select('id, full_name, reg_no, class_name').eq('user_id', userId).maybeSingle()
        if (st.error) throw st.error
        if (!st.data) { if (active) { setPupil(null); setRows([]) } return }
        const [res, sc] = await Promise.all([
          supabase.from('results').select('id, ca, exam, term, year, subjects(name)')
            .eq('student_id', st.data.id).eq('status', 'published')
            .order('year', { ascending: false }).order('term', { ascending: true }),
          loadScales(),
        ])
        if (res.error) throw res.error
        if (!active) return
        setPupil(st.data); setScales(sc)
        setRows((res.data ?? []).map((r: any) => ({
          id: r.id, ca: Number(r.ca ?? 0), exam: Number(r.exam ?? 0), term: r.term, year: r.year,
          subject: (Array.isArray(r.subjects) ? r.subjects[0]?.name : r.subjects?.name) ?? 'Unknown subject',
        })))
      } catch (err: any) {
        console.error('Student results loading error:', err)
        if (active) { setRows([]); setError(err?.message ?? 'Your results could not be loaded. Please try again.') }
      } finally {
        if (active) setLoading(false)   // the missing step that left the page on "Loading..." for ever
      }
    }
    void loadResults()
    return () => { active = false }
  }, [userId])

  const level = levelOf(pupil?.class_name)
  const sch = schoolFor(pupil?.class_name)
  const years = useMemo(() => [...new Set(rows.map(r => String(r.year)))].sort((a, b) => Number(b) - Number(a)), [rows])
  const terms = useMemo(() => [...new Set(rows.map(r => String(r.term)))].sort((a, b) => Number(a) - Number(b)), [rows])
  const shown = rows.filter(r => (year === 'all' || String(r.year) === year) && (term === 'all' || String(r.term) === term))
    .sort((a, b) => b.year - a.year || a.term - b.term || a.subject.localeCompare(b.subject))
  const total = shown.reduce((s, r) => s + r.ca + r.exam, 0)
  const average = shown.length ? total / shown.length : 0
  const avgGrade = shown.length ? gradeOf(scales, shown[0].year, level, average) : null

  return (
    <div className="card">
      <style>{printCss}</style>
      <div style={{ textAlign: 'center', borderBottom: '3px solid #c9a227', paddingBottom: 12 }}>
        <img src={SCHOOL.badge} alt="" style={{ height: 65 }} />
        <h2 style={{ margin: '6px 0' }}>{sch.name}</h2>
        <p style={{ margin: 0 }}>{sch.address} · {sch.phone}</p>
        <h3 style={{ margin: '10px 0 0' }}>My Academic Results</h3>
      </div>

      {pupil && <div style={{ margin: '14px 0', padding: '10px 14px', background: '#f3f5f9', borderLeft: '4px solid #14213d' }}>
        <b>{pupil.full_name}</b><br /><small>Reg. no.: {pupil.reg_no} · Class: {pupil.class_name}</small></div>}

      <div className="noprint" style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '16px 0' }}>
        <select value={year} onChange={e => setYear(e.target.value)}>
          <option value="all">All academic years</option>{years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select value={term} onChange={e => setTerm(e.target.value)}>
          <option value="all">All terms</option>{terms.map(t => <option key={t} value={t}>Term {t}</option>)}
        </select>
        <button onClick={() => window.print()}>Print results</button>
      </div>

      {loading && <p>Loading your results...</p>}
      {!loading && error && <p className="err">{error}</p>}
      {!loading && !error && !pupil && <p>Your login is not linked to a pupil record yet. Please ask the school office to link your account.</p>}
      {!loading && !error && pupil && shown.length === 0 && <p>No published results found for the selected period.</p>}

      {!loading && !error && shown.length > 0 && (<>
        <div style={{ overflowX: 'auto' }}>
          <table>
            <thead><tr><th>Academic year</th><th>Term</th><th>Subject</th><th>CA /30</th><th>Exam /70</th><th>Total</th><th>Grade</th><th>Remark</th></tr></thead>
            <tbody>{shown.map(r => {
              const score = r.ca + r.exam; const g = gradeOf(scales, r.year, level, score)
              return (<tr key={r.id}>
                <td>{r.year}</td><td>{r.term}</td><td>{r.subject}</td><td>{r.ca}</td><td>{r.exam}</td><td><b>{score}</b></td>
                <td style={{ color: gradeColour(g.code), fontWeight: 700 }}>{g.code}</td><td>{g.remark}</td></tr>)
            })}</tbody>
          </table>
        </div>
        <div style={{ marginTop: 16, padding: 12, background: '#f3f5f9' }}>
          <b>Subjects displayed:</b> {shown.length}
          <p style={{ margin: '6px 0' }}><b>Total marks:</b> {total}</p>
          <p style={{ margin: 0 }}><b>Average:</b> {average.toFixed(1)}%{avgGrade ? ` (${avgGrade.code})` : ''}</p>
        </div>
      </>)}
    </div>
  )
}