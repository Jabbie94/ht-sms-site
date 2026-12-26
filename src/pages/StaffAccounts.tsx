import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Pending = { user_id: string; full_name: string | null; email: string | null; created_at: string }
type Staff = { user_id: string; full_name: string | null; email: string | null; role: string; level: string | null; approved: boolean; email_confirmed: boolean; last_sign_in: string | null }

const ROLE_NAME: Record<string, string> = {
  principal: 'Principal', vice_principal: 'Vice Principal', admission_officer: 'Admission Officer',
  exam_officer: 'Exam Officer', teacher: 'Teacher', bursar: 'Bursar',
}

// Principal and Vice Principal: who has a staff account. Only a Principal can approve, reject or suspend.
export default function StaffAccounts({ canDecide }: { canDecide: boolean }) {
  const [pending, setPending] = useState<Pending[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  async function load() {
    setErr('')
    const s = await supabase.rpc('staff_directory')
    if (s.error) return setErr(s.error.message)
    setStaff((s.data ?? []) as Staff[])
    if (canDecide) {
      const p = await supabase.rpc('pending_staff')
      if (p.error) return setErr(p.error.message)
      setPending((p.data ?? []) as Pending[])
    }
  }
  useEffect(() => { void load() }, [canDecide])

  async function decide(p: Pending, approve: boolean) {
    const who = p.full_name || p.email || 'this person'
    if (!window.confirm(approve ? `Approve ${who} as a teacher? They will be able to enter marks for their approved subjects.` : `Reject ${who}? The account will become a parent account.`)) return
    setErr(''); setOk('')
    const { error } = await supabase.rpc('decide_staff', { p_user: p.user_id, p_approve: approve })
    if (error) return setErr(error.message)
    setOk(approve ? `${who} is approved. They must now send their My teaching request.` : `${who} is rejected.`)
    void load()
  }
  async function suspend(s: Staff) {
    if (!window.confirm(`Suspend ${s.full_name || s.email}? They will lose all access until you approve them again.`)) return
    setErr(''); setOk('')
    const { error } = await supabase.rpc('suspend_staff', { p_user: s.user_id })
    if (error) return setErr(error.message)
    setOk(`${s.full_name || s.email} is suspended.`)
    void load()
  }

  return (
    <div style={{ padding: 16 }}>
      <h2>Staff accounts</h2>
      <p style={{ maxWidth: 700 }}>Anyone can create a teacher account on the website, but a new teacher account sees nothing until a Principal approves it. Approve only people you know. Check the name and the email address with the person before you press Approve.</p>
      {err && <p role="alert" style={{ color: '#b91c1c' }}>{err}</p>}
      {ok && <p role="status" style={{ color: '#166534' }}>{ok}</p>}

      {canDecide && (<>
        <h3>Waiting for approval</h3>
        {pending.length === 0 ? <p>No teacher accounts are waiting.</p> : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead><tr><th align="left">Name</th><th align="left">Email</th><th align="left">Created</th><th /></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.user_id} style={{ borderTop: '1px solid #e5e7eb' }}>
                  <td>{p.full_name}</td><td>{p.email}</td><td>{new Date(p.created_at).toLocaleDateString()}</td>
                  <td style={{ whiteSpace: 'nowrap' }}><button onClick={() => decide(p, true)}>Approve</button> <button onClick={() => decide(p, false)}>Reject</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>)}

      <h3 style={{ marginTop: 24 }}>All staff accounts</h3>
      <p style={{ maxWidth: 700 }}>Check this list now and then. Any person who is no longer at the school, and any test account, must be removed. A Principal or Vice Principal account that is not a real person is a serious risk.</p>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th align="left">Name</th><th align="left">Email</th><th align="left">Role</th><th align="left">Section</th><th align="left">Status</th><th align="left">Last sign-in</th><th /></tr></thead>
        <tbody>
          {staff.map((s) => (
            <tr key={s.user_id} style={{ borderTop: '1px solid #e5e7eb' }}>
              <td>{s.full_name}</td><td>{s.email}</td><td>{ROLE_NAME[s.role] ?? s.role}</td><td>{s.level ?? 'All'}</td>
              <td>{s.role === 'teacher' ? (s.approved ? 'Approved' : 'Not approved') : 'Active'}{!s.email_confirmed && ' · email not confirmed'}</td>
              <td>{s.last_sign_in ? new Date(s.last_sign_in).toLocaleDateString() : 'Never'}</td>
              <td>{canDecide && s.role === 'teacher' && s.approved && <button onClick={() => suspend(s)}>Suspend</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}