import { useState } from 'react'
import { supabase } from '../supabase'
export default function Admission() {
  const empty = { applicant_name:'', dob:'', gender:'', class_applied:'JSS 1', guardian_name:'', guardian_phone:'', previous_school:'' }
  const [a, setA] = useState(empty); const [msg, setMsg] = useState('')
  async function send() {
    if (!a.applicant_name || !a.guardian_phone) return setMsg('Enter the applicant name and a guardian phone number.')
    const { error } = await supabase.from('applications').insert({ ...a, dob: a.dob || null })
    setMsg(error ? error.message : 'Application received. The school will contact the guardian.'); if (!error) setA(empty)
  }
  const set = (k: keyof typeof a) => (e: any) => setA({ ...a, [k]: e.target.value })
  return (<div className="card"><h2>Apply for admission</h2>
    <input placeholder="Applicant full name" value={a.applicant_name} onChange={set('applicant_name')} />
    <input type="date" value={a.dob} onChange={set('dob')} />
    <select value={a.gender} onChange={set('gender')}><option value="">Gender</option><option>Male</option><option>Female</option></select>
    <select value={a.class_applied} onChange={set('class_applied')}>{['JSS 1','JSS 2','JSS 3','SSS 1','SSS 2','SSS 3'].map(c => <option key={c}>{c}</option>)}</select>
    <input placeholder="Guardian name" value={a.guardian_name} onChange={set('guardian_name')} />
    <input placeholder="Guardian phone" value={a.guardian_phone} onChange={set('guardian_phone')} />
    <input placeholder="Previous school" value={a.previous_school} onChange={set('previous_school')} />
    <div><button className="primary" onClick={send}>Submit application</button></div><p>{msg}</p></div>)
}
