import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'
import { subjectsFor, levelOf } from '../lib/subjects'
import { myTeaching, onlyMine, Teaching } from '../lib/teaching'

const CAN_TEACH: Role[] = ['teacher', 'vice_principal', 'principal']
const MAX = 10 * 1024 * 1024
const safe = (n: string) => n.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80)

export default function LessonNotes({ role, userId }: { role: Role; userId: string }) {
  const canTeach = CAN_TEACH.includes(role)
  const blank = { title: '', class_name: '', subject_id: '', lesson_id: '', body: '' }
  const [f, setF] = useState(blank); const [file, setFile] = useState<File | null>(null); const [fileKey, setFileKey] = useState(0)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState<any[]>([]); const [classes, setClasses] = useState<string[]>([])
  const [subjects, setSubjects] = useState<any[]>([]); const [lessons, setLessons] = useState<any[]>([])

  const load = async () => {
    const { data } = await supabase.from('lesson_notes').select('*, subjects(name), online_lessons(title)').order('created_at', { ascending: false }).limit(100)
    setNotes(data ?? [])
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    if (canTeach) supabase.from('students').select('class_name').then(({ data }) =>
      setClasses(Array.from(new Set((data ?? []).map(r => r.class_name).filter(Boolean))).sort() as string[]))
  }, [])
  const [tch, setTch] = useState<Teaching>({ any: false, JSS: null, SSS: null })
  useEffect(() => { myTeaching(role, userId).then(setTch) }, [role, userId])
  useEffect(() => { if (canTeach) subjectsFor(f.class_name).then(l => setSubjects(onlyMine((l ?? []) as any[], levelOf(f.class_name) as any, tch))) }, [f.class_name, tch])
  useEffect(() => {
    if (!canTeach || !f.class_name) { setLessons([]); return }
    supabase.from('online_lessons').select('id, title, starts_at').eq('class_name', f.class_name)
      .order('starts_at', { ascending: false }).limit(30).then(({ data }) => setLessons(data ?? []))
  }, [f.class_name])

  async function save() {
    if (!f.title.trim() || !f.class_name) return setMsg('Enter a title and choose the class.')
    if (!f.body.trim() && !file) return setMsg('Type some notes or attach a file.')
    if (file && file.size > MAX) return setMsg('The file is larger than 10 MB. Compress it or split it.')
    setBusy(true)
    let path: string | null = null
    if (file) {
      path = `${crypto.randomUUID()}-${safe(file.name)}`
      const up = await supabase.storage.from('lesson-notes').upload(path, file, { contentType: file.type || undefined })
      if (up.error) { setBusy(false); return setMsg(up.error.message) }
    }
    const { error } = await supabase.from('lesson_notes').insert({
      title: f.title.trim(), class_name: f.class_name, subject_id: f.subject_id ? +f.subject_id : null,
      lesson_id: f.lesson_id || null, body: f.body.trim() || null, file_path: path, file_name: file?.name ?? null, teacher_id: userId })
    setBusy(false)
    if (error) {
      if (path) await supabase.storage.from('lesson-notes').remove([path])
      return setMsg(error.message)
    }
    setF(blank); setFile(null); setFileKey(k => k + 1); setMsg('Notes published. Pupils and parents of that class can now read them.'); load()
  }
  async function open(n: any) {
    const { data, error } = await supabase.storage.from('lesson-notes').createSignedUrl(n.file_path, 300)
    if (error || !data) return setMsg(error?.message ?? 'Could not open the file.')
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  async function remove(n: any) {
    if (!confirm('Delete these notes?')) return
    const { error } = await supabase.from('lesson_notes').delete().eq('id', n.id)
    if (error) return setMsg(error.message)
    if (n.file_path) await supabase.storage.from('lesson-notes').remove([n.file_path])
    load()
  }
  return (<>
    {canTeach && <div className="card"><h2>Add lesson notes</h2>
      <input placeholder="Title, for example Algebra: simultaneous equations" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} />
      <select value={f.class_name} onChange={e => setF({ ...f, class_name: e.target.value, subject_id: '', lesson_id: '' })}><option value="">Class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>
      <select value={f.subject_id} onChange={e => setF({ ...f, subject_id: e.target.value })}><option value="">Subject (optional)</option>{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <select value={f.lesson_id} onChange={e => setF({ ...f, lesson_id: e.target.value })}><option value="">Link to a lesson (optional)</option>
        {lessons.map(l => <option key={l.id} value={l.id}>{l.title} ({new Date(l.starts_at).toLocaleDateString('en-GB')})</option>)}</select>
      <textarea rows={6} style={{ width: '100%' }} placeholder="Type the notes here (optional if you attach a file)" value={f.body} onChange={e => setF({ ...f, body: e.target.value })} />
      <div><input key={fileKey} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.jpg,.jpeg,.png" onChange={e => setFile(e.target.files?.[0] ?? null)} /> <small>PDF, Word, PowerPoint or image, up to 10 MB</small></div>
      <button className="primary" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Publish notes'}</button><p>{msg}</p></div>}
    <div className="card"><h2>Lesson notes</h2>
      {notes.length === 0 && <p>No notes have been published yet.</p>}
      {notes.map(n => <div key={n.id} style={{ borderBottom: '1px solid #e3e6ec', padding: '10px 0' }}>
        <b>{n.title}</b><br />
        <small>{n.class_name}{n.subjects?.name ? ` · ${n.subjects.name}` : ''}{n.online_lessons?.title ? ` · Lesson: ${n.online_lessons.title}` : ''} · {new Date(n.created_at).toLocaleDateString('en-GB')}</small>
        {n.body && <p style={{ whiteSpace: 'pre-wrap' }}>{n.body}</p>}
        <div>{n.file_path && <button onClick={() => open(n)}>Open file{n.file_name ? ` (${n.file_name})` : ''}</button>}{' '}
          {canTeach && (n.teacher_id === userId || role !== 'teacher') && <button onClick={() => remove(n)}>Delete</button>}</div></div>)}
      {!canTeach && <p>{msg}</p>}</div></>)
}