import { SCHOOL } from '../school'
import { useEffect, useState } from 'react'
import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import { supabase } from '../supabase'
import { photoDataUrl } from '../lib/photos'
import { schoolFor } from '../lib/schoolFor'

const W = 85.6, H = 54, X = [15, 15 + W + 5], Y0 = 6, G = 4

async function loadBadge(): Promise<string | null> {
  try {
    const r = await fetch(SCHOOL.badge); const b = await r.blob()
    return await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result as string); f.readAsDataURL(b) })
  } catch { return null }
}
function front(pdf: jsPDF, x: number, y: number, s: any, photo: string | null, qr: string, yr: number, badge: string | null) {
  pdf.setDrawColor(150); pdf.setLineWidth(0.2); pdf.roundedRect(x, y, W, H, 2, 2)
  pdf.setFillColor(20, 33, 61); pdf.roundedRect(x, y, W, 12, 2, 2, 'F'); pdf.rect(x, y + 6, W, 6, 'F')
  pdf.setFillColor(201, 162, 39); pdf.rect(x, y + 12, W, 1, 'F')
  pdf.setTextColor(255); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(8.5)
    if (badge) pdf.addImage(badge, 'PNG', x + 3, y + 1.5, 9, 9)
  // Shrink the school name until it fits between the badge and the card edge
  const sch = schoolFor(s.class_name)
  const title = sch.name.toUpperCase(); const room = W - 18
  let fs = 8.5; pdf.setFontSize(fs)
  while (fs > 4.5 && pdf.getTextWidth(title) > room) { fs -= 0.25; pdf.setFontSize(fs) }
  pdf.text(title, x + 14 + room / 2, y + 6, { align: 'center' })
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(6); pdf.text('STUDENT IDENTITY CARD', x + 14 + room / 2, y + 10, { align: 'center' })
  if (photo) { pdf.addImage(photo, 'JPEG', x + 4, y + 16, 22, 28); pdf.setDrawColor(20, 33, 61); pdf.setLineWidth(0.3); pdf.rect(x + 4, y + 16, 22, 28) }
  else { pdf.setDrawColor(150); pdf.rect(x + 4, y + 16, 22, 28); pdf.setTextColor(120); pdf.text('NO PHOTO', x + 15, y + 30, { align: 'center' }) }
  pdf.setTextColor(20, 33, 61); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9)
  pdf.text(pdf.splitTextToSize(String(s.full_name).toUpperCase(), W - 34).slice(0, 2), x + 30, y + 19)
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(7)
  pdf.text('Reg. No: ' + s.reg_no, x + 30, y + 31); pdf.text('Class: ' + (s.class_name ?? ''), x + 30, y + 36); pdf.text('Issued: ' + yr, x + 30, y + 41)
  pdf.addImage(qr, 'PNG', x + W - 21, y + H - 21, 17, 17)
  pdf.setFont('helvetica', 'italic'); pdf.setFontSize(6); pdf.setTextColor(120, 90, 10); pdf.text('Education is Light', x + 30, y + 49)
}
function back(pdf: jsPDF, x: number, y: number, badge: string | null, sch: ReturnType<typeof schoolFor>) {
  pdf.setDrawColor(150); pdf.setLineWidth(0.2); pdf.roundedRect(x, y, W, H, 2, 2)
  pdf.setFillColor(20, 33, 61); pdf.rect(x + 1, y + 1, W - 2, 4, 'F')
  pdf.setTextColor(20, 33, 61); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9); pdf.text('EDUCATION IS LIGHT', x + W / 2, y + 13, { align: 'center' })
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(6.5)
    pdf.text(pdf.splitTextToSize(`This card is the property of ${sch.name}, ${sch.address}. If found, please return it to the school office.`, W - 14), x + W / 2, y + 20, { align: 'center' })
  if (badge) pdf.addImage(badge, 'PNG', x + W / 2 - 5, y + 25, 10, 10)
  pdf.setDrawColor(80); pdf.line(x + 12, y + 44, x + W - 12, y + 44); pdf.setFontSize(6); pdf.text("Principal's signature", x + W / 2, y + 47, { align: 'center' })
}

export default function IdCards() {
  const [list, setList] = useState<any[]>([]); const [cls, setCls] = useState('All')
  const [pick, setPick] = useState<Record<string, boolean>>({}); const [msg, setMsg] = useState('')
  useEffect(() => { supabase.from('students').select('id, full_name, reg_no, class_name, photo_path').order('class_name').order('full_name').then(({ data }) => setList(data ?? [])) }, [])
  const classes = ['All', ...Array.from(new Set(list.map(s => s.class_name).filter(Boolean)))]
  const shown = list.filter(s => cls === 'All' || s.class_name === cls)
  const chosen = shown.filter(s => pick[s.id])
  async function make() {
    if (!chosen.length) return setMsg('Tick at least one pupil.')
    const pdf = new jsPDF({ unit: 'mm', format: 'a4' }); const yr = new Date().getFullYear(); const problems: string[] = []
  const badge = await loadBadge()
    for (let p = 0; p < chosen.length; p += 10) {
      const page = chosen.slice(p, p + 10); const cards: any[] = []
      for (const s of page) {
        setMsg(`Preparing ${s.full_name}...`)
        let photo: string | null = null
        if (!s.photo_path) problems.push(`${s.full_name}: no photo saved on the pupil record`)
        else {
          try { photo = await photoDataUrl(s.photo_path) }
          catch (e: any) { console.error('ID photo failed', s.photo_path, e); problems.push(`${s.full_name}: photo could not be loaded (${e?.message ?? e?.error ?? 'unknown reason'})`) }
          if (!photo && !problems.some(x => x.startsWith(s.full_name))) problems.push(`${s.full_name}: the photo file came back empty (${s.photo_path})`)
        }
        cards.push({ s, photo, qr: await QRCode.toDataURL(s.reg_no, { margin: 0, width: 240 }) })
      }
      if (p > 0) pdf.addPage()
      cards.forEach((c, i) => front(pdf, X[i % 2], Y0 + Math.floor(i / 2) * (H + G), c.s, c.photo, c.qr, yr, badge))
      pdf.addPage()
      cards.forEach((c, i) => back(pdf, X[1 - (i % 2)], Y0 + Math.floor(i / 2) * (H + G), badge, schoolFor(c.s.class_name)))
    }
    pdf.save('HT-SMS-ID-cards.pdf')
    setMsg(`${chosen.length} cards generated. Print double-sided, flip on the long edge.` + (problems.length ? ` Photo problems: ${problems.join(' | ')}` : ''))
  }
  return (<div className="card"><h2>ID cards</h2>
    <select value={cls} onChange={e => setCls(e.target.value)}>{classes.map(c => <option key={c}>{c}</option>)}</select>{' '}
    <button onClick={() => { const n: Record<string, boolean> = { ...pick }; shown.forEach(s => (n[s.id] = true)); setPick(n) }}>Tick all shown</button>{' '}
    <button className="primary" onClick={make}>Generate PDF ({chosen.length})</button><p style={{ whiteSpace: 'pre-wrap' }}>{msg}</p>
    <table><thead><tr><th></th><th>Reg. no.</th><th>Name</th><th>Class</th><th>Photo</th></tr></thead><tbody>
      {shown.map(s => <tr key={s.id}><td><input type="checkbox" checked={!!pick[s.id]} onChange={e => setPick({ ...pick, [s.id]: e.target.checked })} /></td>
        <td>{s.reg_no}</td><td>{s.full_name}</td><td>{s.class_name}</td><td>{s.photo_path ? 'Yes' : 'Missing'}</td></tr>)}</tbody></table></div>)
}