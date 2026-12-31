import { useEffect, useState } from 'react'
import { jsPDF } from 'jspdf'
import { supabase } from '../supabase'
import { SCHOOL } from '../school'
import { subjectsFor } from '../lib/subjects'
import { loadGradingScales, makeGrader, levelOfClass, Level } from '../lib/grading'
import {
  drawStatement, gradeMeaning, WASSCE_GRADES, drawTestimonialSSS, drawTestimonialJSS, drawTranscriptSSS, drawSchoolResult,
  Common, Person, TranscriptYear, TranscriptForm,
} from '../lib/leavingDocs'

type Pupil = { id: string; full_name: string; reg_no: string; class_name: string | null; stream: string | null; dob: string | null }
type Kind = 'TESTIMONIAL' | 'TRANSCRIPT' | 'WASSCE' | 'SCHOOL_RESULT' | 'BECE'
const CODE: Record<Kind, string> = { TESTIMONIAL: 'TST', TRANSCRIPT: 'TRN', WASSCE: 'WASSCE', SCHOOL_RESULT: 'RES', BECE: 'BECE' }
const RATINGS = ['Excellent', 'Very Good', 'Good', 'Fair']
const DEFAULT_PRINCIPAL: Record<Level, string> = { SSS: 'Mr. Kelfala Kamara', JSS: 'Mr. Abdul Turay' }
const ROMAN = ['I', 'II', 'III']

async function badgeUrl(): Promise<string | null> {
  try {
    const b = await (await fetch(SCHOOL.badge)).blob()
    return await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result as string); f.readAsDataURL(b) })
  } catch { return null }
}
const admittedOf = (reg: string) => { const m = /^[A-Za-z]+-(\d{4})-/.exec(reg ?? ''); return m ? Number(m[1]) : null }
const ordinal = (n: number) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
const keyOf = (s: string) => s.trim().toLowerCase()
const rateFor = (avg: number | null) => avg == null ? 'Good' : avg >= 75 ? 'Excellent' : avg >= 65 ? 'Very Good' : avg >= 50 ? 'Good' : 'Fair'
const formLabel = (cls: string, i: number) => { const m = /^SSS\s*([1-3])/i.exec(cls ?? ''); return m ? `SSS ${ROMAN[Number(m[1]) - 1]}` : `SSS ${ROMAN[i] ?? ''}` }

// Subject names in the school's own order for this class and stream
async function schoolSubjects(cls: string, stream: string | null): Promise<string[]> {
  const list = ((await subjectsFor(cls, stream ?? undefined)) ?? []) as any[]
  return list.map(x => String(x.name))
}
// Puts the subjects in the school's order; anything not in the school's list follows at the end
const inSchoolOrder = <T extends { subject: string }>(rows: T[], order: string[]) => {
  const pos = (s: string) => { const i = order.findIndex(o => keyOf(o) === keyOf(s)); return i < 0 ? 1e6 : i }
  return [...rows].sort((a, b) => pos(a.subject) - pos(b.subject))
}

// The exam officer or the Principal prints the leaving documents here.
export default function LeavingDocs() {
  const [section, setSection] = useState<Level>('SSS')
  const [list, setList] = useState<Pupil[]>([])
  const [q, setQ] = useState('')
  const [principal, setPrincipal] = useState<Record<Level, string>>(() => {
    try { return { SSS: localStorage.getItem('ht_principal_SSS') || DEFAULT_PRINCIPAL.SSS, JSS: localStorage.getItem('ht_principal_JSS') || DEFAULT_PRINCIPAL.JSS } } catch { return DEFAULT_PRINCIPAL }
  })
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [edit, setEdit] = useState<Pupil | null>(null)
  const [tst, setTst] = useState<Pupil | null>(null)

  const setName = (v: string) => { setPrincipal(p => ({ ...p, [section]: v })); try { localStorage.setItem('ht_principal_' + section, v) } catch { /* optional */ } }

  async function load() {
    let query = supabase.from('students').select('id, full_name, reg_no, class_name, stream, dob').order('full_name').limit(60)
    if (q.trim()) query = query.or(`full_name.ilike.%${q.trim()}%,reg_no.ilike.%${q.trim()}%`)
    else query = query.ilike('class_name', `${section} 3%`)
    const { data, error } = await query
    if (error) { setMsg(error.message); return }
    setList((data ?? []) as Pupil[])
  }
  useEffect(() => { load(); setTst(null); setEdit(null) }, [section])

  async function common(p: Pupil, kind: Kind): Promise<Common> {
    const r = await supabase.rpc('issue_document', { p_student: p.id, p_type: kind })
    if (r.error) throw new Error(r.error.message.includes('does not exist') ? 'This screen is not ready yet. The school needs to finish an update.' : r.error.message)
    const issued = new Date()
    const person: Person = { name: p.full_name, regNo: p.reg_no, admitted: admittedOf(p.reg_no), className: p.class_name ?? '', stream: p.stream, dob: p.dob }
    return { section, badge: await badgeUrl(), person, serial: `HT/${CODE[kind]}/${issued.getFullYear()}/${String(r.data).padStart(4, '0')}`, issued, principal: principal[section] }
  }
  const save = (pdf: jsPDF, p: Pupil, kind: Kind, serial: string) => { pdf.save(`${p.full_name} ${kind.toLowerCase().replace('_', ' ')}.pdf`); setMsg(`Ready: ${p.full_name}, serial ${serial}.`) }

  async function statement(p: Pupil, kind: 'WASSCE' | 'BECE') {
    setBusy(true); setMsg('')
    try {
      const { data, error } = await supabase.from('external_results').select('subject, grade, remark, index_no, exam_year').eq('student_id', p.id).eq('exam', kind).order('exam_year', { ascending: false })
      if (error) throw new Error(error.message)
      const latest = (data ?? [])[0]
      if (!latest) throw new Error(`No ${kind} grades have been entered for ${p.full_name}. Use "Enter WAEC grades" first.`)
      const rows = (data as any[]).filter(r => r.exam_year === latest.exam_year)
      const [order, sum] = await Promise.all([schoolSubjects(`${section} 3`, p.stream), supabase.from('external_summaries').select('subjects_passed, aggregate').eq('student_id', p.id).eq('exam', kind).eq('exam_year', latest.exam_year).maybeSingle()])
      const c = await common(p, kind)
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
      drawStatement(pdf, { ...c, exam: kind, examYear: latest.exam_year, indexNo: latest.index_no, rows: inSchoolOrder(rows.map(r => ({ subject: r.subject, grade: r.grade, remark: r.remark })), order), passed: sum.data?.subjects_passed ?? null, aggregate: sum.data?.aggregate ?? null })
      save(pdf, p, kind, c.serial)
    } catch (e: any) { setMsg(e.message ?? 'Could not make the document.') }
    setBusy(false)
  }

  async function history(p: Pupil) {
    const h = await supabase.rpc('pupil_history', { p_student: p.id })
    if (h.error) throw new Error(h.error.message)
    return (h.data ?? []) as { year: number; term: number; subject: string; total: number; class_name: string | null }[]
  }

  async function transcript(p: Pupil) {
    setBusy(true); setMsg('')
    try {
      const hist = await history(p)
      const c = await common(p, 'TRANSCRIPT')
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' })
      const years = [...new Set(hist.filter(r => levelOfClass(r.class_name) !== 'JSS').map(r => r.year))].sort((a, b) => a - b).slice(-3)
      const order = await schoolSubjects('SSS 3', p.stream)
      const names = [...order]
      hist.forEach(r => { if (years.includes(r.year) && !names.some(n => keyOf(n) === keyOf(r.subject))) names.push(r.subject) })
      const used = names.filter(n => hist.some(r => years.includes(r.year) && keyOf(r.subject) === keyOf(n)))
      const forms: TranscriptForm[] = years.map((y, i) => ({
        form: formLabel(hist.find(r => r.year === y && r.class_name)?.class_name ?? '', i), yearLabel: String(y),
        scores: used.map(n => [1, 2, 3].map(t => { const r = hist.find(x => x.year === y && x.term === t && keyOf(x.subject) === keyOf(n)); return r ? Number(r.total) : null })),
      }))
      drawTranscriptSSS(pdf, { ...c, department: p.stream ? `${p.stream} Department` : 'Senior Secondary', subjects: used, forms })
      save(pdf, p, 'TRANSCRIPT', c.serial)
    } catch (e: any) { setMsg(e.message ?? 'Could not make the document.') }
    setBusy(false)
  }

  async function schoolResult(p: Pupil) {
    setBusy(true); setMsg('')
    try {
      const [hist, scales] = await Promise.all([history(p), loadGradingScales()])
      const c = await common(p, 'SCHOOL_RESULT')
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
      const order = await schoolSubjects('JSS 3', null)
      const byYear = new Map<number, typeof hist>()
      hist.forEach(r => byYear.set(r.year, [...(byYear.get(r.year) ?? []), r]))
      const years: TranscriptYear[] = []
      for (const [y, rows] of [...byYear.entries()].sort((a, b) => a[0] - b[0])) {
        const cls = rows.find(r => r.class_name)?.class_name ?? ''
        if (levelOfClass(cls) === 'SSS') continue
        const grade = makeGrader(scales, y, 'JSS')
        const subj = new Map<string, (number | null)[]>()
        rows.forEach(r => { const t = subj.get(r.subject) ?? [null, null, null]; t[r.term - 1] = Number(r.total); subj.set(r.subject, t) })
        const out = inSchoolOrder([...subj.entries()].map(([subject, t]) => {
          const got = t.filter((v): v is number => v != null); const avg = got.length ? got.reduce((a, b) => a + b, 0) / got.length : null
          return { subject, t, avg, grade: avg == null ? '-' : grade(Math.round(avg)).g }
        }), order)
        const av = out.map(o => o.avg).filter((v): v is number => v != null)
        years.push({ year: y, className: cls, rows: out, overall: av.length ? av.reduce((a, b) => a + b, 0) / av.length : null })
      }
      drawSchoolResult(pdf, { ...c, years })
      save(pdf, p, 'SCHOOL_RESULT', c.serial)
    } catch (e: any) { setMsg(e.message ?? 'Could not make the document.') }
    setBusy(false)
  }

  const exam: 'WASSCE' | 'BECE' = section === 'SSS' ? 'WASSCE' : 'BECE'
  return (<>
    <div className="card">
      <h2>Leaving documents</h2>
      <p className="muted">A pupil who passes SSS 3 has completed secondary school and receives a testimonial, an official transcript and the WASSCE statement of result. A JSS 3 pupil receives a testimonial, the JSS school result and the BECE statement of result. The testimonial, transcript and school result are made from the school's own records, with the school's subjects. WASSCE and BECE grades are copied in from the WAEC result. Print these before you register the pupils for the next year, or find the pupil by name below.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <select value={section} onChange={e => { setQ(''); setSection(e.target.value as Level) }}><option value="SSS">SSS 3 pupils</option><option value="JSS">JSS 3 pupils</option></select>
        <input placeholder="Or find any pupil by name or reg no" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} style={{ minWidth: 240 }} />
        <button onClick={load}>Search</button>
        <label>Principal's name on the documents <input value={principal[section]} onChange={e => setName(e.target.value)} style={{ minWidth: 190 }} /></label>
      </div>
      {msg && <p className="muted" style={{ marginTop: 8 }}>{msg}</p>}
      {list.length === 0 ? <p className="muted">No pupils to show.</p> : (
        <div style={{ overflowX: 'auto' }}><table><thead><tr><th>Pupil</th><th>Reg no</th><th>Class</th><th></th></tr></thead><tbody>
          {list.map(p => (<tr key={p.id}><td>{p.full_name}</td><td>{p.reg_no}</td><td>{p.class_name}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button disabled={busy} onClick={() => { setEdit(null); setTst(p) }}>Testimonial</button>{' '}
              {section === 'SSS' ? <button disabled={busy} onClick={() => transcript(p)}>Transcript</button> : <button disabled={busy} onClick={() => schoolResult(p)}>School result</button>}{' '}
              <button disabled={busy} onClick={() => statement(p, exam)}>{exam} statement</button>{' '}
              <button onClick={() => { setTst(null); setEdit(p) }}>Enter WAEC grades</button></td></tr>))}
        </tbody></table></div>)}
    </div>
    {tst && <TestimonialPanel pupil={tst} section={section} onClose={() => setTst(null)} common={() => common(tst, 'TESTIMONIAL')} done={(pdf, serial) => save(pdf, tst, 'TESTIMONIAL', serial)} />}
    {edit && <ExternalEditor pupil={edit} exam={exam} section={section} onClose={() => setEdit(null)} />}
  </>)
}

// Details printed on the testimonial. They are filled in from the school's records and can be changed before printing.
function TestimonialPanel({ pupil, section, onClose, common, done }: { pupil: Pupil; section: Level; onClose: () => void; common: () => Promise<Common>; done: (pdf: jsPDF, serial: string) => void }) {
  const nowYear = new Date().getFullYear()
  const admitted = admittedOf(pupil.reg_no)
  const [f, setF] = useState<any>({ leftYear: String(nowYear), conduct: 'Good', activities: '', remarks: '' })
  const [ready, setReady] = useState(false); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const set = (k: string, v: string) => setF((s: any) => ({ ...s, [k]: v }))

  useEffect(() => {
    let live = true
    ;(async () => {
      const { data: en } = await supabase.from('enrolments').select('class_name, academic_year').eq('student_id', pupil.id).order('academic_year', { ascending: true }).limit(1)
      const first = en?.[0]?.class_name as string | undefined
      const subs = await schoolSubjects('JSS 3', null)
      const st = await supabase.rpc('term_standing', { p_student: pupil.id, p_year: nowYear })
      const rows: any[] = st.data ?? []
      const pct = rows.map(r => Number(r.percentage)).filter(v => !Number.isNaN(v))
      const avg = pct.length ? pct.reduce((a, b) => a + b, 0) / pct.length : null
      const last = [...rows].reverse().find(r => r.pos != null)
      const r = rateFor(avg)
      if (!live) return
      setF((s: any) => ({
        ...s,
        examSitting: `MAY/JUNE ${s.leftYear}`, dateAdmitted: admitted ? String(admitted) : '', formAdmitted: first ?? (section === 'SSS' ? 'SSS 1' : 'JSS 1'),
        application: r, ability: r, result: r, average: avg == null ? '' : avg.toFixed(1), position: last ? `${ordinal(Number(last.pos))} of ${last.ranked_n}` : '',
        leftForm: section === 'SSS' ? 'SSS 3' : 'JSS 3', admittedYear: admitted ? String(admitted) : '', subjects: subs.join(', '),
        examText: `Attempted the Basic Education Certificate Examination (B.E.C.E) in July ${s.leftYear}.`,
      }))
      setReady(true)
    })()
    return () => { live = false }
  }, [pupil.id])

  async function make() {
    setBusy(true); setMsg('')
    try {
      const c = await common()
      const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
      if (section === 'SSS') drawTestimonialSSS(pdf, {
        ...c, examSitting: f.examSitting, conduct: f.conduct, dateAdmitted: f.dateAdmitted, formAdmitted: f.formAdmitted,
        application: f.application, ability: f.ability, average: f.average === '' ? null : Number(f.average), position: f.position, result: f.result, activities: f.activities,
      })
      else drawTestimonialJSS(pdf, {
        ...c, admittedYear: f.admittedYear, formAdmitted: f.formAdmitted, leftYear: f.leftYear, leftForm: f.leftForm,
        subjects: String(f.subjects ?? '').split(',').map((s: string) => s.trim()).filter(Boolean), examText: f.examText, conduct: f.conduct, remarks: f.remarks,
      })
      done(pdf, c.serial)
    } catch (e: any) { setMsg(e.message ?? 'Could not make the document.') }
    setBusy(false)
  }
  const rate = (k: string) => <select value={f[k] ?? 'Good'} onChange={e => set(k, e.target.value)}>{RATINGS.map(r => <option key={r}>{r}</option>)}</select>
  const row = (label: string, el: any) => <label style={{ display: 'block', margin: '6px 0' }}><span style={{ display: 'inline-block', minWidth: 190 }}>{label}</span>{el}</label>
  const inp = (k: string, w = 260) => <input value={f[k] ?? ''} onChange={e => set(k, e.target.value)} style={{ width: w }} />
  if (!ready) return <div className="card"><p className="muted">Loading the school's records...</p></div>
  return (<div className="card">
    <h3>Testimonial: {pupil.full_name}</h3>
    <p className="muted">Check every line before printing. The Principal is certifying what is written here.</p>
    {row('Year of leaving', inp('leftYear', 90))}
    {row('Conduct and character', rate('conduct'))}
    {section === 'SSS' ? (<>
      {row('WASSCE sitting', inp('examSitting'))}
      {row('Date of admission', inp('dateAdmitted'))}
      {row('Form in which admitted', inp('formAdmitted', 120))}
      {row('Application', rate('application'))}{row('Ability', rate('ability'))}
      {row('Average (%)', inp('average', 90))}{row('Position', inp('position', 140))}{row('Result', rate('result'))}
      {row('Other activities', <input value={f.activities} onChange={e => set('activities', e.target.value)} style={{ width: 420 }} placeholder="Leave empty to leave this line out" />)}
    </>) : (<>
      {row('Year admitted', inp('admittedYear', 90))}{row('Form admitted', inp('formAdmitted', 120))}{row('Form left', inp('leftForm', 120))}
      {row('Subjects (separate with commas)', <textarea value={f.subjects} onChange={e => set('subjects', e.target.value)} style={{ width: 420, height: 70 }} />)}
      {row('Exam result line', <input value={f.examText} onChange={e => set('examText', e.target.value)} style={{ width: 420 }} />)}
      {row('Principal\'s remarks', <input value={f.remarks} onChange={e => set('remarks', e.target.value)} style={{ width: 420 }} placeholder="Leave empty to leave this line out" />)}
    </>)}
    <div style={{ marginTop: 10 }}><button className="primary" disabled={busy} onClick={make}>{busy ? 'Please wait...' : 'Make testimonial (PDF)'}</button>{' '}<button onClick={onClose}>Close</button></div>
    {msg && <p className="muted">{msg}</p>}
  </div>)
}

function ExternalEditor({ pupil, exam, section, onClose }: { pupil: Pupil; exam: 'WASSCE' | 'BECE'; section: Level; onClose: () => void }) {
  const [examYear, setExamYear] = useState(new Date().getFullYear())
  const [indexNo, setIndexNo] = useState('')
  const [passed, setPassed] = useState(''); const [aggregate, setAggregate] = useState('')
  const [rows, setRows] = useState<{ subject: string; grade: string; remark: string }[]>([])
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      const subs = await schoolSubjects(`${section} 3`, pupil.stream)   // the school's own subjects, in the school's order
      const { data } = await supabase.from('external_results').select('subject, grade, remark, index_no, exam_year').eq('student_id', pupil.id).eq('exam', exam).order('exam_year', { ascending: false })
      if (!live) return
      let y = new Date().getFullYear(); let have: any[] = []
      if (data && data.length) { y = data[0].exam_year; have = data.filter((r: any) => r.exam_year === y); setIndexNo(data[0].index_no ?? '') }
      setExamYear(y)
      const base = subs.map(s => { const h = have.find(r => keyOf(r.subject) === keyOf(s)); return { subject: s, grade: h?.grade ?? '', remark: h?.remark ?? '' } })
      const extra = have.filter(r => !subs.some(s => keyOf(s) === keyOf(r.subject))).map(r => ({ subject: r.subject, grade: r.grade, remark: r.remark ?? '' }))
      setRows([...base, ...extra])
      const s = await supabase.from('external_summaries').select('subjects_passed, aggregate').eq('student_id', pupil.id).eq('exam', exam).eq('exam_year', y).maybeSingle()
      if (live && s.data) { setPassed(s.data.subjects_passed == null ? '' : String(s.data.subjects_passed)); setAggregate(s.data.aggregate ?? '') }
    })()
    return () => { live = false }
  }, [pupil.id, exam])

  const set = (i: number, k: 'subject' | 'grade' | 'remark', v: string) =>
    setRows(r => r.map((x, j) => j === i ? { ...x, [k]: k === 'grade' && exam === 'WASSCE' ? v.replace(/\s+/g, '').toUpperCase() : v } : x))
  async function saveAll() {
    if (exam === 'WASSCE') {
      const bad = rows.filter(r => r.grade.trim() && !WASSCE_GRADES.includes(r.grade.trim().toUpperCase()))
      if (bad.length) { setMsg(`Not a WASSCE grade: ${bad.map(b => `${b.subject} (${b.grade})`).join(', ')}. Use A1, B2, B3, C4, C5, C6, D7, E8 or F9.`); return }
    }
    setBusy(true); setMsg('')
    const { data, error } = await supabase.rpc('save_external_results', { p_student: pupil.id, p_exam: exam, p_year: examYear, p_index: indexNo, p_rows: rows, p_passed: passed === '' ? null : Number(passed), p_aggregate: aggregate })
    setBusy(false)
    setMsg(error ? error.message : `Saved ${data} subjects.`)
  }
  return (<div className="card">
    <h3>{exam} grades: {pupil.full_name}</h3>
    <p className="muted">The subjects are the school's own list for this class. Type the grade for each subject the pupil took, copied exactly from the WAEC result, and leave the others empty. Empty rows are not printed.</p>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <label>Exam year <input type="number" style={{ width: 84 }} value={examYear} onChange={e => setExamYear(+e.target.value)} /></label>
      <label>Index number <input value={indexNo} onChange={e => setIndexNo(e.target.value)} /></label>
      {exam === 'BECE' && <><label>Subjects passed <input type="number" style={{ width: 70 }} value={passed} onChange={e => setPassed(e.target.value)} /></label>
        <label>Aggregate <input style={{ width: 80 }} value={aggregate} onChange={e => setAggregate(e.target.value)} /></label></>}
    </div>
    <table style={{ marginTop: 8 }}><thead><tr><th>Subject</th><th>Grade</th>{exam === 'BECE' && <th>Remarks</th>}{exam === 'WASSCE' && <th>Interpretation</th>}</tr></thead><tbody>
      {rows.map((r, i) => (<tr key={i}><td><input value={r.subject} onChange={e => set(i, 'subject', e.target.value)} style={{ minWidth: 240 }} /></td>
        <td><input value={r.grade} maxLength={4} placeholder={exam === 'WASSCE' ? 'e.g. B3' : ''} onChange={e => set(i, 'grade', e.target.value)} style={{ width: 70 }} /></td>
        {exam === 'WASSCE' && <td style={{ fontWeight: 700 }}>{gradeMeaning(r.grade) || (r.grade ? <span style={{ color: '#b91c1c', fontWeight: 400 }}>Not a WASSCE grade</span> : '')}</td>}
        {exam === 'BECE' && <td><input value={r.remark} onChange={e => set(i, 'remark', e.target.value)} style={{ width: 160 }} placeholder="Optional" /></td>}</tr>))}
    </tbody></table>
    <div style={{ marginTop: 8 }}><button onClick={() => setRows(r => [...r, { subject: '', grade: '', remark: '' }])}>Add a subject</button>{' '}
      <button className="primary" disabled={busy} onClick={saveAll}>{busy ? 'Saving...' : 'Save grades'}</button>{' '}<button onClick={onClose}>Close</button></div>
    {msg && <p className="muted">{msg}</p>}
  </div>)
}