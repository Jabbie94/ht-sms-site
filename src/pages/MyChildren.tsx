import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

type Child = { student_id: string; full_name: string; reg_no: string; class_name: string | null }

// Parent screen: link a child with the one-time parent code from the school office.
export default function MyChildren() {
  const [kids, setKids] = useState<Child[]>([])
  const [reg, setReg] = useState('')
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function load() {
    const { data } = await supabase.rpc('my_children')
    setKids((data ?? []) as Child[])
  }
  useEffect(() => { void load() }, [])

  async function link(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (!reg.trim() || !code.trim()) return setMsg({ ok: false, text: 'Type the registration number and the code from the school office.' })
    setBusy(true)
    const { data, error } = await supabase.rpc('claim_parent_code', { p_reg_no: reg.trim(), p_code: code.trim() })
    setBusy(false)
    if (error) return setMsg({ ok: false, text: error.message })
    const r = Array.isArray(data) ? data[0] : data
    if (r?.ok) {
      setMsg({ ok: true, text: `${r.child_name} is now linked to your account.` })
      setReg(''); setCode('')
      void load()
    } else {
      setMsg({ ok: false, text: r?.message ?? 'The code could not be used.' })
    }
  }

  return (
    <div style={{ padding: '16px 16px 0', maxWidth: 640 }}>
      <h2>My children</h2>
      {kids.length === 0
        ? <p>No child is linked to your account yet. Ask the school office for a parent code for each child, then add it below.</p>
        : <ul>{kids.map((k) => <li key={k.student_id}><strong>{k.full_name}</strong>, {k.class_name ?? 'no class'} ({k.reg_no})</li>)}</ul>}

      <form onSubmit={link} style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: 12, margin: '12px 0' }}>
        <strong>Add a child</strong>
        <p style={{ margin: '4px 0 8px' }}>The registration number is on the child's ID card, for example HT-2024-0007. The parent code comes from the school office. It works once.</p>
        <label>Registration number<br />
          <input value={reg} onChange={(e) => setReg(e.target.value)} autoCapitalize="characters" style={{ width: '100%', maxWidth: 320 }} />
        </label>
        <br />
        <label>Parent code<br />
          <input value={code} onChange={(e) => setCode(e.target.value)} autoCapitalize="characters" placeholder="XXXX-XXXX-XXXX" style={{ width: '100%', maxWidth: 320, fontFamily: 'monospace' }} />
        </label>
        <br />
        <button type="submit" disabled={busy} style={{ marginTop: 8 }}>{busy ? 'Checking...' : 'Link my child'}</button>
        {msg && <p role={msg.ok ? 'status' : 'alert'} style={{ color: msg.ok ? '#166534' : '#b91c1c' }}>{msg.text}</p>}
      </form>
      <p style={{ fontSize: 13, color: '#475569' }}>Do you have no email or no smartphone? You do not need an account to receive messages. Ask the office to record your WhatsApp number and your agreement.</p>
    </div>
  )
}