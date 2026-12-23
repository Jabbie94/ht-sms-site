import { useState } from 'react'
import { supabase } from '../supabase'

const FN = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/student-auth`
type Mode = 'login' | 'activate' | 'reset'

export default function StudentAuth({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<Mode>('login')
  const [reg, setReg] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function call(body: Record<string, string>) {
    const res = await fetch(FN, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY },
      body: JSON.stringify(body),
    })
    return { status: res.status, data: await res.json().catch(() => ({})) }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setMsg(null)
    if (mode !== 'login' && pw !== pw2) return setMsg({ ok: false, text: 'The two passwords do not match.' })
    setBusy(true)
    try {
      const body: Record<string, string> =
        mode === 'login' ? { action: 'login', reg, password: pw }
        : { action: mode, reg, name, code, password: pw }
      const { data } = await call(body)
      if (data.error) return setMsg({ ok: false, text: data.error })
      if (mode === 'login' && data.session) {
        const { error } = await supabase.auth.setSession(data.session)
        if (error) setMsg({ ok: false, text: 'Could not sign in. Try again.' })
        return
      }
      setMsg({ ok: true, text: mode === 'activate' ? 'Account ready. You can now sign in.' : 'Password changed. You can now sign in.' })
      setMode('login'); setPw(''); setPw2(''); setCode('')
    } catch {
      setMsg({ ok: false, text: 'Network problem. Check your connection and try again.' })
    } finally { setBusy(false) }
  }

  const title = mode === 'login' ? 'Student sign in' : mode === 'activate' ? 'Activate your account' : 'Reset your password'
  return (
    <div style={{ maxWidth: 420, margin: '40px auto', padding: 16 }}>
      <h2>{title}</h2>
      <form onSubmit={submit} autoComplete="off">
        <label>Registration number
          <input value={reg} onChange={(e) => setReg(e.target.value)} required autoCapitalize="characters" />
        </label>
        {mode !== 'login' && (<>
          <label>Full name (as on the school record)
            <input value={name} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label>{mode === 'activate' ? 'Activation code from the school office' : 'Reset code from the school office'}
            <input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX-XXXX" />
          </label>
        </>)}
        <label>{mode === 'login' ? 'Password' : 'New password (10+ characters, capitals, small letters, numbers)'}
          <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        </label>
        {mode !== 'login' && (
          <label>Confirm password
            <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required autoComplete="new-password" />
          </label>
        )}
        {msg && <p role="alert" style={{ color: msg.ok ? '#166534' : '#b91c1c' }}>{msg.text}</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Continue'}</button>
      </form>
      <p style={{ marginTop: 16 }}>
        {mode !== 'login' && <a href="#" onClick={(e) => { e.preventDefault(); setMode('login'); setMsg(null) }}>Back to sign in</a>}
        {mode === 'login' && <>
          <a href="#" onClick={(e) => { e.preventDefault(); setMode('activate'); setMsg(null) }}>First time? Activate your account</a><br />
          <a href="#" onClick={(e) => { e.preventDefault(); setMode('reset'); setMsg(null) }}>Forgot password?</a>
        </>}
      </p>
      <p><a href="#" onClick={(e) => { e.preventDefault(); onBack() }}>Staff and parent sign in</a></p>
    </div>
  )
}