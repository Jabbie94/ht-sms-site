import { Fragment, useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'

const BUCKET = 'exam-questions'
const MAX_BYTES = 10 * 1024 * 1024
const STATUS: Record<string, [string, string]> = {
  submitted: ['Waiting for the Exam Officer', '#92400e'],
  changes_requested: ['Sent back for changes', '#b91c1c'],
  accepted: ['Accepted', '#166534'],
  superseded: ['Replaced by a newer version', '#6b7280'],
}
const clean = (n: string) => n.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80)
const yearNow = new Date().getFullYear()

// Teachers send exam question papers and marking schemes. The Exam Officer reviews them. Leaders can read their own section.
export default function ExamPapers({ role, userId }: { role: string; userId: string }) {
  const isTeacher = role === 'teacher'; const isOfficer = role === 'exam_officer'
  const [year, setYear] = useState(yearNow); const [term, setTerm] = useState(1)
  const [rows, setRows] = useState<any[]>([]); const [missing, setMissing] = useState<any[]>([])
  const [due, setDue] = useState<Record<string, string>>({})
  const [mine, setMine] = useState<{ level: string; subject_id: number; name: string }[]>([])
  const [classes, setClasses] = useState<{ class_name: string }[]>([])
  const [history, setHistory] = useState(false)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  // form
  const [pair, setPair] = useState(''); const [cls, setCls] = useState(''); const [kind, setKind] = useState('End of term exam')
  const [doc, setDoc] = useState('Question paper'); const [note, setNote] = useState(''); const [file, setFile] = useState<File | null>(null)
  // review
  const [reviewing, setReviewing] = useState<string | null>(null); const [rnote, setRnote] = useState('')
  const [fLevel, setFLevel] = useState(''); const [fStatus, setFStatus] = useState('')

  async function load() {
    setMsg('')
    const a = await supabase.rpc('my_exam_papers', { p_year: year, p_term: term, p_history: history })
    if (a.error) { setMsg('This screen is not ready yet. The school needs to run exam_papers.sql.'); return }
    setRows(a.data ?? [])
    const d = await supabase.rpc('paper_deadlines', { p_year: year, p_term: term })
    const m: Record<string, string> = {}; (d.data ?? []).forEach((x: any) => (m[x.level] = x.due_on)); setDue(m)
    if (!isTeacher) { const mm = await supabase.rpc('missing_exam_papers', { p_year: year, p_term: term }); setMissing(mm.data ?? []) }
  }
  useEffect(() => { load() /* eslint-disable-next-line */ }, [year, term, history])

  useEffect(() => {
    if (!isTeacher) return
    supabase.from('teacher_subjects').select('level, subject_id, subjects(name)').eq('teacher_id', userId).eq('status', 'approved')
      .then(({ data }: any) => setMine((data ?? []).map((r: any) => ({ level: r.level, subject_id: r.subject_id, name: r.subjects?.name ?? '' }))))
    supabase.from('students').select('class_name').then(({ data }: any) => {
      const u = Array.from(new Set((data ?? []).map((r: any) => r.class_name).filter(Boolean))) as string[]
      setClasses(u.sort().map(c => ({ class_name: c })))
    })
  }, [isTeacher, userId])

  const chosen = pair ? mine.find(m => `${m.level}|${m.subject_id}` === pair) : undefined
  const classOptions = classes.filter(c => chosen && c.class_name.toUpperCase().startsWith(chosen.level))

  async function submit() {
    if (!chosen) { setMsg('Choose the subject.'); return }
    if (!file) { setMsg('Choose the file to send.'); return }
    if (!/\.(pdf|docx?)$/i.test(file.name)) { setMsg('Only PDF or Word files can be sent.'); return }
    if (file.size > MAX_BYTES) { setMsg('The file is larger than 10 MB. Reduce its size and try again.'); return }
    setBusy(true); setMsg('')
    const path = `${userId}/${crypto.randomUUID()}-${clean(file.name)}`
    const up = await supabase.storage.from(BUCKET).upload(path, file, { upsert: false })
    if (up.error) { setBusy(false); setMsg(up.error.message); return }
    const { error } = await supabase.rpc('submit_exam_paper', {
      p_level: chosen.level, p_class: cls || null, p_subject: chosen.subject_id, p_year: year, p_term: term, p_kind: kind, p_doc: doc,
      p_path: path, p_name: file.name.slice(-150), p_size: file.size, p_note: note || null })
    setBusy(false)
    if (error) { await supabase.storage.from(BUCKET).remove([path]); setMsg(error.message); return }
    setMsg('Sent to the Exam Officer.'); setFile(null); setNote(''); load()
  }

  async function open(path: string) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60)
    if (error || !data) { setMsg(error?.message ?? 'The file could not be opened.'); return }
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  async function review(id: string, decision: 'accepted' | 'changes_requested') {
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('review_exam_paper', { p_id: id, p_decision: decision, p_note: rnote || null })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    setReviewing(null); setRnote(''); load()
  }
  async function setDeadline(level: string, value: string) {
    const { error } = await supabase.rpc('set_paper_deadline', { p_year: year, p_term: term, p_level: level, p_due: value || null })
    if (error) setMsg(error.message); else { setMsg('Deadline saved.'); load() }
  }

  const shown = useMemo(() => rows.filter(r => (!fLevel || r.level === fLevel) && (!fStatus || r.status === fStatus)), [rows, fLevel, fStatus])
  const today = new Date().toLocaleDateString('en-CA')
  const late = (r: any) => due[r.level] && r.submitted_at && r.submitted_at.slice(0, 10) > due[r.level]

  return (<div className="card">
    <h2>Exam papers</h2>
    <p className="muted">{isTeacher
      ? 'Send your question paper and marking scheme to the Exam Officer here. Only you and the Exam Officer can open your files. Send PDF or Word files, up to 10 MB each.'
      : isOfficer ? 'Review the papers teachers send. Accept a paper, or send it back with a note. Papers are confidential and open only through a link that lasts one minute.'
      : 'Papers sent by the teachers of your section. You can read them but not change them.'}</p>
    <select value={term} onChange={e => setTerm(+e.target.value)}>{[1, 2, 3].map(t => <option key={t} value={t}>Term {t}</option>)}</select>{' '}
    <input type="number" style={{ width: 90 }} value={year} onChange={e => setYear(+e.target.value)} />
    {msg && <p>{msg}</p>}

    {Object.keys(due).length > 0 && <p>{Object.entries(due).map(([l, d]) => <span key={l} style={{ marginRight: 16 }}>Deadline {l}: <b>{new Date(d + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</b>{d < today ? ' (passed)' : ''}</span>)}</p>}
    {isOfficer && <p>Set deadline: {['JSS', 'SSS'].map(l => <span key={l} style={{ marginRight: 14 }}>{l} <input type="date" value={due[l] ?? ''} onChange={e => setDeadline(l, e.target.value)} /></span>)}</p>}

    {isTeacher && <div style={{ border: '1px solid #ddd', borderRadius: 8, padding: 12, margin: '10px 0' }}>
      <b>Send a paper</b>
      {mine.length === 0 && <p>You have no approved subject yet. Choose your subjects under My teaching and wait for the Principal to approve them.</p>}
      {mine.length > 0 && <>
        <p><select value={pair} onChange={e => { setPair(e.target.value); setCls('') }}><option value="">Choose subject</option>
          {mine.map(m => <option key={`${m.level}|${m.subject_id}`} value={`${m.level}|${m.subject_id}`}>{m.name} ({m.level})</option>)}</select>{' '}
          <select value={cls} onChange={e => setCls(e.target.value)}><option value="">All classes of this section</option>{classOptions.map(c => <option key={c.class_name}>{c.class_name}</option>)}</select>{' '}
          <select value={kind} onChange={e => setKind(e.target.value)}>{['End of term exam', 'Class test', 'Mock exam'].map(k => <option key={k}>{k}</option>)}</select>{' '}
          <select value={doc} onChange={e => setDoc(e.target.value)}>{['Question paper', 'Marking scheme'].map(k => <option key={k}>{k}</option>)}</select></p>
        <p><input type="file" accept=".pdf,.doc,.docx" onChange={e => setFile(e.target.files?.[0] ?? null)} /></p>
        <p><input style={{ width: '90%', maxWidth: 480 }} maxLength={500} placeholder="Note to the Exam Officer (optional)" value={note} onChange={e => setNote(e.target.value)} /></p>
        <p><button className="primary" disabled={busy} onClick={submit}>{busy ? 'Sending...' : 'Send to the Exam Officer'}</button></p>
        <p className="muted">Sending a new file for the same subject, class and type replaces your earlier one. The earlier file stays in the history.</p></>}
    </div>}

    <p>
      <select value={fLevel} onChange={e => setFLevel(e.target.value)}><option value="">All sections</option><option>JSS</option><option>SSS</option></select>{' '}
      <select value={fStatus} onChange={e => setFStatus(e.target.value)}><option value="">All statuses</option>{Object.entries(STATUS).filter(([k]) => history || k !== 'superseded').map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</select>{' '}
      <label><input type="checkbox" checked={history} onChange={e => setHistory(e.target.checked)} /> Show earlier versions</label>
    </p>
    {shown.length === 0 ? <p className="muted">No papers for this term yet.</p> :
      <table><thead><tr>{!isTeacher && <th>Teacher</th>}<th>Subject</th><th>Class</th><th>Type</th><th>Version</th><th>Sent</th><th>Status</th><th></th></tr></thead><tbody>
        {shown.map(r => <Fragment key={r.id}>
          <tr>
            {!isTeacher && <td>{r.teacher_name}</td>}
            <td>{r.subject_name} ({r.level})</td><td>{r.class_name ?? 'All'}</td>
            <td>{r.doc_type}<br /><small>{r.exam_kind}</small></td><td>{r.version}</td>
            <td>{new Date(r.submitted_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{late(r) && <b style={{ color: '#b91c1c' }}> (late)</b>}</td>
            <td style={{ color: STATUS[r.status]?.[1], fontWeight: 700 }}>{STATUS[r.status]?.[0] ?? r.status}
              {r.teacher_note && <><br /><small style={{ fontWeight: 400, color: '#444' }}>Teacher: {r.teacher_note}</small></>}
              {r.reviewer_note && <><br /><small style={{ fontWeight: 400, color: '#444' }}>Exam Officer: {r.reviewer_note}</small></>}</td>
            <td><button onClick={() => open(r.file_path)}>Open file</button>
              {isOfficer && r.status !== 'superseded' && <> <button onClick={() => { setReviewing(reviewing === r.id ? null : r.id); setRnote('') }}>Review</button></>}</td>
          </tr>
          {isOfficer && reviewing === r.id && <tr><td colSpan={8}>
            <input style={{ width: '70%' }} maxLength={500} placeholder="Note to the teacher (needed when you send it back)" value={rnote} onChange={e => setRnote(e.target.value)} />{' '}
            <button className="primary" disabled={busy} onClick={() => review(r.id, 'accepted')}>Accept</button>{' '}
            <button disabled={busy} onClick={() => review(r.id, 'changes_requested')}>Send back</button></td></tr>}
        </Fragment>)}
      </tbody></table>}

    {!isTeacher && <div style={{ marginTop: 16 }}>
      <b>Approved teachers who have not sent a question paper this term ({missing.length})</b>
      {missing.length === 0 ? <p className="muted">Everyone has sent a paper.</p> :
        <ul>{missing.map((m, i) => <li key={i}>{m.teacher_name}: {m.subject_name} ({m.level})</li>)}</ul>}
    </div>}
  </div>)
}