import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Pupil = { id: string; reg_no: string; full_name: string; class_name: string | null }
type Status = { student_id: string; has_account: boolean; code_kind: string | null; code_expires_at: string | null }

// Office screen: issue / revoke one-time codes. Visible to principal, vice_principal, admission_officer.
export default function StudentCodes() {
  const [pupils, setPupils] = useState<Pupil[]>([])
  const [status, setStatus] = useState<Record<string, Status>>({})
  const [q, setQ] = useState('')
  const [shown, setShown] = useState<{ p: Pupil; code: string; expires: string; kind: string } | null>(null)
  const [err, setErr] = useState('')

  async function load() {
    const [a, b] = await Promise.all([
      supabase.from('students').select('id, reg_no, full_name, class_name').order('full_name'),
      supabase.rpc('student_account_status'),
    ])
    if (a.error) return setErr(a.error.message)
    setPupils((a.data ?? []) as Pupil[])
    setStatus(Object.fromEntries(((b.data ?? []) as Status[]).map((s) => [s.student_id, s])))
  }
  useEffect(() => { load() }, [])

  async function issue(p: Pupil, kind: 'activation' | 'reset') {
    setErr('')
    const { data, error } = await supabase.rpc('issue_student_code', { p_student: p.id, p_kind: kind, p_valid_hours: 72 })
    if (error) return setErr(error.message)
    const r = Array.isArray(data) ? data[0] : data
    setShown({ p, code: r.out_code, expires: new Date(r.out_expires).toLocaleString(), kind })
    load()
  }
  async function revoke(p: Pupil) {
    const { error } = await supabase.rpc('revoke_student_code', { p_student: p.id })
    if (error) setErr(error.message); else load()
  }

  const list = pupils.filter((p) => (p.full_name + ' ' + p.reg_no).toLowerCase().includes(q.toLowerCase()))
  return (
    <div style={{ padding: 16 }}>
      <h2>Student account codes</h2>
      <p style={{ maxWidth: 640 }}>Each code works once, expires in 72 hours and is shown only now. Give it to the pupil in person or through the parent. Do not post it in a group chat.</p>
      <input placeholder="Search name or registration number" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', maxWidth: 360 }} />
      {err && <p role="alert" style={{ color: '#b91c1c' }}>{err}</p>}

      {shown && (
        <div className="print-code" style={{ border: '2px solid #0f172a', padding: 16, margin: '16px 0', maxWidth: 520 }}>
          <strong>{shown.kind === 'activation' ? 'Activation code' : 'Password reset code'}</strong>
          <p>{shown.p.full_name} ({shown.p.reg_no}{shown.p.class_name ? ', ' + shown.p.class_name : ''})</p>
          <p style={{ fontFamily: 'monospace', fontSize: 18, wordBreak: 'break-all' }}>{shown.code}</p>
          <p>Valid until {shown.expires}. Single use.</p>
          <button onClick={() => navigator.clipboard.writeText(shown.code)}>Copy</button>{' '}
          <button onClick={() => window.print()}>Print</button>{' '}
          <button onClick={() => setShown(null)}>Done, hide code</button>
        </div>
      )}

      <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 12 }}>
        <thead><tr><th align="left">Name</th><th align="left">Reg. no.</th><th align="left">Class</th><th align="left">Account</th><th /></tr></thead>
        <tbody>
          {list.map((p) => {
            const s = status[p.id]
            return (
              <tr key={p.id} style={{ borderTop: '1px solid #e5e7eb' }}>
                <td>{p.full_name}</td><td>{p.reg_no}</td><td>{p.class_name}</td>
                <td>{s?.has_account ? 'Active' : 'Not activated'}{s?.code_kind ? ` · ${s.code_kind} code open` : ''}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {s?.has_account
                    ? <button onClick={() => issue(p, 'reset')}>Reset code</button>
                    : <button onClick={() => issue(p, 'activation')}>Issue code</button>}
                  {s?.code_kind && <> <button onClick={() => revoke(p)}>Revoke</button></>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}