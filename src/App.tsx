import StudentResults from './pages/StudentResults'
import NotificationBell from './pages/NotificationBell'
import { useEffect, useState } from 'react'
import { supabase, Role } from './supabase'
import Attendance from './pages/Attendance'
import Lessons from './pages/Lessons'
import Admission from './pages/Admission'
import Students from './pages/Students'
import Results from './pages/Results'
import Parent from './pages/Parent'
import IdCards from './pages/IdCards'
import ExamLabels from './pages/ExamLabels'
import ContinuingPupils from './pages/ContinuingPupils'
import LeavingDocs from './pages/LeavingDocs'
import ImportPupils from './pages/ImportPupils'
import Scan from './pages/Scan'
import ReportCards from './pages/ReportCards'
import StudentAuth from './pages/StudentAuth'
import StudentCodes from './pages/StudentCodes'
import SecurityLog from './pages/SecurityLog'
import NotifyParents from './pages/NotifyParents'
import AbsenceWatch from './pages/AbsenceWatch'
import MessagesToSend from './pages/MessagesToSend'
import Traits from './pages/Traits'
import MyAlerts from './pages/MyAlerts'
import MyTeaching from './pages/MyTeaching'
import TeachingApprovals from './pages/TeachingApprovals'
import MyChildren from './pages/MyChildren'
import ParentLinks from './pages/ParentLinks'
import FormTeachers from './pages/FormTeachers'
import ExamPapers from './pages/ExamPapers'
import StaffAccounts from './pages/StaffAccounts'
import { SCHOOL } from './school'

type Tab =
  | 'apply'
  | 'students'
  | 'results'
  | 'family'
  | 'scan'
  | 'idcards'
  | 'attendance'
  | 'lessons'
  | 'reports'
  | 'codes'
  | 'security'
  | 'notify'
  | 'watch'
  | 'outbox'
  | 'traits'
  | 'myalerts'
  | 'myteaching'
  | 'approvals'
  | 'examlabels'
  | 'continuing'
  | 'leaving'
  | 'import'
  | 'parentlinks'
  | 'formteachers'
  | 'exampapers'
  | 'staff'

const NAV: Record<Role, Tab[]> = {
  principal: ['students', 'import', 'continuing', 'leaving', 'approvals', 'formteachers', 'exampapers', 'results', 'reports', 'traits', 'scan', 'examlabels', 'idcards', 'attendance', 'lessons', 'codes', 'parentlinks', 'staff', 'security', 'notify', 'watch', 'outbox'],
  vice_principal: ['students', 'import', 'continuing', 'leaving', 'formteachers', 'exampapers', 'results', 'reports', 'traits', 'scan', 'examlabels', 'idcards', 'attendance', 'lessons', 'codes', 'parentlinks', 'staff', 'security', 'notify', 'watch', 'outbox'],
  admission_officer: ['students', 'import', 'continuing', 'idcards', 'codes', 'parentlinks', 'watch', 'outbox'],
  exam_officer: ['exampapers', 'results', 'leaving', 'reports', 'traits', 'scan', 'examlabels', 'notify'],
  teacher: ['myteaching', 'exampapers', 'results', 'traits', 'scan', 'attendance', 'lessons'],
  bursar: ['students'],
  parent: ['family', 'myalerts', 'attendance', 'lessons'],
  student: ['results', 'attendance', 'lessons']
}

const LABEL: Record<Tab, string> = {
  apply: 'Apply for admission',
  students: 'Students',
  results: 'Results',
  family: 'My children',
  scan: 'Scan marks',
  idcards: 'ID cards',
  attendance: 'Attendance',
  lessons: 'Online lessons',
  reports: 'Report cards',
  codes: 'Student codes',
  security: 'Security log',
  notify: 'Notify parents',
  watch: 'Absence watch',
  outbox: 'Messages to send',
  traits: 'Conduct and skills',
  myalerts: 'My alerts',
  myteaching: 'My teaching',
  approvals: 'Teaching approvals',
  examlabels: 'Exam labels',
  continuing: 'Continuing pupils',
  leaving: 'Leaving documents',
  import: 'Add existing pupils',
  parentlinks: 'Link parents',
  formteachers: 'Form teachers',
  exampapers: 'Exam papers',
  staff: 'Staff accounts'
}

export default function App() {
  const [user, setUser] = useState<{ id: string } | null>(null)
  const [role, setRole] = useState<Role>('parent')
  const [name, setName] = useState('')
  const [tab, setTab] = useState<Tab>('apply')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [studentScreen, setStudentScreen] = useState(false)
const [registrationRole, setRegistrationRole] =
  useState<'parent' | 'teacher'>('parent')
  // Number of parent messages waiting for the office to send (shown on the Messages tab)
  const [waiting, setWaiting] = useState(0)
  // A teacher account that a Principal has not approved yet
  const [pendingApproval, setPendingApproval] = useState(false)
  useEffect(() => {
    if (!user || !NAV[role]?.includes('outbox')) { setWaiting(0); return }
    let stop = false
    const check = async () => {
      const { data } = await supabase.rpc('outbox_pending', { p_limit: 300 })
      if (!stop) setWaiting(Array.isArray(data) ? data.length : 0)
    }
    void check()
    const timer = setInterval(check, 120000)
    return () => { stop = true; clearInterval(timer) }
  }, [user, role, tab])
  const [recovery, setRecovery] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const [f, setF] = useState({
    email: '',
    password: '',
    full_name: ''
  })

  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)

  // Monitor Supabase login and password recovery events.
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setMsg(error.message)
        return
      }
      setUser(data.session?.user ?? null)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null)

      if (event === 'PASSWORD_RECOVERY') {
        setRecovery(true)
        setMsg('')
      }
    })

    return () => sub.subscription.unsubscribe()
  }, [])

  // Load the user's profile and role.
  useEffect(() => {
    if (!user || recovery) return

    const userId = user.id

    async function loadProfile() {
      const { data, error } = await supabase
        .from('profiles')
        .select('role, full_name')
        .eq('id', userId)
        .single()

      if (error) {
        console.error('Profile loading error:', error.message)
        setMsg(error.message)
        return
      }

      if (data) {
        const userRole = data.role as Role

        setRole(userRole)
        const pend = await supabase.rpc('my_account_pending')
        setPendingApproval(pend.data === true)
        setName(data.full_name)

        const allowedTabs = NAV[userRole]
        if (allowedTabs) {
          setTab(allowedTabs[0])
        }
      }
    }

    loadProfile()
  }, [user, recovery])

  // Sign in or create an account.
  async function submit() {
    setMsg('')

    if (mode === 'up') {
      if (!f.full_name.trim()) { setMsg('Type your full name.'); return }
      if (f.password.length < 10 || !/[a-z]/.test(f.password) || !/[A-Z]/.test(f.password) || !/[0-9]/.test(f.password)) {
        setMsg('The password needs at least 10 characters with capital letters, small letters and numbers.')
        return
      }
    }

    setLoading(true)

    try {
      const result = mode === 'in'
        ? await supabase.auth.signInWithPassword({
            email: f.email,
            password: f.password
          })
        : await supabase.auth.signUp({
            email: f.email,
            password: f.password,
            options: {
  data: {
    full_name: f.full_name.trim(),
    requested_role: registrationRole
  }
}
          })

      if (result.error) {
        setMsg(result.error.message)
      } else if (mode === 'up') {
        setMsg('Account created. Check your email if confirmation is enabled.')
      }
    } catch {
      setMsg('Unable to complete your request. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Send password recovery email.
  async function forgotPassword() {
    setMsg('')

    if (!f.email.trim()) {
      setMsg('Enter your email address first.')
      return
    }

    setLoading(true)

    try {
      const redirectTo =
        window.location.origin + import.meta.env.BASE_URL

      const { error } = await supabase.auth.resetPasswordForEmail(
        f.email.trim(),
        { redirectTo }
      )

      if (error) {
        setMsg(error.message)
      } else {
        setMsg('Password reset email sent. Open the link in your email.')
      }
    } catch {
      setMsg('Unable to send the recovery email. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Save the new password.
  async function updatePassword() {
    setMsg('')

    if (newPassword.length < 10) {
      setMsg('Your new password must contain at least 10 characters.')
      return
    }

    if (newPassword !== confirmPassword) {
      setMsg('The passwords do not match.')
      return
    }

    setLoading(true)

    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      })

      if (error) {
        setMsg(error.message)
        return
      }

      await supabase.auth.signOut()

      setRecovery(false)
      setNewPassword('')
      setConfirmPassword('')
      setF({ email: f.email, password: '', full_name: '' })
      setMode('in')
      setMsg('Password changed successfully. Please sign in with your new password.')
    } catch {
      setMsg('Password update failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Password recovery screen.
  if (recovery) {
    return (
      <>
        <header>
          <div>
            <h1 style={{ margin: 0 }}>
              <img
                src={SCHOOL.badge}
                alt=""
                style={{
                  height: 40,
                  verticalAlign: 'middle',
                  marginRight: 10
                }}
              />
              {SCHOOL.name}
            </h1>
            <small>Education is Light</small>
          </div>
        </header>

        <main>
          <div className="card">
            <h2>Reset your password</h2>

            <p>Enter your new password below.</p>

            <input
              type="password"
              placeholder="New password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
            />

            <input
              type="password"
              placeholder="Confirm new password"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
            />

            <button
              className="primary"
              onClick={updatePassword}
              disabled={loading}
            >
              {loading ? 'Updating...' : 'Update password'}
            </button>

            <p className="err">{msg}</p>
          </div>
        </main>
      </>
    )
  }

  // Student sign in / activation screen.
  if (!user && studentScreen) {
    return <StudentAuth onBack={() => setStudentScreen(false)} />
  }

  // Login and registration screen.
  if (!user) {
    return (
      <>
        <header>
          <div>
            <h1 style={{ margin: 0 }}>
              <img
                src={SCHOOL.badge}
                alt=""
                style={{
                  height: 40,
                  verticalAlign: 'middle',
                  marginRight: 10
                }}
              />
              {SCHOOL.name}
            </h1>
            <small>Education is Light</small>
          </div>
        </header>

        <main>
          <div className="card">
            <h2>{mode === 'in' ? 'Sign in' : 'Create account'}</h2>

            {mode === 'up' && (
              <input
                placeholder="Full name"
                value={f.full_name}
                onChange={e =>
                  setF({ ...f, full_name: e.target.value })
                }
              />
            )}
{mode === 'up' && (
<select
  value={registrationRole}
  onChange={e =>
    setRegistrationRole(
      e.target.value as 'parent' | 'teacher'
    )
  }
  disabled={loading}
>
  <option value="parent">Parent</option>
  <option value="teacher">Teacher</option>
</select>
)}
            <input
              placeholder="Email"
              type="email"
              value={f.email}
              onChange={e => setF({ ...f, email: e.target.value })}
            />

            <input
              placeholder="Password"
              type="password"
              value={f.password}
              onChange={e => setF({ ...f, password: e.target.value })}
            />

            <button
              className="primary"
              onClick={submit}
              disabled={loading}
            >
              {loading
                ? 'Please wait...'
                : mode === 'in'
                  ? 'Sign in'
                  : 'Create account'}
            </button>

            {' '}

            {mode === 'in' && (
              <button
                onClick={forgotPassword}
                disabled={loading}
              >
                Forgot password?
              </button>
            )}

            <p>
              <button
                onClick={() => {
                  setMode(mode === 'in' ? 'up' : 'in')
                  setMsg('')
                }}
              >
                {mode === 'in'
                  ? 'New user? Register'
                  : 'Back to sign in'}
              </button>
            </p>

            <p>
              <button onClick={() => setStudentScreen(true)}>
                Student sign in or activation
              </button>
            </p>

            <p className="err">{msg}</p>
          </div>

          <Admission />
        </main>
      </>
    )
  }

  // A new teacher account waits here until a Principal approves it.
  if (pendingApproval) {
    return (
      <main>
        <div className="card">
          <h2>Your account is waiting for approval</h2>
          <p>Your teacher account has been created. A Principal of the school must approve it before you can see any pupils or enter any marks. Please tell the school office that you have registered, then sign in again later.</p>
          <button onClick={() => supabase.auth.signOut()}>Sign out</button>
        </div>
      </main>
    )
  }

  // Main authenticated dashboard.
  return (
    <>
      <header>
        <div>
          <h1 style={{ margin: 0 }}>
            <img
              src={SCHOOL.badge}
              alt=""
              style={{
                height: 40,
                verticalAlign: 'middle',
                marginRight: 10
              }}
            />
            {SCHOOL.name}
          </h1>
          <small>{name} ({role.replace('_', ' ')})</small>
        </div>

        <span><NotificationBell userId={user.id} /><button onClick={() => supabase.auth.signOut()}>Sign out</button></span>
      </header>

      <nav>
        {NAV[role].map(t => (
          <button
            key={t}
            className={tab === t ? 'on' : ''}
            onClick={() => setTab(t)}
          >
            {LABEL[t]}
            {t === 'outbox' && waiting > 0 && (
              <span style={{ background: '#c0392b', color: '#fff', borderRadius: 10, padding: '1px 7px', marginLeft: 6, fontSize: 12 }}>{waiting}</span>
            )}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'students' && <Students role={role} />}
        {tab === 'results' && (
  role === 'student'
    ? <StudentResults userId={user.id} />
    : <Results role={role} userId={user.id} />
)}
        {tab === 'family' && (<><MyChildren /><Parent /></>)}
        {tab === 'reports' && <ReportCards />}
        {tab === 'codes' && <StudentCodes />}
        {tab === 'parentlinks' && <ParentLinks />}
        {tab === 'staff' && <StaffAccounts canDecide={role === 'principal'} />}
        {tab === 'security' && <SecurityLog />}
        {tab === 'notify' && <NotifyParents />}
        {tab === 'watch' && <AbsenceWatch />}
        {tab === 'outbox' && <MessagesToSend />}
        {tab === 'traits' && <Traits role={role} />}
        {tab === 'myalerts' && <MyAlerts />}
        {tab === 'myteaching' && <MyTeaching userId={user.id} />}
        {tab === 'approvals' && <TeachingApprovals />}
        {tab === 'exampapers' && <ExamPapers role={role} userId={user.id} />}
        {tab === 'formteachers' && <FormTeachers canAssign={role === 'principal'} />}
        {tab === 'scan' && <Scan userId={user.id} />}
        {tab === 'idcards' && <IdCards />}
        {tab === 'examlabels' && <ExamLabels />}
        {tab === 'continuing' && <ContinuingPupils />}
        {tab === 'leaving' && <LeavingDocs />}
        {tab === 'import' && <ImportPupils />}
        {tab === 'attendance' && (
          <Attendance role={role} userId={user.id} />
        )}
        {tab === 'lessons' && <Lessons role={role} userId={user.id} />}
      </main>

      <footer
        style={{
          textAlign: 'center',
          padding: 16,
          fontSize: 13
        }}
      >
        {SCHOOL.address} · {SCHOOL.phone}
      </footer>
    </>
  )
}