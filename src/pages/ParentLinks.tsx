import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Sugg = { parent_id: string; parent_name: string | null; parent_phone: string | null; student_id: string; student_name: string; reg_no: string; class_name: string | null; guardian_name: string | null }
type Pupil = { id: string; reg_no: string; full_name: string; class_name: string | null }
type Parent = { parent_id: string; full_name: string | null; phone: string | null }

// Office screen: link parents to children. Visible to principal, vice_principal, admission_officer.
export default function ParentLinks() {
  const [sugg, setSugg] = useState<Sugg[]>([])
  const [q, setQ] = useState('')
  const [pupils, setPupils] = useState<Pupil[]>([])
  const [pupil, setPupil] = useState<Pupil | null>(null)
  const [linked, setLinked] = useState<Parent[]>([])
  const [label, setLabel] = useState('Mother')
  const [shown, setShown] = useState<{ code: string; expires: string; label: string } | null>(null)
  const [pq, setPq] = useState('')
  const [found, setFound] = useState<Parent[]>([])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  async function loadSugg() {
    const { data, error } = await supabase.rpc('parent_link_suggestions')
    if (error) return setErr(error.message)
    setSugg((data ?? []) as Sugg[])
  }
  useEffect(() => { void loadSugg() }, [])

  useEffect(() => {
    const t = q.trim()
    if (t.length < 2) { setPupils([]); return }
    let stop = false
    void supabase.from('students').select('id, reg_no, full_name, class_name')
      .or(`full_name.ilike.%${t.replace(/[%,()]/g, '')}%,reg_no.ilike.%${t.replace(/[%,()]/g, '')}%`).order('full_name').limit(15)
      .then(({ data }: { data: unknown }) => { if (!stop) setPupils((data ?? []) as Pupil[]) })
    return () => { stop = true }
  }, [q])

  async function loadLinked(p: Pupil) {
    const { data, error } = await supabase.rpc('linked_parents', { p_student: p.id })
    if (error) setErr(error.message)
    setLinked((data ?? []) as Parent[])
  }
  function choose(p: Pupil) { setPupil(p); setShown(null); setFound([]); setPq(''); setErr(''); setOk(''); void loadLinked(p) }

  async function approve(s: Sugg) {
    setErr(''); setOk('')
    const { error } = await supabase.rpc('link_parent_office', { p_student: s.student_id, p_parent: s.parent_id })
    if (error) return setErr(error.message)
    setOk(`${s.parent_name ?? 'The parent'} is now linked to ${s.student_name}.`)
    void loadSugg(); if (pupil?.id === s.student_id) void loadLinked(pupil)
  }
  async function issue() {
    if (!pupil) return
    setErr(''); setOk('')
    const { data, error } = await supabase.rpc('issue_parent_code', { p_student: pupil.id, p_label: label })
    if (error) return setErr(error.message)
    const r = Array.isArray(data) ? data[0] : data
    setShown({ code: r.out_code, expires: new Date(r.out_expires).toLocaleDateString(), label })
  }
  async function revoke() {
    if (!pupil) return
    const { error } = await supabase.rpc('revoke_parent_codes', { p_student: pupil.id })
    if (error) setErr(error.message); else { setShown(null); setOk('All open parent codes for this pupil are cancelled.') }
  }
  async function search() {
    setErr('')
    const { data, error } = await supabase.rpc('find_parents', { p_q: pq })
    if (error) return setErr(error.message)
    setFound((data ?? []) as Parent[])
  }
  async function linkNow(par: Parent) {
    if (!pupil) return
    setErr(''); setOk('')
    const { error } = await supabase.rpc('link_parent_office', { p_student: pupil.id, p_parent: par.parent_id })
    if (error) return setErr(error.message)
    setOk(`${par.full_name ?? 'The parent'} is now linked to ${pupil.full_name}.`)
    void loadLinked(pupil); void loadSugg()
  }
  async function unlink(par: Parent) {
    if (!pupil || !window.confirm(`Remove ${par.full_name ?? 'this parent'} from ${pupil.full_name}?`)) return
    const { error } = await supabase.rpc('unlink_parent_office', { p_student: pupil.id, p_parent: par.parent_id })
    if (error) return setErr(error.message)
    void loadLinked(pupil); void loadSugg()
  }

  return (
    <div style={{ padding: 16 }}>
      <h2>Link parents to children</h2>
      <p style={{ maxWidth: 680 }}>A parent sees a child only after the school links them. Never link a parent whose identity you have not checked. Give a parent code in person. It works once and expires in 14 days.</p>
      {err && <p role="alert" style={{ color: '#b91c1c' }}>{err}</p>}
      {ok && <p role="status" style={{ color: '#166534' }}>{ok}</p>}

      <h3>1. Suggested links</h3>
      <p style={{ maxWidth: 680 }}>These parents have an account with the same phone number as the guardian on the pupil record. Check the name, then press Approve. Nothing is linked until you do.</p>
      {sugg.length === 0 ? <p>No suggestions now.</p> : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th align="left">Parent account</th><th align="left">Pupil</th><th align="left">Guardian on record</th><th /></tr></thead>
          <tbody>
            {sugg.map((s) => (
              <tr key={s.parent_id + s.student_id} style={{ borderTop: '1px solid #e5e7eb' }}>
                <td>{s.parent_name} <small>({s.parent_phone})</small></td>
                <td>{s.student_name} <small>{s.reg_no}, {s.class_name}</small></td>
                <td>{s.guardian_name}</td>
                <td><button onClick={() => approve(s)}>Approve</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h3 style={{ marginTop: 24 }}>2. Link by pupil</h3>
      <input placeholder="Search pupil by name or registration number" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', maxWidth: 360 }} />
      {pupils.length > 0 && !pupil && (
        <ul>{pupils.map((p) => <li key={p.id}><button onClick={() => choose(p)}>{p.full_name} ({p.reg_no}, {p.class_name})</button></li>)}</ul>
      )}

      {pupil && (
        <div style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: 12, marginTop: 12, maxWidth: 680 }}>
          <strong>{pupil.full_name}</strong> ({pupil.reg_no}, {pupil.class_name}) <button onClick={() => { setPupil(null); setShown(null) }}>Choose another pupil</button>
          <p style={{ marginBottom: 4 }}><strong>Linked parents:</strong></p>
          {linked.length === 0 ? <p style={{ marginTop: 0 }}>None yet.</p> : (
            <ul style={{ marginTop: 0 }}>{linked.map((l) => <li key={l.parent_id}>{l.full_name} {l.phone && <small>({l.phone})</small>} <button onClick={() => unlink(l)}>Remove</button></li>)}</ul>
          )}

          <p style={{ marginBottom: 4 }}><strong>Give a parent code</strong></p>
          <select value={label} onChange={(e) => setLabel(e.target.value)}>
            <option>Mother</option><option>Father</option><option>Guardian</option>
          </select>{' '}
          <button onClick={issue}>Issue parent code</button>{' '}
          <button onClick={revoke}>Cancel open codes</button>

          {shown && (
            <div className="print-code" style={{ border: '2px solid #0f172a', padding: 12, margin: '12px 0' }}>
              <strong>Parent code ({shown.label})</strong>
              <p style={{ margin: '4px 0' }}>{pupil.full_name}, registration number {pupil.reg_no}</p>
              <p style={{ fontFamily: 'monospace', fontSize: 20 }}>{shown.code}</p>
              <p style={{ margin: '4px 0' }}>Open the school website, make a parent account, go to My children and type the registration number and this code. Valid until {shown.expires}. Works once.</p>
              <button onClick={() => navigator.clipboard.writeText(shown.code)}>Copy</button>{' '}
              <button onClick={() => window.print()}>Print</button>{' '}
              <button onClick={() => setShown(null)}>Done, hide code</button>
            </div>
          )}

          <p style={{ marginBottom: 4, marginTop: 16 }}><strong>Or link a parent who already has an account</strong> (after checking who they are)</p>
          <input placeholder="Parent name or phone, at least 3 characters" value={pq} onChange={(e) => setPq(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void search() }} style={{ width: '100%', maxWidth: 320 }} />{' '}
          <button onClick={search}>Search</button>
          {found.length > 0 && (
            <ul>{found.map((f) => <li key={f.parent_id}>{f.full_name} {f.phone && <small>({f.phone})</small>} <button onClick={() => linkNow(f)}>Link to {pupil.full_name.split(' ')[0]}</button></li>)}</ul>
          )}
        </div>
      )}
    </div>
  )
}