import { useEffect, useState } from 'react'
import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import { schoolFor } from '../lib/schoolFor'
import { supabase } from '../supabase'

// Sticker labels for exam papers. Each label carries the same QR code as the ID card,
// so a teacher can scan the paper in Scan marks when the pupil is not there.
export default function ExamLabels() {
  const [classes, setClasses] = useState<string[]>([])
  const [cls, setCls] = useState(''); const [copies, setCopies] = useState(4)
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.from('students').select('class_name').then(({ data }) =>
      setClasses(Array.from(new Set((data ?? []).map((r: any) => r.class_name).filter(Boolean))).sort() as string[]))
  }, [])

  async function make() {
    if (!cls) { setMsg('Choose a class.'); return }
    setBusy(true); setMsg('')
    try {
      const { data, error } = await supabase.from('students').select('full_name, reg_no, class_name').eq('class_name', cls).order('full_name')
      if (error) throw error
      const list = (data ?? []).filter((s: any) => s.reg_no)
      if (!list.length) { setMsg('No pupils found in this class.'); setBusy(false); return }
      const doc = new jsPDF({ unit: 'mm', format: 'a4' })
      const W = 70, H = 37.125, COLS = 3, ROWS = 8   // a standard 24-per-page sticker sheet
      let n = 0
      for (const s of list) {
        const qr = await QRCode.toDataURL(s.reg_no, { margin: 0, width: 240 })
        for (let c = 0; c < copies; c++) {
          if (n > 0 && n % (COLS * ROWS) === 0) doc.addPage()
          const k = n % (COLS * ROWS), x = (k % COLS) * W, y = Math.floor(k / COLS) * H
          doc.setDrawColor(200); doc.rect(x + 1, y + 1, W - 2, H - 2)
          doc.addImage(qr, 'PNG', x + 4, y + 5, 26, 26)
          doc.setTextColor(0); doc.setFont('helvetica', 'bold'); doc.setFontSize(9)
          doc.text(doc.splitTextToSize(s.full_name.toUpperCase(), 36), x + 33, y + 10)
          doc.setFont('helvetica', 'normal'); doc.setFontSize(9)
          doc.text(s.reg_no, x + 33, y + 24); doc.text(s.class_name, x + 33, y + 29)
          doc.setFontSize(6); doc.setTextColor(110); doc.text(String(schoolFor(s.class_name).name).slice(0, 44), x + 33, y + 34)
          n++
        }
      }
      doc.save(`Exam labels ${cls}.pdf`)
      setMsg(`Done: ${list.length} pupils, ${copies} labels each.`)
    } catch (e: any) { setMsg(e.message ?? 'Could not make the labels.') }
    setBusy(false)
  }

  return (<div className="card">
    <h2>Exam paper labels</h2>
    <p className="muted">Print these on a sticker sheet (24 labels per A4 page, 70 x 37 mm) and stick one on each pupil's paper or answer booklet. The code is the same as on the ID card, so a teacher can scan the paper in Scan marks even when the pupil is not there.</p>
    <select value={cls} onChange={e => setCls(e.target.value)}><option value="">Class</option>{classes.map(c => <option key={c}>{c}</option>)}</select>{' '}
    <label>Labels per pupil <input type="number" min={1} max={20} style={{ width: 70 }} value={copies} onChange={e => setCopies(Math.max(1, Math.min(20, +e.target.value || 1)))} /></label>
    <div style={{ marginTop: 10 }}><button className="primary" disabled={busy} onClick={make}>{busy ? 'Making...' : 'Make labels (PDF)'}</button></div>
    {msg && <p className="muted">{msg}</p>}
  </div>)
}