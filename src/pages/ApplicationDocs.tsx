import { useState } from 'react'
import { supabase } from '../supabase'

const LABEL: Record<string, string> = { passport: 'Passport photo', school_result: 'School result', birth_certificate: 'Birth certificate' }

// Lets the office open the documents an applicant uploaded (private files, short-lived links)
export default function ApplicationDocs({ app }: { app: any }) {
  const [msg, setMsg] = useState('')
  const docs = (app.documents ?? {}) as Record<string, string>
  const keys = Object.keys(docs)
  const sss = String(app.class_applied ?? '').toUpperCase().startsWith('SSS')
  if (!keys.length) return <small>No documents uploaded</small>
  async function open(path: string) {
    const { data, error } = await supabase.storage.from('application-docs').createSignedUrl(path, 300)
    if (error || !data) return setMsg(error?.message ?? 'Could not open the file.')
    window.open(data.signedUrl, '_blank', 'noopener')
  }
  return (<div>{keys.map(k => <div key={k}>
    <a href="#" onClick={e => { e.preventDefault(); open(docs[k]) }}>{k === 'entrance_result' ? (sss ? 'BECE result' : 'NPSE result') : (LABEL[k] ?? k)}</a></div>)}
    <small>{msg}</small></div>)
}
