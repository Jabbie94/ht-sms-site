import LessonNotes from './LessonNotes'
import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'
import { subjectsFor } from '../lib/subjects'

const CAN_TEACH: Role[] = ['teacher', 'vice_principal', 'principal']
const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
function stateOf(l: any) {
  const now = Date.now(), s = new Date(l.starts_at).getTime(), e = new Date(l.ends_at).getTime()
  return now < s ? 'Upcoming' : now <= e ? 'Live now' : 'Ended'
}

export default function Lessons({ role, userId }: { role: Role; userId: string }) {
  const canTeach = CAN_TEACH.includes(role)
  const blank = { title: '', class_name: '', subject_id: '', starts: '', minutes: 40, url: '', notes: '' }
  const [f, setF] = useState(blank); const [msg, setMsg] = useState('')
  const [lessons, setLessons] = useState<any[]>([]); const [classes, setClasses] = useState<string[]>([]); const [subjects, setSubjects] = useState<any[]>([])
  const load = async () => {
    const { data } = await supabase.from('online_lessons').select('*, subjects(name)').order('starts_at', { ascending: false }).limit(100)
    setLessons(data ?? [])
  }
  useEffect(() => { load() }, [])
  useEffect(() => { if (canTeach) supabase.from('students').select('class_name').then(({ data }) => setClasses(Array.from(new Set((data ?? []).map(r => r.class_name).filter(Boolean))).sort() as string[])) }, [])
  useEffect(() => { if (canTeach) subjectsFor(f.class_name).then(setSubjects) }, [f.class_name])

  function makeRoom() {
    if (!f.class_name) return setMsg('Choose the class first.')
    const room = `HillTop-${f.class_name.replace(/[^A-Za-z0-9]/g, '')}-${crypto.randomUUID().slice(0, 8)}`
    setF({ ...f, url: `https://meet.jit.si/${room}` })
  }
  async function save() {
    if (!f.title || !f.class_name || !f.starts || !f.url) return setMsg('Title, class, start time and meeting link are required.')
    if (!/^https:\/\//i.test(f.url.trim())) return setMsg('The meeting link must start with https://')
    const start = new Date(f.starts), end = new Date(start.getTime() + f.minutes * 60000)
    const { error } = await supabase.from('online_lessons').insert({
      title: f.title, class_name: f.class_name, subject_id: f.subject_id ? +f.subject_id : null,
      starts_at: start.toISOString(), ends_at: end.toISOString(), meeting_url: f.url.trim(), notes: f.notes || null, teacher_id: userId })
    if (error) return setMsg(error.message)
    setF(blank); setMsg('Lesson scheduled. Pupils and parents of that class can now see it.'); load()
  }
  async function remove(id: string) {
    if (!confirm('Delete this lesson?')) return
    const { error } = await supabase.from('online_lessons').delete().eq('id', id)
    if (error) setMsg(error.message)
    load()
  }
  return (<>
    {canTeach && <div className="card"><h2>Schedule an online lesson</h2>
      <input placeholder="Lesson title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
      <select value={f.class_name} onChange={e => setF({ ...f, class_name: e.target.value, subject_id: '' })}><option value="">Class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>
      <select value={f.subject_id} onChange={e => setF({ ...f, subject_id: e.target.value })}><option value="">Subject (optional)</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <input type="datetime-local" value={f.starts} onChange={e => setF({ ...f, starts: e.target.value })} />
      <select value={f.minutes} onChange={e => setF({ ...f, minutes: +e.target.value })}>{[30, 40, 60, 90].map(m => <option key={m} value={m}>{m} minutes</option>)}</select>
      <input placeholder="Meeting link (https://...)" value={f.url} onChange={e => setF({ ...f, url: e.target.value })} />
      <button onClick={makeRoom}>Create a Jitsi room</button>
      <input placeholder="Notes for pupils (optional)" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      <button className="primary" onClick={save}>Schedule lesson</button><p>{msg}</p></div>}
    <div className="card"><h2>Online lessons</h2>
      {lessons.length === 0 && <p>No online lessons have been scheduled yet.</p>}
      {lessons.length > 0 && <table><thead><tr><th>When</th><th>Lesson</th><th>Class</th><th>Status</th><th></th></tr></thead><tbody>
        {lessons.map(l => { const st = stateOf(l); return <tr key={l.id}>
          <td>{fmt(l.starts_at)}</td>
          <td><b>{l.title}</b>{l.subjects?.name ? <><br />{l.subjects.name}</> : null}{l.notes ? <><br /><small>{l.notes}</small></> : null}</td>
          <td>{l.class_name}</td>
          <td style={{ fontWeight: 700, color: st === 'Live now' ? '#166534' : undefined }}>{st}</td>
          <td>{st !== 'Ended' && <a href={l.meeting_url} target="_blank" rel="noopener noreferrer">Join lesson</a>}{' '}
            {canTeach && (l.teacher_id === userId || role !== 'teacher') && <button onClick={() => remove(l.id)}>Delete</button>}</td></tr> })}
      </tbody></table>}</div><LessonNotes role={role} userId={userId} /></>)
}