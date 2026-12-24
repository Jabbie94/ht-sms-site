import { useMemo, useState } from 'react'
import { supabase } from '../supabase'

// Adds the pupils who are already in the school (JSS 1 to SSS 3) from a spreadsheet saved as CSV.
const COLS = ['full_name', 'class_name', 'stream', 'dob', 'gender', 'guardian_name', 'guardian_phone', 'admission_year', 'reg_no', 'previous_school']
const ALIAS: Record<string, string> = {
  name: 'full_name', pupil: 'full_name', pupil_name: 'full_name', student_name: 'full_name', class: 'class_name', form: 'class_name',
  date_of_birth: 'dob', birth_date: 'dob', sex: 'gender', guardian: 'guardian_name', parent: 'guardian_name', parent_name: 'guardian_name',
  phone: 'guardian_phone', guardian_phone_number: 'guardian_phone', parent_phone: 'guardian_phone', year_admitted: 'admission_year', admitted: 'admission_year',
  registration_number: 'reg_no', registration_no: 'reg_no', reg_number: 'reg_no', id_no: 'reg_no',
}
type Row = Record<string, string> & { _n: number; _err?: string }

function parseCsv(text: string): string[][] {
  const out: string[][] = []; let row: string[] = [], cur = '', q = false
  const t = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim())) out.push(row); row = [] }
    else cur += c
  }
  row.push(cur); if (row.some(x => x.trim())) out.push(row)
  return out
}
const normClass = (s: string) => { const m = /^(JSS|SSS)\s*([1-3])(.*)$/i.exec(s.trim()); return m ? `${m[1].toUpperCase()} ${m[2]}${m[3].trim().toUpperCase()}` : '' }
const isoDate = (s: string) => {
  const v = s.trim(); if (!v) return ''
  const a = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(v); if (a) return `${a[3]}-${a[2].padStart(2, '0')}-${a[1].padStart(2, '0')}`
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : 'invalid'
}
const download = (name: string, text: string) => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = name; a.click(); URL.revokeObjectURL(a.href)
}
const csvCell = (v: string) => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v

export default function ImportPupils() {
  const [rows, setRows] = useState<Row[]>([])
  const [cur, setCur] = useState(new Date().getFullYear())
  const [defYear, setDefYear] = useState('')
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ added: number; skipped: { n: number; name: string; reason: string }[]; created: { n: number; name: string; reg_no: string; class: string }[] } | null>(null)

  function readFile(f: File) {
    setResult(null); setMsg('')
    f.text().then(text => {
      const t = parseCsv(text)
      if (t.length < 2) { setMsg('The file has no pupils. The first line must be the column names.'); setRows([]); return }
      const head = t[0].map(h => { const k = h.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); return ALIAS[k] ?? k })
      if (!head.includes('full_name') || !head.includes('class_name')) { setMsg('The file needs at least the columns full_name and class_name.'); setRows([]); return }
      const list: Row[] = []
      t.slice(1).forEach((r, i) => {
        const o: any = { _n: i + 2 }
        COLS.forEach(c => { const j = head.indexOf(c); o[c] = j >= 0 ? (r[j] ?? '').trim() : '' })
        if (/^example/i.test(o.full_name)) return
        o.class_name = normClass(o.class_name) || o.class_name
        const d = isoDate(o.dob); o.dob = d
        let err = ''
        if (o.full_name.length < 3) err = 'The name is missing.'
        else if (!normClass(o.class_name)) err = 'The class must be like JSS 1 or SSS 2.'
        else if (d === 'invalid') err = 'The date of birth must be like 20/04/2010.'
        else if (!o.reg_no && !o.admission_year) err = ''   // may use the default year below
        o._err = err; list.push(o)
      })
      setRows(list)
    })
  }

  const needsYear = useMemo(() => rows.filter(r => !r._err && !r.reg_no && !r.admission_year).length, [rows])
  const good = useMemo(() => rows.filter(r => !r._err), [rows])

  async function run() {
    if (needsYear && !defYear) { setMsg(`${needsYear} pupils have no admission year. Fill the admission_year column, or type a year in the box "Admission year when blank".`); return }
    if (!confirm(`Add ${good.length} pupils to the system?`)) return
    setBusy(true); setMsg(''); setResult(null)
    const acc = { added: 0, skipped: [] as any[], created: [] as any[] }
    for (let i = 0; i < good.length; i += 150) {
      const part = good.slice(i, i + 150)
      const { data, error } = await supabase.rpc('import_pupils', { p_rows: part.map(r => Object.fromEntries(COLS.map(c => [c, r[c]]))), p_current_year: cur, p_default_year: defYear ? Number(defYear) : null })
      if (error) { setMsg(error.message.includes('does not exist') ? 'This screen is not ready yet. The school needs to finish an update.' : error.message); break }
      acc.added += data.added
      data.skipped.forEach((s: any) => acc.skipped.push({ n: part[s.row - 1]?._n ?? s.row, name: s.name, reason: s.reason }))
      data.created.forEach((c: any) => acc.created.push({ n: part[c.row - 1]?._n ?? c.row, name: c.name, reg_no: c.reg_no, class: c.class }))
    }
    setBusy(false); setResult(acc)
  }

  const template = () => download('pupils_template.csv', [COLS.join(','), 'EXAMPLE - delete this row,JSS 2,,20/04/2011,Female,Parent Name,076123456,2025,,'].join('\n'))
  return (<>
    <div className="card">
      <h2>Add pupils already in the school</h2>
      <p className="muted">Use this for the pupils who are already in JSS 1 to SSS 3 and are not yet in the system. Put them in a spreadsheet and save it as <b>CSV (comma delimited)</b>. Columns: full_name, class_name, stream (SSS only: Science, Commercial or Arts), dob (like 20/04/2011), gender, guardian_name, guardian_phone, admission_year, reg_no (only if the pupil already has a number you want to keep), previous_school. Only full_name and class_name are required. Each pupil gets a registration number from the year of admission, for example HT-2024-0007.</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button onClick={template}>Download the blank file</button>
        <input type="file" accept=".csv,text/csv" onChange={e => e.target.files?.[0] && readFile(e.target.files[0])} />
        <label>Current school year <input type="number" style={{ width: 84 }} value={cur} onChange={e => setCur(+e.target.value)} /></label>
        <label>Admission year when blank <input type="number" style={{ width: 84 }} value={defYear} onChange={e => setDefYear(e.target.value)} placeholder="optional" /></label>
      </div>
      {msg && <p className="err" style={{ marginTop: 8 }}>{msg}</p>}
    </div>
    {rows.length > 0 && !result && (<div className="card">
      <h3>Check before adding</h3>
      <p className="muted">{good.length} pupils are ready. {rows.length - good.length > 0 ? `${rows.length - good.length} have a problem and will be left out. Fix them in the file and load it again.` : 'No problems found.'} Messages to parents stay off for these pupils until the guardian agrees.</p>
      <div style={{ overflowX: 'auto', maxHeight: 360 }}><table><thead><tr><th>Line</th><th>Name</th><th>Class</th><th>Stream</th><th>Date of birth</th><th>Admission year</th><th>Phone</th><th>Problem</th></tr></thead><tbody>
        {rows.map(r => (<tr key={r._n} style={r._err ? { background: '#fde8e8' } : undefined}><td>{r._n}</td><td>{r.full_name}</td><td>{r.class_name}</td><td>{r.stream}</td><td>{r.dob === 'invalid' ? '' : r.dob}</td><td>{r.reg_no ? `(keeps ${r.reg_no})` : r.admission_year || defYear}</td><td>{r.guardian_phone}</td><td>{r._err}</td></tr>))}
      </tbody></table></div>
      <div style={{ marginTop: 10 }}><button className="primary" disabled={busy || !good.length} onClick={run}>{busy ? 'Adding...' : `Add ${good.length} pupils`}</button></div>
    </div>)}
    {result && (<div className="card">
      <h3>Done: {result.added} pupils added</h3>
      {result.skipped.length > 0 && (<><p className="err">{result.skipped.length} were not added:</p>
        <table><thead><tr><th>Line</th><th>Name</th><th>Reason</th></tr></thead><tbody>{result.skipped.map((s, i) => <tr key={i}><td>{s.n}</td><td>{s.name}</td><td>{s.reason}</td></tr>)}</tbody></table></>)}
      {result.created.length > 0 && <p style={{ marginTop: 10 }}><button onClick={() => download('registration_numbers.csv', ['name,class,reg_no', ...result.created.map(c => [c.name, c.class, c.reg_no].map(csvCell).join(','))].join('\n'))}>Download the registration numbers</button></p>}
      <p className="muted">Next: add each pupil's photo and the guardian's agreement under Students, then print the ID cards.</p>
    </div>)}
  </>)
}