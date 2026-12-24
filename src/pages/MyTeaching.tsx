import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { subjectsFor } from '../lib/subjects'

const STREAMS = ['Science', 'Commercial', 'Arts']
type Group = { label: string; items: any[] }
const LABEL: Record<string, string> = { pending: 'Waiting for the Principal', approved: 'Approved', rejected: 'Not approved', withdrawn: 'Withdrawn' }

// A teacher chooses the section and the subjects they teach, and sends them to the Principal of that section.
export default function MyTeaching({ userId }: { userId: string }) {
  const [level, setLevel] = useState<'JSS' | 'SSS'>('JSS')
  const [groups, setGroups] = useState<Group[]>([])
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [rows, setRows] = useState<any[]>([])
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)

  async function load() {
    const { data, error } = await supabase.from('teacher_subjects').select('id, level, status, subject_id, subjects(name)').eq('teacher_id', userId).order('level')
    if (error) { setMsg('This screen is not ready yet. The school needs to finish an update.'); return }
    setRows(data ?? [])
  }
  useEffect(() => { load() }, [userId])

  useEffect(() => {
    let live = true
    async function build(): Promise<Group[]> {
      if (level === 'JSS') return [{ label: '', items: ((await subjectsFor('JSS')) ?? []) as any[] }]
      const lists: any[][] = await Promise.all(STREAMS.map(st => subjectsFor('SSS 1', st).then(r => (r ?? []) as any[])))
      const common = lists[0].filter(x => lists.every(l => l.some(y => y.id === x.id)))
      const ids = new Set(common.map(x => x.id))
      const out: Group[] = [{ label: 'Core subjects', items: common }]
      STREAMS.forEach((st, i) => { const items = lists[i].filter(x => !ids.has(x.id)); if (items.length) out.push({ label: st, items }) })
      return out
    }
    build().then(g => { if (live) { setGroups(g); setTicked(new Set()) } })
    return () => { live = false }
  }, [level])

  const have = (id: any) => rows.find(r => r.level === level && String(r.subject_id) === String(id) && (r.status === 'pending' || r.status === 'approved'))
  const toggle = (id: string) => setTicked(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })

  async function send() {
    if (!ticked.size) { setMsg('Tick at least one subject you teach.'); return }
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('request_teaching', { p_level: level, p_subjects: Array.from(ticked).map(Number) })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    setMsg('Sent. The Principal of the section will approve it.'); setTicked(new Set()); load()
  }
  async function withdraw(id: string) {
    if (!confirm('Stop teaching this subject?')) return
    const { error } = await supabase.rpc('withdraw_teaching', { p_id: id })
    if (error) setMsg(error.message); else load()
  }

  const mine = rows.filter(r => r.status !== 'withdrawn')
  return (<>
    <div className="card">
      <h2>My teaching</h2>
      <p className="muted">Choose the section where you teach, tick the subjects, and send. If you teach in both JSS and SSS, do this once for each section. The Principal of that section approves it, and then you see that section's pupils.</p>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <select value={level} onChange={e => setLevel(e.target.value as 'JSS' | 'SSS')}><option value="JSS">JSS</option><option value="SSS">SSS</option></select>
      </div>
      {groups.map(g => (
        <div key={g.label || 'all'} style={{ marginTop: 10 }}>
          {g.label && <div style={{ fontWeight: 600, marginBottom: 4 }}>{g.label}</div>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>
            {g.items.map(x => {
              const h = have(x.id)
              return (<label key={g.label + x.id} style={{ opacity: h ? 0.6 : 1 }}>
                <input type="checkbox" disabled={!!h} checked={!!h || ticked.has(String(x.id))} onChange={() => toggle(String(x.id))} /> {x.name}{h ? ` (${h.status === 'approved' ? 'approved' : 'waiting'})` : ''}
              </label>)
            })}
          </div>
        </div>
      ))}
      <div style={{ marginTop: 12 }}><button className="primary" disabled={busy} onClick={send}>{busy ? 'Sending...' : `Send ${level} request`}</button></div>
      {msg && <p className="muted" style={{ marginTop: 8 }}>{msg}</p>}
    </div>
    <div className="card">
      <h3>My requests</h3>
      {mine.length === 0 ? <p className="muted">Nothing sent yet.</p> : (
        <table><thead><tr><th>Section</th><th>Subject</th><th>Status</th><th></th></tr></thead><tbody>
          {mine.map(r => (<tr key={r.id}><td>{r.level}</td><td>{r.subjects?.name}</td><td>{LABEL[r.status] ?? r.status}</td>
            <td>{(r.status === 'pending' || r.status === 'approved') && <button onClick={() => withdraw(r.id)}>Withdraw</button>}</td></tr>))}
        </tbody></table>)}
    </div>
  </>)
}