import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

// Exam officer, principal and vice principal: tell guardians that a class's published results are ready.
export default function NotifyParents() {
  const [classes, setClasses] = useState<string[]>([])
  const [cls, setCls] = useState('')
  const [year, setYear] = useState(new Date().getFullYear())
  const [term, setTerm] = useState(1)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    supabase.from('students').select('class_name').then(({ data }) =>
      setClasses(Array.from(new Set((data ?? []).map((r: any) => r.class_name).filter(Boolean))).sort() as string[]))
  }, [])

  async function send() {
    if (!cls) return setMsg({ ok: false, text: 'Choose a class.' })
    if (!confirm(`Send results alerts to the parents of ${cls}, Term ${term} ${year}? Each parent is told once.`)) return
    setBusy(true); setMsg(null)
    const { data, error } = await supabase.rpc('send_results_alerts', { p_class: cls, p_year: year, p_term: term })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: error.message })
    const n = Number(data ?? 0)
    setMsg({ ok: true, text: n === 0
      ? 'No new alerts. Either all parents were told already, or no pupil has every result for this term published yet.'
      : `${n} parent alert${n === 1 ? '' : 's'} queued.` })
  }

  return (
    <div className="card">
      <h2>Notify parents of results</h2>
      <p style={{ maxWidth: 640 }}>A parent is told only when every result of the pupil for that term is published. The message gives the average and how many subjects are below 50, never the individual marks. Pressing the button twice does not send twice.</p>
      <select value={cls} onChange={e => setCls(e.target.value)}>
        <option value="">Class</option>{classes.map(c => <option key={c}>{c}</option>)}
      </select>
      <select value={term} onChange={e => setTerm(Number(e.target.value))}>
        {[1, 2, 3].map(t => <option key={t} value={t}>Term {t}</option>)}
      </select>
      <input type="number" value={year} onChange={e => setYear(Number(e.target.value))} style={{ width: 100 }} />
      <button className="primary" onClick={send} disabled={busy}>{busy ? 'Sending...' : 'Send results alerts'}</button>
      {msg && <p className={msg.ok ? '' : 'err'}>{msg.text}</p>}
    </div>
  )
}