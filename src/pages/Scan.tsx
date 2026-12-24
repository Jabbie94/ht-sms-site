import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { signedUrl } from '../lib/photos'
import { subjectsFor, levelOf, Level } from '../lib/subjects'
import { myTeaching, onlyMine, Teaching } from '../lib/teaching'

// Every pupil takes these two, so they are always offered first, at both levels
const CORE = ['mathematics', 'english language']
const STREAMS = ['Science', 'Commercial', 'Arts']
const MAX_CA = 30, MAX_EXAM = 70   // the same limits the Results screen and the database use

export default function Scan({ userId }: { userId: string }) {
  const [level, setLevel] = useState<Level>('JSS')
  const [mine, setMine] = useState<Level | null>(null)   // the section this teacher is tied to, if any
  const [fromPaper, setFromPaper] = useState(false)   // marking from the exam paper, pupil not present
  const [tch, setTch] = useState<Teaching>({ any: false, JSS: null, SSS: null })   // subjects this teacher is approved for
  const [groups, setGroups] = useState<{ label: string; items: any[] }[]>([])
  const [cfg, setCfg] = useState({ subject_id: '', term: 1, year: new Date().getFullYear() })
  const [pupil, setPupil] = useState<any>(null); const [img, setImg] = useState('')
  const [ca, setCa] = useState(''); const [exam, setExam] = useState(''); const [manual, setManual] = useState('')
  const [msg, setMsg] = useState(''); const [log, setLog] = useState<string[]>([]); const [on, setOn] = useState(false)
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null); const busy = useRef(false)
  const levelRef = useRef<Level>(level); levelRef.current = level
  const cfgRef = useRef(cfg); cfgRef.current = cfg

  function stop() { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; setOn(false) }
  useEffect(() => stop, [])
  useEffect(() => {
    supabase.from('profiles').select('level').eq('id', userId).maybeSingle().then(({ data }) => {
      const l = data?.level === 'JSS' || data?.level === 'SSS' ? (data.level as Level) : null
      setMine(l); if (l) setLevel(l)
    })
  }, [userId])
  useEffect(() => {
    myTeaching('teacher', userId).then(t => { setTch(t); if (t.any && !t.JSS && t.SSS) setLevel('SSS') })
  }, [userId])
  useEffect(() => {
    let live = true
    const key = (x: any) => String(x.name ?? '').trim().toLowerCase()
    const coreFirst = (list: any[]) => [...CORE.map(n => list.find(x => key(x) === n)).filter(Boolean) as any[], ...list.filter(x => !CORE.includes(key(x)))]
    async function build() {
      if (level === 'JSS') {
        const [forLevel, all] = await Promise.all([subjectsFor('JSS'), supabase.from('subjects').select('*')])
        const list: any[] = forLevel ?? []
        const core = CORE.map(n => list.find(x => key(x) === n) ?? (all.data ?? []).find((x: any) => key(x) === n)).filter(Boolean) as any[]
        const ids = new Set(core.map(x => x.id))
        return [{ label: '', items: [...core, ...list.filter(x => !ids.has(x.id) && !CORE.includes(key(x)))] }]
      }
      // SSS: the subjects depend on the stream, so list every stream's subjects, grouped
      const lists: any[][] = await Promise.all(STREAMS.map(st => subjectsFor('SSS 1', st).then(r => (r ?? []) as any[])))
      const everyStream = lists[0].filter(x => lists.every(l => l.some(y => y.id === x.id)))   // taken in every stream
      const coreIds = new Set(everyStream.map(x => x.id))
      const out = [{ label: 'Core subjects', items: coreFirst(everyStream) }]
      STREAMS.forEach((st, i) => { const items = lists[i].filter(x => !coreIds.has(x.id)); if (items.length) out.push({ label: st, items }) })
      return out
    }
    build().then(g => { if (live) setGroups(g) })
    return () => { live = false }
  }, [level])

  // An SSS pupil can only be given marks in the subjects of their own stream
  async function notOffered(p: any): Promise<string | null> {
    if (levelOf(p.class_name) !== 'SSS' || !cfgRef.current.subject_id) return null
    if (!p.stream) return `${p.full_name} has no stream yet. Set the stream under Students first.`
    const list = (await subjectsFor(p.class_name, p.stream)) ?? []
    return list.some((x: any) => String(x.id) === String(cfgRef.current.subject_id)) ? null
      : `${p.full_name} is in ${p.stream} and does not take this subject. Choose another subject.`
  }

  async function lookup(code: string) {
    const { data } = await supabase.from('students').select('id, full_name, reg_no, class_name, stream, photo_path').eq('reg_no', code.trim().toUpperCase()).maybeSingle()
    if (!data) { setMsg(`No pupil found for ${code}`); busy.current = false; return }
    const pl = levelOf(data.class_name)
    if (pl && pl !== levelRef.current) {
      setMsg(`${data.full_name} is in ${data.class_name}. Change the level to ${pl} to enter this pupil's marks.`)
      setTimeout(() => { busy.current = false }, 2500); return
    }
    const bad = await notOffered(data)
    if (bad) { setMsg(bad); setTimeout(() => { busy.current = false }, 2500); return }
    setPupil(data); setCa(''); setExam(''); setMsg(''); setImg(data.photo_path ? await signedUrl(data.photo_path) : '')
  }
  async function start() {
    const BD = (window as any).BarcodeDetector
    if (!BD) return setMsg('This browser cannot scan QR codes. Use Chrome on Android, or type the registration number below.')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      stream.current = s; video.current!.srcObject = s; await video.current!.play(); setOn(true)
      const det = new BD({ formats: ['qr_code'] })
      const tick = async () => {
        if (!stream.current) return
        if (!busy.current) { try { const r = await det.detect(video.current!); if (r.length) { busy.current = true; navigator.vibrate?.(80); await lookup(r[0].rawValue) } } catch { /* keep scanning */ } }
        setTimeout(tick, 350)
      }
      tick()
    } catch { setMsg('Camera permission was refused, or no camera was found. The page must be opened over https.') }
  }
  async function save() {
    if (!pupil || !cfg.subject_id) return setMsg('Choose the subject first.')
    const bad = await notOffered(pupil)
    if (bad) return setMsg(bad)
    const c = Number(ca), e = Number(exam)
    if (ca === '' || exam === '' || isNaN(c) || isNaN(e) || c < 0 || c > MAX_CA || e < 0 || e > MAX_EXAM) return setMsg(`CA must be 0 to ${MAX_CA} and the exam 0 to ${MAX_EXAM}.`)
    const { error } = await supabase.from('results').upsert({ student_id: pupil.id, subject_id: +cfg.subject_id, term: cfg.term, year: cfg.year, ca: c, exam: e, entered_by: userId, status: 'draft' }, { onConflict: 'student_id,subject_id,term,year' })
    if (error) return setMsg(error.message)
    setLog([`${pupil.reg_no}  ${pupil.full_name}: ${c} + ${e} = ${c + e}`, ...log]); setPupil(null); setImg(''); busy.current = false; setMsg('Saved as draft. Scan the next card.')
  }
  function skip() { setPupil(null); setImg(''); busy.current = false }
  return (<>
    <div className="card"><h2>Scan to enter marks</h2>
      <select value={level} onChange={e => { setLevel(e.target.value as Level); setCfg(c => ({ ...c, subject_id: '' })); skip() }}>{(!mine || mine === 'JSS') && (!tch.any || tch.JSS) && <option value="JSS">JSS subjects</option>}{(!mine || mine === 'SSS') && (!tch.any || tch.SSS) && <option value="SSS">SSS subjects</option>}</select>
      <select value={cfg.subject_id} onChange={e => setCfg({ ...cfg, subject_id: e.target.value })}><option value="">Subject</option>{groups.map(g => ({ ...g, items: onlyMine(g.items, level, tch) })).filter(g => g.items.length).map(g => g.label
          ? <optgroup key={g.label} label={g.label}>{g.items.map(x => <option key={g.label + x.id} value={x.id}>{x.name}</option>)}</optgroup>
          : g.items.map(x => <option key={x.id} value={x.id}>{x.name}</option>))}</select>
      <select value={cfg.term} onChange={e => setCfg({ ...cfg, term: +e.target.value })}>{[1, 2, 3].map(t => <option key={t} value={t}>Term {t}</option>)}</select>
      <input type="number" style={{ width: 90 }} value={cfg.year} onChange={e => setCfg({ ...cfg, year: +e.target.value })} />
      <div><button className="primary" onClick={on ? stop : start}>{on ? 'Stop camera' : 'Start camera'}</button></div>
      <label style={{ display: 'block', marginTop: 10 }}><input type="checkbox" checked={fromPaper} onChange={e => setFromPaper(e.target.checked)} /> The pupil is not here. I am scanning the code on the exam paper.</label>
      <video ref={video} playsInline muted style={{ width: '100%', maxWidth: 360, marginTop: 10, display: on ? 'block' : 'none', borderRadius: 8 }} />
      <div style={{ marginTop: 10 }}><input placeholder="Or type registration number" value={manual} onChange={e => setManual(e.target.value)} />
        <button onClick={() => { busy.current = true; lookup(manual); setManual('') }}>Find pupil</button></div>
      <p className={msg.startsWith('Saved') ? 'ok' : 'err'}>{msg}</p></div>
    {pupil && <div className="card"><h2>{pupil.full_name}</h2><p>{pupil.reg_no} | {pupil.class_name}</p>
      {fromPaper
        ? <p style={{ background: '#fff4d6', padding: 8, borderRadius: 6 }}>Marking from the exam paper. Check that the name written on the paper is <b>{pupil.full_name}</b> before you save.</p>
        : <>{img ? <img src={img} alt="" style={{ width: 120, borderRadius: 6 }} /> : <p>No photograph on file.</p>}
          <p>Check that the face matches the pupil in front of you.</p></>}
      <input type="number" placeholder={`CA /${MAX_CA}`} value={ca} onChange={e => setCa(e.target.value)} />
      <input type="number" placeholder={`Exam /${MAX_EXAM}`} value={exam} onChange={e => setExam(e.target.value)} />
      <div><button className="primary" onClick={save}>Save and scan next</button> <button onClick={skip}>Cancel</button></div></div>}
    {log.length > 0 && <div className="card"><h3>Entered this session</h3>{log.map((l, i) => <div key={i}>{l}</div>)}</div>}</>)
}