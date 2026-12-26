import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'

type Item = { kind: 'affective' | 'psychomotor'; code: string; name: string; sort: number }
const SCALE: [number, string][] = [[5, 'Excellent'], [4, 'Very Good'], [3, 'Good'], [2, 'Fair'], [1, 'Poor']]
const key = (i: { kind: string; code: string }) => `${i.kind}|${i.code}`

// Class teachers rate each pupil once a term. The principal and exam officer set the item names once.
export default function Traits({ role }: { role: string }) {
  const [items, setItems] = useState<Item[]>([])
  const [students, setStudents] = useState<any[]>([])
  const [cls, setCls] = useState(''); const [year, setYear] = useState(new Date().getFullYear()); const [term, setTerm] = useState(1)
  const [done, setDone] = useState<Record<string, number>>({})
  const [sel, setSel] = useState<any>(null)
  const [vals, setVals] = useState<Record<string, number | null>>({})
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [names, setNames] = useState<Record<string, string>>({}); const [showNames, setShowNames] = useState(false)
  const canName = role === 'principal' || role === 'exam_officer'
  const [rule, setRule] = useState<{ on: boolean; classes: string[] }>({ on: false, classes: [] })

  useEffect(() => {
    if (role === 'teacher') supabase.rpc('my_form_rule').then(({ data }: any) => { if (data) setRule(data) })
    supabase.from('trait_items').select('kind, code, name, sort').order('sort').then(({ data, error }: any) => {
      if (error) return setMsg('The ratings tables are not installed yet. Run trait_ratings.sql first.')
      setItems(data ?? []); const n: Record<string, string> = {}; (data ?? []).forEach((i: Item) => (n[key(i)] = i.name)); setNames(n)
    })
    supabase.from('students').select('id, full_name, reg_no, class_name').order('class_name').order('full_name')
      .then(({ data }: any) => setStudents(data ?? []))
  }, [])

  const classes = useMemo(() => {
    const all = Array.from(new Set(students.map(s => s.class_name).filter(Boolean))) as string[]
    return role === 'teacher' && rule.on ? all.filter(c => rule.classes.includes(c)) : all
  }, [students, rule, role])
  const shown = students.filter(s => s.class_name === cls)

  async function loadCounts() {
    if (!shown.length) return setDone({})
    const { data } = await supabase.from('trait_ratings').select('student_id').eq('year', year).eq('term', term).in('student_id', shown.map(s => s.id))
    const c: Record<string, number> = {}; (data ?? []).forEach((r: any) => (c[r.student_id] = (c[r.student_id] ?? 0) + 1)); setDone(c)
  }
  useEffect(() => { setSel(null); loadCounts() /* eslint-disable-next-line */ }, [cls, year, term, students.length])

  async function open(s: any) {
    setSel(s); setMsg('')
    const { data } = await supabase.from('trait_ratings').select('kind, code, rating').eq('student_id', s.id).eq('year', year).eq('term', term)
    const v: Record<string, number | null> = {}; (data ?? []).forEach((r: any) => (v[`${r.kind}|${r.code}`] = r.rating)); setVals(v)
  }
  async function save() {
    if (!sel) return
    setBusy(true); setMsg('')
    const payload: Record<string, number | null> = {}
    items.forEach(i => { payload[key(i)] = vals[key(i)] ?? null })
    const { error } = await supabase.rpc('save_trait_ratings', { p_student: sel.id, p_year: year, p_term: term, p_ratings: payload })
    setBusy(false)
    if (error) return setMsg(error.message)
    setMsg(`Saved for ${sel.full_name}.`); loadCounts()
  }
  const fillEmpty = (n: number) => { const v = { ...vals }; items.forEach(i => { if (v[key(i)] == null) v[key(i)] = n }); setVals(v) }
  async function saveNames() {
    setBusy(true); setMsg('')
    for (const i of items) {
      if ((names[key(i)] ?? '') === i.name) continue
      const { error } = await supabase.from('trait_items').update({ name: (names[key(i)] ?? '').trim() }).eq('kind', i.kind).eq('code', i.code)
      if (error) { setBusy(false); return setMsg(error.message) }
    }
    setBusy(false); setMsg('Item names saved. They print on every report card.')
    const { data } = await supabase.from('trait_items').select('kind, code, name, sort').order('sort'); setItems(data ?? [])
  }

  const group = (kind: 'affective' | 'psychomotor') => items.filter(i => i.kind === kind)
  const total = items.length

  return (<div className="card"><h2>Conduct and skills ratings</h2>
    <p><small>Rate each pupil once a term: 5 Excellent, 4 Very Good, 3 Good, 2 Fair, 1 Poor. The year rating on the report card is the average of the three terms.</small></p>
    {canName && <p><button onClick={() => setShowNames(!showNames)}>{showNames ? 'Hide item names' : 'Set item names'}</button></p>}
    {canName && showNames && <div style={{ marginBottom: 12 }}>
      {(['affective', 'psychomotor'] as const).map(k => <div key={k}><b>{k === 'affective' ? 'Affective' : 'Psychomotor'}</b>
        {group(k).map(i => <div key={key(i)}>{i.code}.{' '}
          <input style={{ width: 280 }} value={names[key(i)] ?? ''} placeholder="Name of this item" onChange={e => setNames({ ...names, [key(i)]: e.target.value })} /></div>)}</div>)}
      <p><button className="primary" disabled={busy} onClick={saveNames}>Save item names</button></p></div>}
    {role === 'teacher' && rule.on && classes.length === 0 && <p>You are not the form teacher of any class. Only the form teacher rates conduct and skills. Please ask your Principal.</p>}
    <select value={cls} onChange={e => setCls(e.target.value)}><option value="">Choose class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>{' '}
    <select value={term} onChange={e => setTerm(+e.target.value)}>{[1, 2, 3].map(t => <option key={t} value={t}>Term {t}</option>)}</select>{' '}
    <input type="number" style={{ width: 90 }} value={year} onChange={e => setYear(+e.target.value)} />
    {msg && <p>{msg}</p>}
    {cls && <table><thead><tr><th>Reg. no.</th><th>Name</th><th>Rated</th><th></th></tr></thead><tbody>
      {shown.map(s => <tr key={s.id}><td>{s.reg_no}</td><td>{s.full_name}</td>
        <td>{done[s.id] ?? 0} / {total}</td><td><button onClick={() => open(s)}>{sel?.id === s.id ? 'Editing' : 'Rate'}</button></td></tr>)}</tbody></table>}
    {sel && <div style={{ marginTop: 14 }}>
      <h3>{sel.full_name}: Term {term}, {year}</h3>
      <p>Fill empty rows with: {SCALE.map(([n, l]) => <button key={n} onClick={() => fillEmpty(n)} style={{ marginRight: 4 }}>{n} {l}</button>)}</p>
      {(['affective', 'psychomotor'] as const).map(k => <div key={k}><b>{k === 'affective' ? 'Affective' : 'Psychomotor'}</b>
        <table><tbody>{group(k).map(i => <tr key={key(i)}>
          <td style={{ minWidth: 200 }}>{i.code}. {i.name || <i>(unnamed item)</i>}</td>
          <td>{SCALE.map(([n, l]) => <label key={n} style={{ marginRight: 10 }}>
            <input type="radio" name={key(i)} checked={vals[key(i)] === n} onChange={() => setVals({ ...vals, [key(i)]: n })} /> {n}<small> {l}</small></label>)}
            <button onClick={() => setVals({ ...vals, [key(i)]: null })}>Clear</button></td></tr>)}</tbody></table></div>)}
      <p><button className="primary" disabled={busy} onClick={save}>{busy ? 'Saving...' : 'Save ratings'}</button></p></div>}
  </div>)
}