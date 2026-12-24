import ApplicationDocs from './ApplicationDocs'
import { useEffect, useState } from 'react'
import { supabase, Role } from '../supabase'
import { compressPhoto } from '../lib/photos'

const STREAMS = ['Science', 'Commercial', 'Arts']
const isSSS = (c?: string | null) => (c ?? '').trim().toUpperCase().startsWith('SSS')

export default function Students({ role }: { role: Role }) {
  const [apps, setApps] = useState<any[]>([]); const [list, setList] = useState<any[]>([]); const [msg, setMsg] = useState('')
  const canAdmit = ['principal','vice_principal','admission_officer'].includes(role)
  const [ed, setEd] = useState<{ id: string; phone: string; channel: 'whatsapp' | 'sms'; agreed: boolean; had: string | null } | null>(null)
  const alertText = (s: any) => (s.alert_channel === 'whatsapp' || s.alert_channel === 'sms') && s.alert_consent_at ? (s.alert_channel === 'sms' ? 'SMS' : 'WhatsApp') : 'Off'
  async function saveContact() {
    if (!ed) return
    const digits = ed.phone.replace(/[^0-9]/g, '')
    if (ed.agreed && !/^(232)?0?[0-9]{8}$/.test(digits)) return setMsg('Enter a valid phone number, for example 076 123456, or untick the agreement.')
    const { error } = await supabase.from('students').update({
      guardian_phone: ed.phone.trim() || null,
      alert_channel: ed.agreed ? ed.channel : 'none',
      alert_consent_at: ed.agreed ? (ed.had ?? new Date().toISOString()) : null,
    }).eq('id', ed.id)
    if (error) return setMsg(error.message)
    setMsg('Guardian contact saved.'); setEd(null); load()
  }
  const load = async () => {
    setList((await supabase.from('students').select('*').order('created_at', { ascending: false })).data ?? [])
    if (canAdmit) setApps((await supabase.from('applications').select('*').eq('status','pending')).data ?? [])
  }
  useEffect(() => { load() }, [])
  async function approve(a: any) {
    // The database counts every pupil, so a leader who sees only one section cannot create a duplicate number
    const rpc = await supabase.rpc('next_reg_no')
    const reg: string = rpc.error || !rpc.data ? `HT-${new Date().getFullYear()}-${String(list.length + 1).padStart(4, '0')}` : (rpc.data as string)
    const agreed = !!a.alert_consent && (a.alert_channel === 'whatsapp' || a.alert_channel === 'sms')
    const { data: st, error } = await supabase.from('students').insert({ reg_no: reg, full_name: a.applicant_name, dob: a.dob, gender: a.gender,
      class_name: a.class_applied, stream: a.stream ?? null, guardian_name: a.guardian_name, guardian_phone: a.guardian_phone, previous_school: a.previous_school,
      alert_channel: agreed ? a.alert_channel : 'none', alert_consent_at: agreed ? (a.created_at ?? new Date().toISOString()) : null }).select('id').single()
    if (error || !st) return setMsg(error?.message ?? 'Could not admit the applicant.')
    let photoNote = ''
    const passport = a.documents?.passport
    if (!passport) photoNote = ' No passport photo was uploaded, so add a photo on the pupil record.'
    else {
      const path = `${st.id}.jpg`
      let err: string | null = null
      const cp = await supabase.storage.from('application-docs').copy(passport, path, { destinationBucket: 'student-photos' })
      if (cp.error) {
        // Fall back to downloading the passport and uploading it again
        const dl = await supabase.storage.from('application-docs').download(passport)
        if (dl.error || !dl.data) err = dl.error?.message ?? cp.error.message
        else {
          const up = await supabase.storage.from('student-photos').upload(path, dl.data, { upsert: true, contentType: 'image/jpeg' })
          if (up.error) err = up.error.message
        }
      }
      if (!err) {
        const upd = await supabase.from('students').update({ photo_path: path }).eq('id', st.id)
        if (upd.error) err = upd.error.message
      }
      if (err) photoNote = ` The passport photo could not be copied (${err}). Add the photo on the pupil record.`
    }
    await supabase.from('applications').update({ status: 'approved' }).eq('id', a.id)
    setMsg(`Admitted as ${reg}.${photoNote}`); load()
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
      const upd = await supabase.from('students').update({ photo_path: path }).eq('id', st.id)
      if (upd.error) return setMsg(`The photo was uploaded but could not be linked to the pupil: ${upd.error.message}`)
      setMsg('Photo saved'); load()
    } catch (e: any) { setMsg(e.message) }
  }
  return (<>
    {canAdmit && <div className="card"><h2>Pending applications</h2>{apps.length === 0 && <p>No pending applications.</p>}
      <table><tbody>{apps.map(a => <tr key={a.id}><td>{a.applicant_name}</td><td>{a.class_applied}{a.stream ? ` (${a.stream})` : ''}</td><td>{a.guardian_phone}{a.alert_consent ? ` (agreed to ${a.alert_channel === 'sms' ? 'SMS' : 'WhatsApp'})` : ''}</td><td><ApplicationDocs app={a} /></td>
        <td><button className="primary" onClick={() => approve(a)}>Admit</button> <button onClick={() => reject(a)}>Reject</button></td></tr>)}</tbody></table>
      <p className="ok">{msg}</p></div>}
    {canAdmit && ed && <div className="card"><h2>Guardian contact: {list.find(x => x.id === ed.id)?.full_name}</h2>
      <input placeholder="Guardian phone" value={ed.phone} onChange={e => setEd({ ...ed, phone: e.target.value })} />
      <p><label><input type="checkbox" checked={ed.agreed} onChange={e => setEd({ ...ed, agreed: e.target.checked })} />{' '}
        The guardian has agreed to receive messages about this pupil (on the admission form, on paper or by phone).</label></p>
      {ed.agreed && <p>Send by:{' '}
        <label><input type="radio" checked={ed.channel === 'whatsapp'} onChange={() => setEd({ ...ed, channel: 'whatsapp' })} /> WhatsApp (recommended)</label>{' '}
        <label><input type="radio" checked={ed.channel === 'sms'} onChange={() => setEd({ ...ed, channel: 'sms' })} /> SMS</label></p>}
      <button className="primary" onClick={saveContact}>Save</button> <button onClick={() => setEd(null)}>Cancel</button>
      <p className="ok">{msg}</p></div>}
    <div className="card"><h2>Student records ({list.length})</h2>
      <table><thead><tr><th>Reg. no.</th><th>Name</th><th>Class</th><th>Stream</th><th>Guardian</th><th>Phone</th><th>Messages</th><th>Photo</th></tr></thead>
      <tbody>{list.map(s => <tr key={s.id}><td>{s.reg_no}</td><td>{s.full_name}</td><td>{s.class_name}</td>
        <td>{!isSSS(s.class_name) ? '' : canAdmit
          ? <select value={s.stream ?? ''} onChange={e => setStream(s, e.target.value)}><option value="">Choose stream</option>{STREAMS.map(x => <option key={x}>{x}</option>)}</select>
          : (s.stream ?? '')}</td>
        <td>{s.guardian_name}</td><td>{s.guardian_phone}</td>
        <td>{alertText(s)}{canAdmit && <> <button onClick={() => setEd({ id: s.id, phone: s.guardian_phone ?? '', channel: s.alert_channel === 'sms' ? 'sms' : 'whatsapp', agreed: alertText(s) !== 'Off', had: s.alert_consent_at ?? null })}>Edit</button></>}</td>
        <td>{canAdmit ? <label style={{ cursor: 'pointer', textDecoration: 'underline' }}>{s.photo_path ? 'Replace' : 'Add'}<input type="file" accept="image/*" hidden onChange={e => upload(s, e.target.files?.[0])} /></label> : (s.photo_path ? 'Yes' : 'No')}</td></tr>)}</tbody></table></div></>)
}