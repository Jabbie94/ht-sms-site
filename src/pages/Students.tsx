import ApplicationDocs from './ApplicationDocs'
import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'
import { compressPhoto } from '../lib/photos'

const STREAMS = ['Science', 'Commercial', 'Arts']
const isSSS = (c?: string | null) => (c ?? '').trim().toUpperCase().startsWith('SSS')

export default function Students({ role }: { role: Role }) {
  const [apps, setApps] = useState<any[]>([]); const [list, setList] = useState<any[]>([]); const [msg, setMsg] = useState('')
  const canAdmit = ['principal','vice_principal','admission_officer'].includes(role)
  const load = async () => {
    setList((await supabase.from('students').select('*').order('created_at', { ascending: false })).data ?? [])
    if (canAdmit) setApps((await supabase.from('applications').select('*').eq('status','pending')).data ?? [])
  }
  useEffect(() => { load() }, [])
   async function approve(a: any) {
    const reg = `HT-${new Date().getFullYear()}-${String(list.length + 1).padStart(4, '0')}`
    const { data: st, error } = await supabase.from('students').insert({ reg_no: reg, full_name: a.applicant_name, dob: a.dob, gender: a.gender,
      class_name: a.class_applied, stream: a.stream ?? null, guardian_name: a.guardian_name, guardian_phone: a.guardian_phone, previous_school: a.previous_school }).select('id').single()
    if (error || !st) return setMsg(error?.message ?? 'Could not admit the applicant.')
    const passport = a.documents?.passport
    if (passport) {
      const path = `${st.id}.jpg`
      const cp = await supabase.storage.from('application-docs').copy(passport, path, { destinationBucket: 'student-photos' })
      if (!cp.error) await supabase.from('students').update({ photo_path: path }).eq('id', st.id)
    }
    await supabase.from('applications').update({ status: 'approved' }).eq('id', a.id)
    setMsg(`Admitted as ${reg}`); load()
  }
  async function reject(a: any) { await supabase.from('applications').update({ status: 'rejected' }).eq('id', a.id); load() }
  async function setStream(st: any, stream: string) {
    const { error } = await supabase.from('students').update({ stream: stream || null }).eq('id', st.id)
    setMsg(error ? error.message : `${st.full_name}: stream updated.`); load()
  }
  async function upload(st: any, f?: File) {
    if (!f) return
    
    try {
      const path = `${st.id}.jpg`
      const { error } = await supabase.storage.from('student-photos').upload(path, await compressPhoto(f), { upsert: true, contentType: 'image/jpeg' })
      if (error) return setMsg(error.message)
      await supabase.from('students').update({ photo_path: path }).eq('id', st.id); setMsg('Photo saved'); load()
    } catch (e: any) { setMsg(e.message) }
  }
  return (<>
    {canAdmit && <div className="card"><h2>Pending applications</h2>{apps.length === 0 && <p>No pending applications.</p>}
      <table><tbody>{apps.map(a => <tr key={a.id}><td>{a.applicant_name}</td><td>{a.class_applied}{a.stream ? ` (${a.stream})` : ''}</td><td>{a.guardian_phone}<td><ApplicationDocs app={a} /></td></td>
        <td><button className="primary" onClick={() => approve(a)}>Admit</button> <button onClick={() => reject(a)}>Reject</button></td></tr>)}</tbody></table>
      <p className="ok">{msg}</p></div>}
    <div className="card"><h2>Student records ({list.length})</h2>
      <table><thead><tr><th>Reg. no.</th><th>Name</th><th>Class</th><th>Stream</th><th>Guardian</th><th>Photo</th></tr></thead>
      <tbody>{list.map(s => <tr key={s.id}><td>{s.reg_no}</td><td>{s.full_name}</td><td>{s.class_name}</td>
        <td>{!isSSS(s.class_name) ? '' : canAdmit
          ? <select value={s.stream ?? ''} onChange={e => setStream(s, e.target.value)}><option value="">Choose stream</option>{STREAMS.map(x => <option key={x}>{x}</option>)}</select>
          : (s.stream ?? '')}</td>
        <td>{s.guardian_name}</td><td>{canAdmit ? <label style={{ cursor: 'pointer', textDecoration: 'underline' }}>{s.photo_path ? 'Replace' : 'Add'}<input type="file" accept="image/*" hidden onChange={e => upload(s, e.target.files?.[0])} /></label> : (s.photo_path ? 'Yes' : 'No')}</td></tr>)}</tbody></table></div></>)
}