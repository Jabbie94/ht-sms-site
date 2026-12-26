import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'
import LessonNotes from './LessonNotes'
import LessonRegister from './LessonRegister'
import { levelOf } from '../lib/subjects'
import { myTeaching, onlyMine, Teaching } from '../lib/teaching'

const CAN_TEACH: Role[] = ['teacher', 'vice_principal', 'principal']
const fmt = (iso: string) => new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })

async function subjectsOf(cls: string): Promise<any[]> {
  const a = await supabase.rpc('subjects_for_class', { cls })
  if (!a.error) return a.data ?? []
  return (await supabase.from('subjects').select('*').order('name')).data ?? []
}

export default function Lessons({ role, userId }: { role: Role; userId: string }) {
  const canTeach = CAN_TEACH.includes(role)
  const blank = { title: '', class_name: '', subject_id: '', mode: 'in_person', starts: '', minutes: 40, url: '', notes: '' }
  const [f, setF] = useState(blank); const [msg, setMsg] = useState('')
  const [lessons, setLessons] = useState<any[]>([]); const [classes, setClasses] = useState<string[]>([]); const [subjects, setSubjects] = useState<any[]>([])
  const [att, setAtt] = useState<Record<string, { name: string; status: string }[]>>({})
  const [register, setRegister] = useState<any>(null)

  const load = async () => {
    const { data } = await supabase.from('online_lessons').select('*, subjects(name)').order('starts_at', { ascending: false }).limit(100)
    setLessons(data ?? [])
    if (!canTeach) {
      const r = await supabase.from('lesson_attendance').select('lesson_id, status, students(full_name)')
      const m: Record<string, { name: string; status: string }[]> = {}
      ;(r.data ?? []).forEach((x: any) => { (m[x.lesson_id] = m[x.lesson_id] ?? []).push({ name: x.students?.full_name ?? 'My child', status: x.status }) })
      setAtt(m)
    }
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    if (canTeach) supabase.from('students').select('class_name').then(({ data }: any) =>
      setClasses(Array.from(new Set((data ?? []).map((r: any) => r.class_name).filter(Boolean))).sort() as string[]))
  }, [])
  const [tch, setTch] = useState<Teaching>({ any: false, JSS: null, SSS: null })
  useEffect(() => { myTeaching(role, userId).then(setTch) }, [role, userId])
  useEffect(() => { if (canTeach) subjectsOf(f.class_name).then(l => setSubjects(onlyMine(l, levelOf(f.class_name) as any, tch))) }, [f.class_name, tch])

  function stateOf(l: any) {
    if (l.status === 'finished') return 'Finished'
    if (l.status === 'cancelled') return 'Cancelled'
    const now = Date.now(), s = new Date(l.starts_at).getTime(), e = new Date(l.ends_at).getTime()
    return now < s ? 'Upcoming' : now <= e ? 'Live now' : (canTeach ? 'Time over' : 'Ended')
  }
  function makeRoom() {
    if (!f.class_name) return setMsg('Choose the class first.')
    setF({ ...f, url: `https://meet.jit.si/HillTop-${f.class_name.replace(/[^A-Za-z0-9]/g, '')}-${crypto.randomUUID().slice(0, 8)}` })
  }
  async function save() {
    if (!f.title || !f.class_name || !f.starts) return setMsg('Title, class and start time are required.')
    if (f.mode === 'online' && !/^https:\/\//i.test(f.url.trim())) return setMsg('An online lesson needs a meeting link that starts with https://')
    const start = new Date(f.starts), end = new Date(start.getTime() + f.minutes * 60000)
    const { error } = await supabase.from('online_lessons').insert({
      title: f.title, class_name: f.class_name, subject_id: f.subject_id ? +f.subject_id : null, mode: f.mode,
      starts_at: start.toISOString(), ends_at: end.toISOString(), meeting_url: f.mode === 'online' ? f.url.trim() : null,
      notes: f.notes || null, teacher_id: userId })
    if (error) return setMsg(error.message)
    setF(blank); setMsg('Lesson scheduled. Pupils and parents of that class can see it.'); load()
  }
  async function remove(id: string) {
    if (!confirm('Delete this lesson and its attendance?')) return
    const { error } = await supabase.from('online_lessons').delete().eq('id', id)
    if (error) setMsg(error.message)
    load()
  }
  return (<>
    {canTeach && <div className="card"><h2>Schedule a lesson</h2>
      <input placeholder="Lesson title" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
      <select value={f.mode} onChange={e => setF({ ...f, mode: e.target.value })}><option value="in_person">In school</option><option value="online">Online</option></select>
      <select value={f.class_name} onChange={e => setF({ ...f, class_name: e.target.value, subject_id: '' })}><option value="">Class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>
      <select value={f.subject_id} onChange={e => setF({ ...f, subject_id: e.target.value })}><option value="">Subject (optional)</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <input type="datetime-local" value={f.starts} onChange={e => setF({ ...f, starts: e.target.value })} />
      <select value={f.minutes} onChange={e => setF({ ...f, minutes: +e.target.value })}>{[30, 40, 60, 90].map(m => <option key={m} value={m}>{m} minutes</option>)}</select>
      {f.mode === 'online' && <><input placeholder="Meeting link (https://...)" value={f.url} onChange={e => setF({ ...f, url: e.target.value })} /><button onClick={makeRoom}>Create a Jitsi room</button></>}
      <input placeholder="Notes for pupils (optional)" value={f.notes} onChange={e => setF({ ...f, notes: e.target.value })} />
      <button className="primary" onClick={save}>Schedule lesson</button><p>{msg}</p></div>}

    {register && <LessonRegister lesson={register} onClose={() => setRegister(null)}
      onFinished={() => { setRegister(null); setMsg('Lesson finished. Parents have been alerted.'); load() }} />}

    <div className="card"><h2>Lessons</h2>
      {!canTeach && msg && <p>{msg}</p>}
      {lessons.length === 0 && <p>No lessons have been scheduled yet.</p>}
      {lessons.length > 0 && <table><thead><tr><th>When</th><th>Lesson</th><th>Class</th><th>Status</th>{!canTeach && <th>My child</th>}<th></th></tr></thead><tbody>
        {lessons.map(l => { const st = stateOf(l); const mine = canTeach && (l.teacher_id === userId || role !== 'teacher'); return <tr key={l.id}>
          <td>{fmt(l.starts_at)}</td>
          <td><b>{l.title}</b>{l.subjects?.name ? <><br />{l.subjects.name}</> : null}<br /><small>{l.mode === 'online' ? 'Online' : 'In school'}</small>{l.notes ? <><br /><small>{l.notes}</small></> : null}</td>
          <td>{l.class_name}</td>
          <td style={{ fontWeight: 700, color: st === 'Live now' ? '#166534' : undefined }}>{st}</td>
          {!canTeach && <td>{(att[l.id] ?? []).map((a, i) => <div key={i} style={{ textTransform: 'capitalize' }}>{a.name}: <b>{a.status}</b></div>)}
            {!(att[l.id] ?? []).length && <small>{l.status === 'finished' ? 'Not recorded' : '-'}</small>}</td>}
          <td>{l.mode === 'online' && l.meeting_url && l.status === 'scheduled' && (/^https:\/\//i.test(l.meeting_url) ? <a href={l.meeting_url} target="_blank" rel="noopener noreferrer">Join lesson</a> : <small>(link not valid)</small>)}{' '}
            {mine && l.status !== 'cancelled' && <button onClick={() => setRegister(l)}>Attendance</button>}{' '}
            {mine && <button onClick={() => remove(l.id)}>Delete</button>}</td></tr> })}
      </tbody></table>}</div>
    <LessonNotes role={role} userId={userId} /></>)
}