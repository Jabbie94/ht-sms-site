import { useEffect, useState } from 'react'
import { supabase, Role } from './supabase'
import Attendance from './pages/Attendance'
import Lessons from './pages/Lessons'
import Admission from './pages/Admission'
import Students from './pages/Students'
import Results from './pages/Results'
import Parent from './pages/Parent'
import IdCards from './pages/IdCards'
import Scan from './pages/Scan'
import { SCHOOL } from './school'

type Tab = 'apply'|'students'|'results'|'family'|'scan'|'idcards'|'attendance'|'lessons'
const NAV: Record<Role, Tab[]> = {
  principal:['students','results','scan','idcards','attendance','lessons'], vice_principal:['students','results','scan','idcards','attendance','lessons'],
  admission_officer:['students','idcards'], exam_officer:['results','scan'], teacher:['results','scan','attendance','lessons'],
  bursar:['students'], parent:['family','attendance','lessons'], student:['family','attendance','lessons'] }
const LABEL: Record<Tab,string> = { apply:'Apply for admission', students:'Students', results:'Results', family:'My children', scan:'Scan marks', idcards:'ID cards', attendance:'Attendance', lessons:'Online lessons' }

export default function App() {
  const [user, setUser] = useState<{ id: string } | null>(null)
  const [role, setRole] = useState<Role>('parent')
  const [name, setName] = useState('')
  const [tab, setTab] = useState<Tab>('apply')
  const [mode, setMode] = useState<'in'|'up'>('in')
  const [f, setF] = useState({ email:'', password:'', full_name:'' })
  const [msg, setMsg] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null))
    return () => sub.subscription.unsubscribe()
  }, [])
  useEffect(() => {
  if (!user) return

  const userId = user.id

  async function loadProfile() {
    const { data, error } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', userId)
      .single()

    if (error) {
      console.error('Profile loading error:', error.message)
      return
    }

    if (data) {
  const userRole = data.role as Role

  console.log('Logged-in user role:', userRole)

  setRole(userRole)
  setName(data.full_name)

  const allowedTabs = NAV[userRole]
  if (allowedTabs) {
    setTab(allowedTabs[0])
  }
}
  }

  loadProfile()
}, [user])

  async function submit() {
    setMsg('')
    const r = mode === 'in'
      ? await supabase.auth.signInWithPassword({ email: f.email, password: f.password })
      : await supabase.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.full_name } } })
    if (r.error) setMsg(r.error.message)
    else if (mode === 'up') setMsg('Account created. Check your email if confirmation is enabled.')
  }

  if (!user) return (<>
    <header><div><h1 style={{margin:0}}><img src={SCHOOL.badge} alt="" style={{height:40,verticalAlign:'middle',marginRight:10}} />{SCHOOL.name}</h1><small>Education is Light</small></div></header>
    <main>
      <div className="card"><h2>{mode === 'in' ? 'Sign in' : 'Create parent account'}</h2>
        {mode === 'up' && <input placeholder="Full name" value={f.full_name} onChange={e => setF({ ...f, full_name: e.target.value })} />}
        <input placeholder="Email" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
        <input placeholder="Password" type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} />
        <button className="primary" onClick={submit}>{mode === 'in' ? 'Sign in' : 'Create account'}</button>{' '}
        <button onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>{mode === 'in' ? 'New parent? Register' : 'Back to sign in'}</button>
        <p className="err">{msg}</p></div>
      <Admission />
    </main></>)

  return (<>
    <header><div><h1 style={{margin:0}}><img src={SCHOOL.badge} alt="" style={{height:40,verticalAlign:'middle',marginRight:10}} />{SCHOOL.name}</h1><small>{name} ({role.replace('_',' ')})</small></div>
      <button onClick={() => supabase.auth.signOut()}>Sign out</button></header>
    <nav>{NAV[role].map(t => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{LABEL[t]}</button>)}</nav>
    <main>
      {tab === 'students' && <Students role={role} />}
      {tab === 'results' && <Results role={role} userId={user.id} />}
      {tab === 'family' && <Parent />}
      {tab === 'scan' && <Scan userId={user.id} />}
      {tab === 'idcards' && <IdCards />}
      {tab === 'attendance' && <Attendance role={role} userId={user.id} />}
      {tab === 'lessons' && <Lessons role={role} userId={user.id} />}
    </main><footer style={{textAlign:'center',padding:16,fontSize:13}}>{SCHOOL.address} · {SCHOOL.phone}</footer></>)
    }