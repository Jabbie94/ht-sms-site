import { useEffect, useMemo, useState } from 'react'
import { supabase, Role } from '../supabase'

const today = () => new Date().toLocaleDateString('en-CA')
const OPTIONS: [string, string][] = [['present', 'Present'], ['absent', 'Absent'], ['late', 'Late'], ['excused', 'Excused']]
const CHIP: Record<string, string> = { present: '#166534', late: '#92400e', excused: '#1d4ed8', absent: '#b91c1c' }
const STAFF: Role[] = ['teacher', 'vice_principal', 'principal']

function Register({ userId, role }: { userId: string; role: Role }) {
  const [call, setCall] = useState<1 | 2>(1)
  const table = call === 1 ? 'attendance' : 'attendance_second'
  const [rule, setRule] = useState<{ on: boolean; classes: string[] }>({ on: false, classes: [] })
  useEffect(() => {
    if (role === 'teacher') supabase.rpc('my_form_rule').then(({ data }: any) => { if (data) setRule(data) })
  }, [role])
  const [students, setStudents] = useState<any[]>([])
  const [cls, setCls] = useState(''); const [date, setDate] = useState(today())
  const [marks, setMarks] = useState<Record<string, string>>({}); const [msg, setMsg] = useState('')
  useEffect(() => {
  async function loadStudents() {
    const { data, error } = await supabase
      .from('students')
      .select('id, full_name, reg_no, class_name')
      .order('class_name')
      .order('full_name')

    if (error) {
      console.error('Attendance student loading error:', error)
      setMsg(error.message)
      return
    }

    console.log('Attendance students loaded:', data)
    setStudents(data ?? [])
  }

  loadStudents()
}, [])
  const classes = useMemo(() => {
    const all = Array.from(new Set(students.map(s => s.class_name).filter(Boolean))) as string[]
    return role === 'teacher' && rule.on ? all.filter(c => rule.classes.includes(c)) : all
  }, [students, rule, role])
  const pupils = students.filter(s => s.class_name === cls)
  useEffect(() => {
    if (!cls) { setMarks({}); return }
    const ids = students.filter(s => s.class_name === cls).map(s => s.id)
    supabase.from(table).select('student_id, status').eq('date', date).in('student_id', ids).then(({ data }) => {
      const m: Record<string, string> = {}
      ids.forEach(id => (m[id] = 'present'))
      data?.forEach(r => (m[r.student_id] = r.status))
      setMarks(m); setMsg('')
    })
  }, [cls, date, students, table])
  const count = (k: string) => pupils.filter(p => marks[p.id] === k).length
  async function save() {
    const rows = pupils.map(p => ({ student_id: p.id, date, status: marks[p.id] ?? 'present', marked_by: userId }))
    const { error } = await supabase.from(table).upsert(rows, { onConflict: 'student_id,date' })
    setMsg(error ? error.message : `${call === 1 ? 'First' : 'Second'} call saved for ${cls}, ${date}.`)
  }
  return (<div className="card"><h2>Attendance register</h2>
    <p className="muted">The register is called twice a day. The first call is the arrival call and counts as the day for report cards. The second call is the end-of-day check.</p>
    {role === 'teacher' && rule.on && classes.length === 0 && <p>You are not the form teacher of any class. Only the form teacher calls the school register. Lesson attendance is under Online lessons.</p>}
    <select value={call} onChange={e => setCall(+e.target.value === 2 ? 2 : 1)}><option value={1}>First call</option><option value={2}>Second call</option></select>{' '}
    <select value={cls} onChange={e => setCls(e.target.value)}><option value="">Choose class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>{' '}
    <input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} />{' '}
    {cls && <button onClick={() => { const m: Record<string, string> = {}; pupils.forEach(p => (m[p.id] = 'present')); setMarks(m) }}>Mark all present</button>}
    {cls && <p>Present {count('present')} · Absent {count('absent')} · Late {count('late')} · Excused {count('excused')}</p>}
    {cls && <table><thead><tr><th>Reg. no.</th><th>Name</th><th>Status</th></tr></thead><tbody>
      {pupils.map(p => <tr key={p.id}><td>{p.reg_no}</td><td>{p.full_name}</td>
        <td><select value={marks[p.id] ?? 'present'} onChange={e => setMarks({ ...marks, [p.id]: e.target.value })}>{OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td></tr>)}
    </tbody></table>}
    {cls && <button className="primary" onClick={save}>{call === 1 ? 'Save first call' : 'Save second call'}</button>}
    <p>{msg}</p></div>)
}

function FamilyView() {
  const [month, setMonth] = useState(today().slice(0, 7))
  const [rows, setRows] = useState<any[]>([]); const [loading, setLoading] = useState(true)
  const [second, setSecond] = useState<Record<string, string>>({})
  useEffect(() => {
    const [y, m] = month.split('-').map(Number)
    const from = `${month}-01`
    const to = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
    setLoading(true)
    supabase.from('attendance').select('student_id, date, status, students(full_name)')
      .gte('date', from).lt('date', to).order('date', { ascending: false })
      .then(({ data }) => { setRows(data ?? []); setLoading(false) })
    supabase.from('attendance_second').select('student_id, date, status').gte('date', from).lt('date', to)
      .then(({ data }: any) => { const m: Record<string, string> = {}; (data ?? []).forEach((r: any) => (m[r.student_id + r.date] = r.status)); setSecond(m) })
  }, [month])
  const groups = useMemo(() => {
    const m = new Map<string, any[]>()
    rows.forEach(r => m.set(r.student_id, [...(m.get(r.student_id) ?? []), r]))
    return Array.from(m.values())
  }, [rows])
  return (<div className="card"><h2>Attendance</h2>
    <input type="month" value={month} max={today().slice(0, 7)} onChange={e => setMonth(e.target.value)} />
    {loading && <p>Loading...</p>}
    {!loading && groups.length === 0 && <p>No attendance has been recorded for this month.</p>}
    {groups.map((list, i) => {
      const n = (k: string) => list.filter(r => r.status === k).length
      const rate = Math.round((100 * (n('present') + n('late'))) / list.length)
      return (<div key={i} style={{ marginTop: 16 }}>
        <h3>{list[0].students?.full_name ?? 'My attendance'}</h3>
        <p>Present {n('present')} · Late {n('late')} · Excused {n('excused')} · <b style={{ color: CHIP.absent }}>Absent {n('absent')}</b> · Attendance rate {rate}%</p>
        <table><thead><tr><th>Date</th><th>First call</th><th>Second call</th></tr></thead><tbody>
          {list.map(r => <tr key={r.date}><td>{new Date(r.date + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
            <td style={{ color: CHIP[r.status], fontWeight: 700, textTransform: 'capitalize' }}>{r.status}</td>
            <td style={{ color: CHIP[second[r.student_id + r.date]] ?? '#555', fontWeight: 700, textTransform: 'capitalize' }}>{second[r.student_id + r.date] ?? '-'}</td></tr>)}
        </tbody></table></div>)
    })}</div>)
}

export default function Attendance({ role, userId }: { role: Role; userId: string }) {
  return STAFF.includes(role) ? <Register userId={userId} role={role} /> : <FamilyView />
}