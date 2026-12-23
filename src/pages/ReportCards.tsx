import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { buildReportPdf, isSSS } from '../lib/reportData'

export default function ReportCards() {
  const [students, setStudents] = useState<any[]>([])
  const [cls, setCls] = useState(''); const [year, setYear] = useState(new Date().getFullYear())
  const [pick, setPick] = useState<Record<string, boolean>>({}); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  useEffect(() => {
    supabase.from('students').select('id, full_name, reg_no, class_name, stream')
      .order('class_name').order('full_name').then(({ data }: any) => setStudents(data ?? []))
  }, [])
  const classes = useMemo(() => Array.from(new Set(students.map(s => s.class_name).filter(isSSS))) as string[], [students])
  const shown = students.filter(s => s.class_name === cls)
  const chosen = shown.filter(s => pick[s.id])
  async function make() {
    if (!chosen.length) return setMsg('Tick at least one pupil.')
    setBusy(true); setMsg('')
    try {
      const pdf = await buildReportPdf(chosen.map(s => s.id), year, setMsg)
      if (!pdf) return setMsg('No report card could be prepared.')
      pdf.save(`Report-cards-${cls.replace(/\s+/g, '')}-${year}.pdf`)
      setMsg(`${chosen.length} report card(s) generated. Only published results are included. Print on A4 landscape.`)
    } catch (e: any) { setMsg(e.message ?? 'Could not generate the report cards.') }
    finally { setBusy(false) }
  }
  return (<div className="card"><h2>SSS report cards</h2>
    <select value={cls} onChange={e => { setCls(e.target.value); setPick({}) }}><option value="">Choose class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>{' '}
    <input type="number" style={{ width: 90 }} value={year} onChange={e => setYear(+e.target.value)} />{' '}
    {cls && <button onClick={() => { const n: Record<string, boolean> = {}; shown.forEach(s => (n[s.id] = true)); setPick(n) }}>Tick all</button>}{' '}
    <button className="primary" disabled={busy || !chosen.length} onClick={make}>{busy ? 'Working...' : `Generate PDF (${chosen.length})`}</button>
    <p>{msg}</p>
    {cls && <table><thead><tr><th></th><th>Reg. no.</th><th>Name</th><th>Stream</th></tr></thead><tbody>
      {shown.map(s => <tr key={s.id}>
        <td><input type="checkbox" checked={!!pick[s.id]} onChange={e => setPick({ ...pick, [s.id]: e.target.checked })} /></td>
        <td>{s.reg_no}</td><td>{s.full_name}</td>
        <td>{s.stream ?? <b style={{ color: '#b91c1c' }}>Set the stream first</b>}</td></tr>)}
    </tbody></table>}
    <p><small>JSS report cards will be added when the JSS template is supplied.</small></p></div>)
}