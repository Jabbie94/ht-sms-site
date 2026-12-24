import { useState } from 'react'
import { supabase } from '../supabase'
import { compressPhoto } from '../lib/photos'

const STREAMS = ['Science', 'Commercial', 'Arts']
const MAX_BYTES = 5 * 1024 * 1024

type DocKey = 'passport' | 'entrance_result' | 'school_result' | 'birth_certificate'
type Doc = { key: DocKey; label: string; hint: string; imageOnly?: boolean }

// The four required documents, in the order the school lists them for each level
function requiredDocs(isSSS: boolean): Doc[] {
  const passport: Doc = { key: 'passport', label: 'Passport photograph', hint: 'Recent, clear, plain background (JPG or PNG)', imageOnly: true }
  const school: Doc = { key: 'school_result', label: 'School result', hint: 'Latest school report (PDF, JPG or PNG)' }
  const birth: Doc = { key: 'birth_certificate', label: 'Birth certificate', hint: 'Scan or clear photo (PDF, JPG or PNG)' }
  return isSSS
    ? [passport, { key: 'entrance_result', label: 'BECE result', hint: 'Result slip or certificate (PDF, JPG or PNG)' }, birth, school]
    : [{ key: 'entrance_result', label: 'NPSE result', hint: 'Result slip or certificate (PDF, JPG or PNG)' }, passport, school, birth]
}
const extOf = (f: File) => (f.name.split('.').pop() ?? '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf'
const sizeOf = (f: File) => (f.size > 1048576 ? `${(f.size / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(f.size / 1024))} KB`)

export default function Admission() {
  const empty = { applicant_name: '', dob: '', gender: '', class_applied: 'JSS 1', stream: '', guardian_name: '', guardian_phone: '', previous_school: '', alert_channel: 'whatsapp', alert_consent: false }
  const [a, setA] = useState(empty); const [msg, setMsg] = useState(''); const [done, setDone] = useState(false)
  const [files, setFiles] = useState<Partial<Record<DocKey, File>>>({}); const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false); const [fileKey, setFileKey] = useState(0)
  const isSSS = a.class_applied.startsWith('SSS')
  const docs = requiredDocs(isSSS)

  function pick(d: Doc, f?: File) {
    if (!f) { const n = { ...files }; delete n[d.key]; return setFiles(n) }
    const ok = d.imageOnly ? /^image\/(jpeg|png)$/.test(f.type) : /^(application\/pdf|image\/(jpeg|png))$/.test(f.type)
    if (!ok) { setMsg(`${d.label}: ${d.imageOnly ? 'use a JPG or PNG image' : 'use a PDF, JPG or PNG file'}.`); return }
    if (f.size > MAX_BYTES) { setMsg(`${d.label}: the file is larger than 5 MB. Reduce its size and try again.`); return }
    setMsg(''); setFiles({ ...files, [d.key]: f })
  }
  async function send() {
    setDone(false)
    if (!a.applicant_name || !a.guardian_phone) return setMsg('Enter the applicant name and a guardian phone number.')
    if (isSSS && !a.stream) return setMsg('Choose a stream: Science, Commercial or Arts.')
    const missing = docs.filter(d => !files[d.key]).map(d => d.label)
    if (missing.length) return setMsg(`Please upload: ${missing.join(', ')}.`)
    if (!consent) return setMsg('Please tick the declaration before submitting.')
    const digitsOnly = a.guardian_phone.replace(/[^0-9]/g, '')
    if (a.alert_consent && !/^(232)?0?[0-9]{8}$/.test(digitsOnly)) return setMsg('Enter a valid guardian phone number, for example 076 123456, or untick the message permission.')
    setBusy(true); setMsg('')
    const folder = crypto.randomUUID(); const paths: Record<string, string> = {}
    try {
      let i = 0
      for (const d of docs) {
        i++; setMsg(`Uploading ${d.label} (${i} of ${docs.length})...`)
        const f = files[d.key]!
        let body: Blob = f; let ext = extOf(f); let type = f.type
        if (d.key === 'passport') { body = await compressPhoto(f); ext = 'jpg'; type = 'image/jpeg' }
        const path = `${folder}/${d.key}.${ext}`
        const up = await supabase.storage.from('application-docs').upload(path, body, { contentType: type })
        if (up.error) throw new Error(`${d.label}: ${up.error.message}`)
        paths[d.key] = path
      }
      const { error } = await supabase.from('applications').insert({ ...a, dob: a.dob || null, stream: isSSS ? a.stream : null, upload_folder: folder, documents: paths })
      if (error) throw new Error(error.message)
      setA(empty); setFiles({}); setConsent(false); setFileKey(k => k + 1); setDone(true)
      setMsg('Application received. Your documents were uploaded. If your application is accepted, you will be invited for an interview. Bring all the documents you uploaded to the interview.')
    } catch (e: any) { setMsg(e.message ?? 'The application could not be submitted. Please try again.') }
    finally { setBusy(false) }
  }
  const set = (k: keyof typeof a) => (e: any) => setA({ ...a, [k]: e.target.value })
  const setClass = (e: any) => setA({ ...a, class_applied: e.target.value, stream: e.target.value.startsWith('SSS') ? a.stream : '' })
  return (<div className="card"><h2>Apply for admission</h2>
    <input placeholder="Applicant full name" value={a.applicant_name} onChange={set('applicant_name')} />
    <input type="date" value={a.dob} onChange={set('dob')} />
    <select value={a.gender} onChange={set('gender')}><option value="">Gender</option><option>Male</option><option>Female</option></select>
    <select value={a.class_applied} onChange={setClass}>{['JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'].map(c => <option key={c}>{c}</option>)}</select>
    {isSSS && <select value={a.stream} onChange={set('stream')}><option value="">Stream (required for SSS)</option>{STREAMS.map(s => <option key={s}>{s}</option>)}</select>}
    <input placeholder="Guardian name" value={a.guardian_name} onChange={set('guardian_name')} />
    <input placeholder="Guardian phone" value={a.guardian_phone} onChange={set('guardian_phone')} />
    <div style={{ margin: '6px 0' }}>
      <label><input type="checkbox" checked={a.alert_consent} onChange={e => setA({ ...a, alert_consent: e.target.checked })} />{' '}
        Send me messages about my child (absence, lateness, missed lessons and results) on this number.</label>
      {a.alert_consent && <div><small>Prefer:{' '}
        <label><input type="radio" checked={a.alert_channel === 'whatsapp'} onChange={() => setA({ ...a, alert_channel: 'whatsapp' })} /> WhatsApp (recommended)</label>{' '}
        <label><input type="radio" checked={a.alert_channel === 'sms'} onChange={() => setA({ ...a, alert_channel: 'sms' })} /> SMS</label></small></div>}
    </div>
    <input placeholder="Previous school" value={a.previous_school} onChange={set('previous_school')} />

    <div style={{ marginTop: 14, padding: 12, border: '1px solid #c9a227', borderRadius: 8, background: '#fffbea' }}>
      <b>Documents to upload for {a.class_applied}</b>
      <p style={{ margin: '4px 0 10px' }}><small>All four documents are required. Each file must be a PDF, JPG or PNG of not more than 5 MB.</small></p>
      {docs.map((d, i) => <div key={`${a.class_applied.slice(0, 3)}-${d.key}-${fileKey}`} style={{ marginBottom: 10 }}>
        <label><b>{i + 1}. {d.label}</b> <small>{d.hint}</small><br />
          <input type="file" accept={d.imageOnly ? '.jpg,.jpeg,.png' : '.pdf,.jpg,.jpeg,.png'} onChange={e => pick(d, e.target.files?.[0])} /></label>
        {files[d.key] && <div><small>Selected: {files[d.key]!.name} ({sizeOf(files[d.key]!)})</small></div>}
      </div>)}
      <p style={{ margin: '8px 0 0' }}><b>Interview:</b> if your application is accepted, you will be invited for an interview.
        You must bring all the documents you uploaded to the interview.</p>
    </div>
    <label style={{ display: 'block', marginTop: 10 }}><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />{' '}
      I am the parent or guardian of the applicant. The information and documents are correct, and I agree that the school may keep them for admission purposes.</label>
    <div><button className="primary" disabled={busy} onClick={send}>{busy ? 'Please wait...' : 'Submit application'}</button></div>
    <p className={done ? 'ok' : 'err'}>{msg}</p></div>)
}