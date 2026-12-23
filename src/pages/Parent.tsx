
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { SCHOOL } from '../school'

type GradeResult = {
  code: string
  remark: string
  isPass: boolean
}

function getGrade(score: number): GradeResult {
  if (score >= 75) return {
    code: 'A1',
    remark: 'Outstanding performance',
    isPass: true
  }

  if (score >= 70) return {
    code: 'B2',
    remark: 'Excellent performance',
    isPass: true
  }

  if (score >= 65) return {
    code: 'B3',
    remark: 'Very good performance',
    isPass: true
  }

  if (score >= 60) return {
    code: 'C4',
    remark: 'Good performance',
    isPass: true
  }

  if (score >= 55) return {
    code: 'C5',
    remark: 'Satisfactory performance',
    isPass: true
  }

  if (score >= 50) return {
    code: 'C6',
    remark: 'Credit achieved; satisfactory understanding',
    isPass: true
  }

  return {
    code: 'F9',
    remark: 'Fail; significant improvement required',
    isPass: false
  }
}

const colour = (g: string) =>
  g.startsWith('A') ? '#166534' :
  g.startsWith('B') ? '#1d4ed8' :
  g.startsWith('C') ? '#92400e' :
  '#b91c1c'

const css = `
.rc{max-width:920px;margin:0 auto}
.rc-head{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;border-bottom:3px solid #c9a227;padding:14px 4px 12px;margin-bottom:14px}
.rc-head img{height:72px}
.rc-head h2{margin:0;font-size:22px;color:#14213d;letter-spacing:.4px}
.rc-head p{margin:2px 0 0;font-size:12.5px;color:#555}
.rc-title{margin:0 0 12px;font-size:15px;text-transform:uppercase;letter-spacing:1.5px;color:#14213d}
.rc-pupil{display:flex;flex-wrap:wrap;gap:8px 28px;background:#f3f5f9;border-left:4px solid #14213d;padding:10px 14px;margin:18px 0 10px;font-size:14px}
.rc-pupil b{color:#14213d}
.rc-term{margin-bottom:18px}
.rc-term h4{margin:0 0 6px;font-size:13px;color:#14213d;text-transform:uppercase;letter-spacing:1px}
.rc table{width:100%;border-collapse:collapse;font-size:14px}
.rc th{background:#14213d;color:#fff;text-align:left;padding:8px 10px;font-weight:600}
.rc td{padding:7px 10px;border-bottom:1px solid #e3e6ec}
.rc tbody tr:nth-child(even){background:#fafbfd}
.rc .num{text-align:center}
.rc tfoot td{font-weight:700;background:#eef1f6;border-top:2px solid #14213d}
.rc-bar{display:flex;gap:10px;align-items:center;margin-bottom:6px}
.rc-foot{margin-top:26px;display:flex;justify-content:space-between;font-size:12px;color:#555}
.rc-sign{border-top:1px solid #333;padding-top:4px;min-width:200px;text-align:center}
.rc-table-wrap{width:100%;overflow-x:auto}
@media print{
  header,nav,.noprint{display:none!important}
  body{background:#fff}
  .rc-term{break-inside:avoid}
  .rc-table-wrap{overflow:visible}
}`

export default function Parent() {
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [term, setTerm] = useState('all')

 useEffect(() => {
  let active = true

  async function loadResults() {
    setLoading(true)

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Unable to verify parent account.')
      }

      const { data: links, error: linksError } = await supabase
        .from('parent_students')
        .select('student_id')
        .eq('parent_id', authData.user.id)

      if (linksError) throw linksError

      const studentIds = (links ?? []).map(link => link.student_id)

      if (studentIds.length === 0) {
        if (active) setRows([])
        return
      }

      const { data, error } = await supabase
        .from('results')
        .select('*, students(full_name, reg_no, class_name), subjects(name)')
        .eq('status', 'published')
        .in('student_id', studentIds)
        .order('year', { ascending: false })

      if (error) throw error

      if (active) setRows(data ?? [])
    } catch (error) {
      console.error('Parent results loading error:', error)
      if (active) setRows([])
    } finally {
      if (active) setLoading(false)
    }
  }

  void loadResults()

  return () => {
    active = false
  }
}, [])
  const termList = useMemo(
    () => Array.from(new Set(rows.map(r => r.term))).sort(),
    [rows]
  )

  const pupils = useMemo(() => {
    const m = new Map<string, any>()

    rows
      .filter(r => term === 'all' || String(r.term) === term)
      .forEach(r => {
        if (!m.has(r.student_id)) {
          m.set(r.student_id, {
            info: r.students,
            groups: new Map<string, any[]>()
          })
        }

        const k = `${r.year}|${r.term}`
        const g = m.get(r.student_id).groups

        if (!g.has(k)) g.set(k, [])
        g.get(k).push(r)
      })

    return Array.from(m.values()).map(p => ({
      info: p.info,
      terms: Array.from(p.groups.entries() as Iterable<[string, any[]]>)
        .map(([k, list]) => {
          const [y, t] = k.split('|')
          return { y: +y, t: +t, list }
        })
        .sort((a, b) => b.y - a.y || a.t - b.t)
    }))
  }, [rows, term])

  return (
    <div className="card rc">
      <style>{css}</style>

      <div className="rc-head">
        <img src={SCHOOL.badge} alt="" />
        <div>
          <h2>{SCHOOL.name}</h2>
          <p>{SCHOOL.address} · {SCHOOL.phone}</p>
          <p><i>{SCHOOL.motto}</i></p>
        </div>
      </div>

      <h3 className="rc-title">Student progress report</h3>

      <div className="rc-bar noprint">
        <select value={term} onChange={e => setTerm(e.target.value)}>
          <option value="all">All terms</option>
          {termList.map(t => (
            <option key={t} value={String(t)}>
              Term {t}
            </option>
          ))}
        </select>

        <button className="primary" onClick={() => window.print()}>
          Print report
        </button>
      </div>

      {loading && <p>Loading results...</p>}

      {!loading && pupils.length === 0 && (
        <p>No published results yet. If your child is missing, ask the school office to link your account.</p>
      )}

      {pupils.map((p, i) => (
        <div key={i}>
          <div className="rc-pupil">
            <span><b>Name:</b> {p.info?.full_name}</span>
            <span><b>Reg. no.:</b> {p.info?.reg_no}</span>
            <span><b>Class:</b> {p.info?.class_name}</span>
          </div>

          {p.terms.map(tm => {
            const list = [...tm.list].sort(
              (a, b) =>
                (a.subjects?.name ?? '').localeCompare(
                  b.subjects?.name ?? ''
                )
            )

            const total = list.reduce(
              (s, r) => s + Number(r.ca) + Number(r.exam),
              0
            )

            const avg = list.length ? total / list.length : 0

            return (
              <div className="rc-term" key={`${tm.y}${tm.t}`}>
                <h4>Term {tm.t}, {tm.y}</h4>

                <div className="rc-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Subject</th>
                        <th className="num">CA (30)</th>
                        <th className="num">Exam (70)</th>
                        <th className="num">Total (100)</th>
                        <th className="num">Grade</th>
                        <th>Remark</th>
                      </tr>
                    </thead>

                    <tbody>
                      {list.map(r => {
                        const score = Number(r.ca) + Number(r.exam)
                        const result = getGrade(score)

                        return (
                          <tr key={r.id}>
                            <td>{r.subjects?.name}</td>
                            <td className="num">{r.ca}</td>
                            <td className="num">{r.exam}</td>
                            <td className="num"><b>{score}</b></td>

                            <td
                              className="num"
                              style={{
                                color: colour(result.code),
                                fontWeight: 700
                              }}
                            >
                              {result.code}
                            </td>

                            <td>{result.remark}</td>
                          </tr>
                        )
                      })}
                    </tbody>

                    <tfoot>
                      <tr>
                        <td colSpan={3}>
                          Term total ({list.length} subjects)
                        </td>
                        <td className="num">{total}</td>
                        <td className="num" colSpan={2}>
                          Average: {avg.toFixed(1)}%
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            )
          })}
        </div>
      ))}

      {pupils.length > 0 && (
        <div className="rc-foot">
          <div className="rc-sign">Class teacher</div>
          <div className="rc-sign">Principal</div>
        </div>
      )}
    </div>
  )
}
