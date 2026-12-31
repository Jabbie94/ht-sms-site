import { jsPDF } from 'jspdf'

// Drawing code for the leaving documents. It holds no database code: the page loads the data and passes it in.
// Layouts follow the school's own testimonial, statement of result and transcript forms.
type RGB = [number, number, number]
const NAVY: RGB = [20, 33, 61], GOLD: RGB = [176, 138, 28], INK: RGB = [28, 28, 28], GREY: RGB = [105, 105, 105]
const LIGHT: RGB = [238, 241, 247], ROW: RGB = [247, 248, 251], WHITE: RGB = [255, 255, 255]

export type Section = 'JSS' | 'SSS'
export const LETTERHEAD: Record<Section, { name: string; motto: string; address: string; email: string; tel: string }> = {
  SSS: { name: 'HILLTOP COMMUNITY SENIOR SECONDARY SCHOOL', motto: 'Education is Light', address: 'South Ridge, Off Hill Station, Freetown, Sierra Leone', email: 'hilltopsecondaryschool09@gmail.com', tel: '+232 88 419 215 / +232 78 759 682' },
  JSS: { name: 'HILL TOP COMMUNITY JUNIOR SECONDARY SCHOOL', motto: 'Education is Light', address: 'Hill-Top South, Ridge off Hill Station, Freetown, Sierra Leone', email: 'hilltopjuniorsecondaryschool@gmail.com', tel: '+232 88 757 052 / +232 74 577 606' },
}

export interface Person { name: string; regNo: string; admitted: number | null; className: string; stream: string | null; dob: string | null }
export interface Common { section: Section; badge: string | null; person: Person; serial: string; issued: Date; principal: string }

function txt(pdf: jsPDF, size: number, style: 'normal' | 'bold' | 'italic' | 'bolditalic' = 'normal', color: RGB = INK, font: 'helvetica' | 'times' = 'helvetica') {
  pdf.setFont(font, style); pdf.setFontSize(size); pdf.setTextColor(...color)
}
const longDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()
const dobText = (s: string | null) => s ? new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : ''
const size = (pdf: jsPDF) => ({ W: pdf.internal.pageSize.getWidth(), H: pdf.internal.pageSize.getHeight() })

// Page border, faint crest in the middle, and the letterhead. Returns the y position where the content may start.
function frame(pdf: jsPDF, c: Common, title: string, subtitle?: string): number {
  const { W, H } = size(pdf); const lh = LETTERHEAD[c.section]
  pdf.setDrawColor(...NAVY); pdf.setLineWidth(1.1); pdf.rect(7, 7, W - 14, H - 14)
  pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.35); pdf.rect(9.2, 9.2, W - 18.4, H - 18.4)
  if (c.badge) {
    try {
      const g = new (pdf as any).GState({ opacity: 0.045 }); pdf.saveGraphicsState(); pdf.setGState(g)
      const s = Math.min(W, H) * 0.42; pdf.addImage(c.badge, 'PNG', (W - s) / 2, (H - s) / 2, s, s); pdf.restoreGraphicsState()
    } catch { /* the watermark is optional */ }
    try { pdf.addImage(c.badge, 'PNG', 16, 14, 24, 24); pdf.addImage(c.badge, 'PNG', W - 40, 14, 24, 24) } catch { /* the crest is optional */ }
  }
  let fs = 17; txt(pdf, fs, 'bold', NAVY, 'times'); while (pdf.getTextWidth(lh.name) > W - 92 && fs > 9) { fs -= 0.5; pdf.setFontSize(fs) }
  pdf.text(lh.name, W / 2, 21, { align: 'center' })
  txt(pdf, 9.5, 'bolditalic', GOLD, 'times'); pdf.text(`Motto: “${lh.motto}”`, W / 2, 27.5, { align: 'center' })
  txt(pdf, 8.5, 'normal', INK, 'times'); pdf.text(lh.address, W / 2, 32.5, { align: 'center' })
  txt(pdf, 8, 'normal', GREY, 'times'); pdf.text(`Email: ${lh.email}     Tel: ${lh.tel}`, W / 2, 37, { align: 'center' })
  pdf.setFillColor(...NAVY); pdf.rect(14, 42, W - 28, 1.1, 'F'); pdf.setFillColor(...GOLD); pdf.rect(14, 43.4, W - 28, 0.5, 'F')
  txt(pdf, 20, 'bold', NAVY, 'times'); pdf.text(title, W / 2, 55, { align: 'center' })
  let y = 59
  if (subtitle) { txt(pdf, 9, 'bold', GOLD, 'times'); pdf.text(subtitle, W / 2, y + 1, { align: 'center', maxWidth: W - 40 }); y += 6 }
  pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.6); pdf.line(W / 2 - 22, y, W / 2 + 22, y)
  return y + 7
}

// Signature, stamp, date, serial number and a closing note
function signOff(pdf: jsPDF, c: Common, o: { approve?: boolean; note?: string; leftSign?: string; dateLabel?: string }) {
  const { W, H } = size(pdf); const y = H - 50
  pdf.setDrawColor(...INK); pdf.setLineWidth(0.3)
  const rx = W - 14 - 68
  pdf.line(rx, y, rx + 62, y)
  txt(pdf, 9, 'bolditalic', NAVY, 'times'); pdf.text('Principal', rx + 31, y + 4.8, { align: 'center' })
  txt(pdf, 8.5, 'normal', INK, 'times'); pdf.text(`(${c.principal})`, rx + 31, y + 9.4, { align: 'center' })
  if (o.leftSign) { pdf.line(18, y, 80, y); txt(pdf, 9, 'bolditalic', NAVY, 'times'); pdf.text(o.leftSign, 49, y + 4.8, { align: 'center' }) }
  else {
    pdf.setDrawColor(...GREY); pdf.setLineDashPattern([1.2, 1.2], 0); pdf.circle(W / 2, y - 3, 12); pdf.setLineDashPattern([], 0)
    txt(pdf, 6.5, 'normal', GREY); pdf.text('SCHOOL STAMP', W / 2, y - 2.5, { align: 'center' })
    txt(pdf, 8.5, 'bold', INK, 'times'); pdf.text(`${o.dateLabel ?? 'DATE OF ISSUE'}: ${longDate(c.issued)}`, 18, y + 1)
  }
  if (o.note) { txt(pdf, 7.8, 'bolditalic', NAVY, 'times'); pdf.text(o.note, W / 2, y + 17, { align: 'center', maxWidth: W - 40 }) }
  pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.4); pdf.line(14, H - 20, W - 14, H - 20)
  txt(pdf, 7, 'normal', GREY); pdf.text(`Serial No: ${c.serial}`, 14, H - 15.5)
  pdf.text('To confirm this document, quote the serial number to the school office.', W - 14, H - 15.5, { align: 'right' })
}

// A label and a value inside a light box
function field(pdf: jsPDF, label: string, value: string, x: number, y: number, w: number, h = 11) {
  pdf.setFillColor(...LIGHT); pdf.rect(x, y, w, h, 'F')
  txt(pdf, 6.5, 'bold', NAVY); pdf.text(label, x + 2.5, y + 4)
  txt(pdf, 10, 'bold', INK, 'times'); pdf.text(value || '-', x + 2.5, y + 9, { maxWidth: w - 5 })
}

// ======================= Statement of Result (WASSCE and BECE) =======================
export interface ExternalData extends Common {
  exam: 'WASSCE' | 'BECE'; examYear: number; indexNo: string | null
  rows: { subject: string; grade: string; remark?: string | null }[]
  passed?: number | null; aggregate?: string | null
}
const WORD = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE']
const MEANING: Record<string, string> = { A1: 'EXCELLENT', B2: 'VERY GOOD', B3: 'GOOD', C4: 'CREDIT', C5: 'CREDIT', C6: 'CREDIT', D7: 'PASS', E8: 'PASS', F9: 'FAIL' }
// The grade prints as the plain WAEC code (A1, B2, B3 ...). To print the number in words again, change this to: `${g.toUpperCase()} (${WORD[Number(g[1])]})`
export const gradeText = (g: string) => g.toUpperCase().replace(/\s+/g, '')
export const gradeInWords = (g: string) => /^[A-F][1-9]$/i.test(g) ? `${g.toUpperCase()} (${WORD[Number(g[1])]})` : g.toUpperCase()
export const WASSCE_GRADES = ['A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9']
export const gradeMeaning = (g: string) => MEANING[g.toUpperCase()] ?? ''
const isLetterGrade = (g: string) => /^[A-F][1-9]$/i.test(g)

export function drawStatement(pdf: jsPDF, d: ExternalData) {
  const { W, H } = size(pdf)
  const sub = d.exam === 'WASSCE' ? `WEST AFRICAN SENIOR SCHOOL CERTIFICATE EXAMINATION (WASSCE) – MAY/JUNE ${d.examYear}` : `BASIC EDUCATION CERTIFICATE EXAMINATION (BECE) – ${d.examYear}`
  let y = frame(pdf, d, 'STATEMENT OF RESULT', sub)
  field(pdf, 'NAME', d.person.name.toUpperCase(), 18, y, W - 36 - 62, 12); field(pdf, 'INDEX NO', d.indexNo ?? '', W - 18 - 60, y, 60, 12); y += 17
  const rowsTop = y, foot = H - 50 - 4
  const keyH = d.exam === 'WASSCE' || d.rows.some(r => isLetterGrade(r.grade)) ? 17 : 0
  const sumH = 9
  const n = Math.max(d.rows.length, 1), avail = foot - rowsTop - 8 - keyH - sumH - 4
  const rh = Math.max(5, Math.min(7.4, avail / n)), x0 = 18, tw = W - 36, c1 = tw * 0.5, c2 = tw * 0.2
  pdf.setFillColor(...NAVY); pdf.rect(x0, y, tw, 8, 'F'); txt(pdf, 8.5, 'bold', WHITE)
  pdf.text('SUBJECTS', x0 + 3, y + 5.4); pdf.text('GRADE', x0 + c1 + c2 / 2, y + 5.4, { align: 'center' })
  pdf.text(d.exam === 'WASSCE' ? 'INTERPRETATION' : 'REMARKS', x0 + c1 + c2 + (tw - c1 - c2) / 2, y + 5.4, { align: 'center' }); y += 8
  d.rows.forEach((r, i) => {
    if (i % 2 === 0) { pdf.setFillColor(...ROW); pdf.rect(x0, y, tw, rh, 'F') }
    // WASSCE: the interpretation always follows the grade. BECE keeps the remark typed by the office.
    const meaning = d.exam === 'WASSCE' ? gradeMeaning(r.grade.replace(/\s+/g, '')) : ((r.remark && r.remark.trim()) || (isLetterGrade(r.grade) ? gradeMeaning(r.grade) : ''))
    txt(pdf, 8.8, 'normal', INK); pdf.text(r.subject.toUpperCase(), x0 + 3, y + rh * 0.68, { maxWidth: c1 - 6 })
    txt(pdf, 8.8, 'bold', NAVY); pdf.text(gradeText(r.grade), x0 + c1 + c2 / 2, y + rh * 0.68, { align: 'center' })
    txt(pdf, 8.3, 'normal', INK); pdf.text(meaning, x0 + c1 + c2 + (tw - c1 - c2) / 2, y + rh * 0.68, { align: 'center' }); y += rh
  })
  if (!d.rows.length) { txt(pdf, 9, 'italic', GREY); pdf.text('No results have been entered.', x0 + 3, y + 5); y += 7 }
  pdf.setDrawColor(...NAVY); pdf.setLineWidth(0.5); pdf.line(x0, y, x0 + tw, y); y += 6
  const letters = d.rows.filter(r => isLetterGrade(r.grade))
  const passes = d.passed ?? (letters.length ? letters.filter(r => Number(r.grade[1]) <= 8).length : null)
  const credits = letters.length ? letters.filter(r => Number(r.grade[1]) <= 6).length : null
  txt(pdf, 9, 'bold', NAVY, 'times')
  const parts = [`SUBJECTS ATTEMPTED: ${d.rows.length}`]
  if (passes != null) parts.push(`SUBJECTS PASSED: ${passes}`)
  if (d.exam === 'WASSCE' && credits != null) parts.push(`CREDITS (A1 – C6): ${credits}`)
  if (d.aggregate) parts.push(`AGGREGATE: ${d.aggregate}`)
  pdf.text(parts.join('      '), x0, y); y += 5
  if (keyH) {
    txt(pdf, 7.2, 'italic', GREY); pdf.text('GRADE KEY:  A1 Excellent   B2 Very Good   B3 Good   C4 – C6 Credit   D7 – E8 Pass   F9 Fail', x0, y + 2)
  }
  signOff(pdf, d, { note: 'NOTE: ANY ALTERATION WITHOUT A STAMP WILL RENDER THIS STATEMENT OF RESULT INVALID. This is the school\'s copy of the result issued by WAEC. The official record is held by WAEC.', leftSign: undefined })
  txt(pdf, 8.5, 'bold', INK, 'times'); pdf.text('APPROVED BY:', 18, H - 50 - 8)
}

// ======================= Testimonials =======================
export interface TestimonialSSS extends Common {
  examSitting: string; conduct: string; dateAdmitted: string; formAdmitted: string
  application: string; ability: string; average: number | null; position: string; result: string; activities: string
}
function centred(pdf: jsPDF, t: string, y: number, o: { size?: number; style?: 'normal' | 'bold' | 'italic' | 'bolditalic'; color?: RGB; gap?: number } = {}): number {
  const { W } = size(pdf); txt(pdf, o.size ?? 11, o.style ?? 'normal', o.color ?? INK, 'times')
  const lines = pdf.splitTextToSize(t, W - 50); pdf.text(lines, W / 2, y, { align: 'center' }); return y + lines.length * ((o.size ?? 11) * 0.48) + (o.gap ?? 4)
}
export function drawTestimonialSSS(pdf: jsPDF, d: TestimonialSSS) {
  const { W } = size(pdf)
  let y = frame(pdf, d, 'TESTIMONIAL') + 2
  y = centred(pdf, 'THIS IS TO CERTIFY THAT', y, { size: 10.5, style: 'bold', color: GOLD, gap: 7 })
  txt(pdf, 18, 'bold', INK, 'times'); pdf.text(d.person.name.toUpperCase(), W / 2, y, { align: 'center', maxWidth: W - 40 })
  pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.4); pdf.line(30, y + 2, W - 30, y + 2); y += 11
  y = centred(pdf, `was a student of this school, completed ${d.person.className || 'SSS 3'}${d.person.stream ? ` (${d.person.stream})` : ''} and sat the West African Senior School Certificate Examination (WASSCE) held in ${d.examSitting}.`, y, { size: 12, gap: 8 })
  txt(pdf, 10.5, 'bold', NAVY, 'times'); pdf.text('CONDUCT AND CHARACTER:', 22, y); txt(pdf, 12, 'bold', INK, 'times'); pdf.text(d.conduct.toUpperCase(), 80, y); y += 10
  y = centred(pdf, 'The following is the extract from the school records:', y, { size: 11, style: 'bolditalic', color: NAVY, gap: 4 })
  const half = (W - 36 - 4) / 2
  field(pdf, 'DATE OF BIRTH', dobText(d.person.dob), 18, y, half); field(pdf, 'ADMISSION NUMBER', d.person.regNo, 18 + half + 4, y, half); y += 13
  field(pdf, 'DATE OF ADMISSION', d.dateAdmitted, 18, y, half); field(pdf, 'FORM IN WHICH ADMITTED', d.formAdmitted, 18 + half + 4, y, half); y += 16
  const labels = ['APPLICATION', 'ABILITY', 'AVERAGE', 'POSITION', 'RESULT'], vals = [d.application, d.ability, d.average == null ? '-' : d.average.toFixed(1) + '%', d.position || '-', d.result]
  const bw = (W - 36) / 5
  labels.forEach((l, i) => {
    pdf.setFillColor(...NAVY); pdf.rect(18 + i * bw, y, bw - 1, 6.5, 'F'); txt(pdf, 7.5, 'bold', WHITE); pdf.text(l, 18 + i * bw + (bw - 1) / 2, y + 4.4, { align: 'center' })
    pdf.setFillColor(...LIGHT); pdf.rect(18 + i * bw, y + 6.5, bw - 1, 9, 'F'); txt(pdf, 10, 'bold', INK, 'times'); pdf.text(vals[i].toUpperCase(), 18 + i * bw + (bw - 1) / 2, y + 12.5, { align: 'center', maxWidth: bw - 3 })
  })
  y += 22
  if (d.activities.trim()) {
    txt(pdf, 10.5, 'bold', NAVY, 'times'); pdf.text('OTHER ACTIVITIES:', 18, y); txt(pdf, 11, 'normal', INK, 'times')
    const lines = pdf.splitTextToSize(d.activities, W - 36); pdf.text(lines, 18, y + 6); y += 6 + lines.length * 5.2
  }
  signOff(pdf, d, { note: 'This is a school testimonial. It is not a WAEC certificate.' })
}

export interface TestimonialJSS extends Common {
  admittedYear: string; formAdmitted: string; leftYear: string; leftForm: string
  subjects: string[]; examText: string; conduct: string; remarks: string
}
export function drawTestimonialJSS(pdf: jsPDF, d: TestimonialJSS) {
  const { W } = size(pdf)
  let y = frame(pdf, d, 'TESTIMONIAL') + 2
  y = centred(pdf, 'THIS IS TO CERTIFY THAT', y, { size: 10.5, style: 'bold', color: GOLD, gap: 7 })
  txt(pdf, 18, 'bold', INK, 'times'); pdf.text(d.person.name.toUpperCase(), W / 2, y, { align: 'center', maxWidth: W - 40 })
  pdf.setDrawColor(...GOLD); pdf.setLineWidth(0.4); pdf.line(30, y + 2, W - 30, y + 2); y += 11
  const q = (w: number) => (W - 36 - 4 * 3) / 4 * w
  const bw = (W - 36 - 12) / 4
  ;[['ADMITTED', d.admittedYear], ['FORM', d.formAdmitted], ['LEFT', d.leftYear], ['FORM', d.leftForm]].forEach(([l, v], i) => field(pdf, l, v, 18 + i * (bw + 4), y, bw))
  void q; y += 18
  txt(pdf, 10.5, 'bold', NAVY, 'times'); pdf.text('SUBJECTS TAKEN DURING THE THREE (3) YEARS COURSE', W / 2, y, { align: 'center' }); y += 6
  txt(pdf, 11, 'bold', INK, 'times')
  const subj = pdf.splitTextToSize(d.subjects.map(s => s.toUpperCase()).join(', ') + '.', W - 44); pdf.text(subj, W / 2, y, { align: 'center' }); y += subj.length * 5.6 + 6
  const row = (label: string, value: string) => {
    txt(pdf, 10.5, 'bold', NAVY, 'times'); pdf.text(label, 18, y); txt(pdf, 11, 'normal', INK, 'times')
    const lines = pdf.splitTextToSize(value, W - 36 - 64); pdf.text(lines, 82, y); y += Math.max(1, lines.length) * 5.4 + 5
  }
  row('EXAM RESULT:', d.examText); row('CHARACTER AND CONDUCT:', d.conduct.toUpperCase())
  if (d.remarks.trim()) row('PRINCIPAL\'S REMARKS:', d.remarks)
  signOff(pdf, d, { note: 'This is a school testimonial. It is not a certificate of the West African Examinations Council.' })
}

// ======================= School result for JSS (year-by-year record, portrait) =======================
export interface TranscriptRow { subject: string; t: (number | null)[]; avg: number | null; grade: string }
export interface TranscriptYear { year: number; className: string; rows: TranscriptRow[]; overall: number | null }
export interface SchoolResultData extends Common { years: TranscriptYear[] }
export function drawSchoolResult(pdf: jsPDF, d: SchoolResultData) {
  const { W, H } = size(pdf)
  let y = frame(pdf, d, 'JSS SCHOOL RESULT', 'Junior Secondary School record of published results')
  field(pdf, 'NAME', d.person.name.toUpperCase(), 18, y, W - 36 - 70, 12); field(pdf, 'REG. NO.', d.person.regNo, W - 18 - 68, y, 68, 12); y += 17
  const left = 18, width = W - 36, colX = [left, left + 72, left + 94, left + 116, left + 138, left + 158]
  const head = (yy: number) => {
    pdf.setFillColor(...NAVY); pdf.rect(left, yy, width, 6.5, 'F'); txt(pdf, 8, 'bold', WHITE)
    ;['SUBJECT', 'TERM 1', 'TERM 2', 'TERM 3', 'AVERAGE', 'GRADE'].forEach((h, i) => pdf.text(h, colX[i] + (i ? 10 : 2), yy + 4.5, { align: i ? 'center' : 'left' }))
    return yy + 6.5
  }
  const newPage = () => { pdf.addPage(); frame(pdf, d, 'JSS SCHOOL RESULT', 'Continued'); y = 66 }
  if (!d.years.length) { txt(pdf, 10, 'italic', GREY); pdf.text('No published results were found for this pupil.', left, y + 6) }
  for (const yr of d.years) {
    if (y > H - 110) newPage()
    txt(pdf, 10.5, 'bold', NAVY, 'times'); pdf.text(`${yr.year}   ${yr.className}`, left, y + 4); y += 7; y = head(y)
    yr.rows.forEach((r, i) => {
      if (y > H - 62) { newPage(); y = head(y) }
      if (i % 2 === 0) { pdf.setFillColor(...ROW); pdf.rect(left, y, width, 6, 'F') }
      txt(pdf, 8.5); pdf.text(r.subject.toUpperCase(), colX[0] + 2, y + 4.3, { maxWidth: 68 })
      r.t.forEach((v, k) => pdf.text(v == null ? '-' : String(Math.round(v)), colX[k + 1] + 10, y + 4.3, { align: 'center' }))
      pdf.text(r.avg == null ? '-' : r.avg.toFixed(1), colX[4] + 10, y + 4.3, { align: 'center' })
      txt(pdf, 8.5, 'bold', NAVY); pdf.text(r.grade, colX[5] + 10, y + 4.3, { align: 'center' }); y += 6
    })
    if (yr.overall != null) { txt(pdf, 8.5, 'bold', NAVY, 'times'); pdf.text(`YEAR AVERAGE: ${yr.overall.toFixed(1)}%`, W - 18, y + 5, { align: 'right' }); y += 8 }
    y += 5
  }
  if (y > H - 62) newPage()
  signOff(pdf, d, { note: 'Marks are out of 100 (continuous assessment plus examination). Only results published by the school are shown.' })
}

// ======================= Official transcript for SSS (landscape, one page) =======================
export interface TranscriptForm { form: string; yearLabel: string; scores: ((number | null)[])[] }   // scores[subject] = marks for terms 1 to 3
export interface TranscriptSSS extends Common { department: string; subjects: string[]; forms: TranscriptForm[] }
const mean = (v: (number | null)[]) => { const g = v.filter((x): x is number => x != null); return g.length ? g.reduce((a, b) => a + b, 0) / g.length : null }
const f1 = (n: number | null) => n == null ? '-' : (Math.round(n * 10) / 10).toString()

export function drawTranscriptSSS(pdf: jsPDF, d: TranscriptSSS) {
  const { W, H } = size(pdf)
  let y = frame(pdf, d, 'OFFICIAL TRANSCRIPT', `${d.department.toUpperCase()} – ACADEMIC TRANSCRIPT`)
  y -= 4
  const bx = (W - 36 - 8) / 3
  field(pdf, 'NAME', d.person.name.toUpperCase(), 18, y, bx * 1.4, 10.5); field(pdf, 'ID NO', d.person.regNo, 18 + bx * 1.4 + 4, y, bx * 0.8, 10.5)
  field(pdf, 'DATE OF BIRTH', dobText(d.person.dob), 18 + bx * 2.2 + 8, y, bx * 0.8 + 0, 10.5); y += 13.5
  const forms = d.forms.slice(0, 3), nF = 3
  const left = 14, tw = W - 28, wNo = 8, wSub = 60, wAgp = 20, blk = (tw - wNo - wSub - wAgp) / nF, wT = (blk - 15) / 3, wM = 15
  const nS = Math.max(d.subjects.length, 1)
  const hdr = 6, foot = H - 58, avail = foot - y - hdr * 3 - 2 * 6.5 - 8
  const rh = Math.max(5, Math.min(9.5, avail / nS))
  const xs = (k: number) => left + wNo + wSub + k * blk
  const cell = (x: number, yy: number, w: number, h: number, fill?: RGB) => { if (fill) { pdf.setFillColor(...fill); pdf.rect(x, yy, w, h, 'FD') } else pdf.rect(x, yy, w, h) }
  pdf.setDrawColor(...NAVY); pdf.setLineWidth(0.25)
  // header rows
  cell(left, y, wNo + wSub, hdr, NAVY); cell(left, y + hdr, wNo + wSub, hdr, NAVY); cell(left, y + 2 * hdr, wNo + wSub, hdr, NAVY)
  txt(pdf, 7.5, 'bold', WHITE); pdf.text('FORM', left + (wNo + wSub) / 2, y + 4.1, { align: 'center' }); pdf.text('YEAR', left + (wNo + wSub) / 2, y + hdr + 4.1, { align: 'center' }); pdf.text('SUBJECTS', left + (wNo + wSub) / 2, y + 2 * hdr + 4.1, { align: 'center' })
  for (let k = 0; k < nF; k++) {
    const f = forms[k]
    cell(xs(k), y, blk, hdr, NAVY); cell(xs(k), y + hdr, blk, hdr, NAVY)
    txt(pdf, 8, 'bold', WHITE); pdf.text(f ? f.form : ['SSS I', 'SSS II', 'SSS III'][k], xs(k) + blk / 2, y + 4.2, { align: 'center' }); pdf.text(f ? f.yearLabel : '', xs(k) + blk / 2, y + hdr + 4.2, { align: 'center' })
    ;['1ST', '2ND', '3RD', 'M'].forEach((h, i) => { const w = i < 3 ? wT : wM, x = xs(k) + i * wT; cell(x, y + 2 * hdr, w, hdr, NAVY); txt(pdf, 7, 'bold', WHITE); pdf.text(h, x + w / 2, y + 2 * hdr + 4.1, { align: 'center' }) })
  }
  cell(xs(nF), y, wAgp, 3 * hdr, NAVY); txt(pdf, 8, 'bold', WHITE); pdf.text('AGP', xs(nF) + wAgp / 2, y + 1.5 * hdr + 1.3, { align: 'center' })
  y += 3 * hdr
  // subject rows
  const totals: number[][] = [0, 1, 2].map(() => [0, 0, 0, 0]); const counts: number[][] = [0, 1, 2].map(() => [0, 0, 0, 0]); let agpSum = 0, agpN = 0
  d.subjects.forEach((s, i) => {
    cell(left, y, wNo, rh, i % 2 ? ROW : WHITE); cell(left + wNo, y, wSub, rh, i % 2 ? ROW : WHITE)
    txt(pdf, 8, 'normal'); pdf.text(String(i + 1), left + wNo / 2, y + rh * 0.66, { align: 'center' })
    txt(pdf, 8, 'bold'); pdf.text(s.toUpperCase(), left + wNo + 2, y + rh * 0.66, { maxWidth: wSub - 3 })
    const ms: (number | null)[] = []
    for (let k = 0; k < nF; k++) {
      const sc = forms[k]?.scores[i] ?? [null, null, null], m = mean(sc); ms.push(m)
      ;[0, 1, 2, 3].forEach(t => {
        const v = t < 3 ? sc[t] : m, w = t < 3 ? wT : wM, x = xs(k) + t * wT
        cell(x, y, w, rh, i % 2 ? ROW : WHITE); txt(pdf, 8, t === 3 ? 'bold' : 'normal', t === 3 ? NAVY : INK); pdf.text(v == null ? '-' : f1(v), x + w / 2, y + rh * 0.66, { align: 'center' })
        if (v != null) { totals[k][t] += v; counts[k][t]++ }
      })
    }
    const agp = mean(ms); cell(xs(nF), y, wAgp, rh, i % 2 ? ROW : WHITE); txt(pdf, 8.5, 'bold', NAVY); pdf.text(f1(agp), xs(nF) + wAgp / 2, y + rh * 0.66, { align: 'center' })
    if (agp != null) { agpSum += agp; agpN++ }
    y += rh
  })
  // total and average rows
  const tr = (label: string, fn: (k: number, t: number) => string, agp: string) => {
    cell(left, y, wNo + wSub, 6.5, LIGHT); txt(pdf, 8, 'bold', NAVY); pdf.text(label, left + 3, y + 4.5)
    for (let k = 0; k < nF; k++) for (let t = 0; t < 4; t++) { const w = t < 3 ? wT : wM, x = xs(k) + t * wT; cell(x, y, w, 6.5, LIGHT); txt(pdf, 8, 'bold', NAVY); pdf.text(forms[k] ? fn(k, t) : '', x + w / 2, y + 4.5, { align: 'center' }) }
    cell(xs(nF), y, wAgp, 6.5, LIGHT); txt(pdf, 8.5, 'bold', NAVY); pdf.text(agp, xs(nF) + wAgp / 2, y + 4.5, { align: 'center' }); y += 6.5
  }
  tr('TOTAL', (k, t) => counts[k][t] ? f1(totals[k][t]) : '-', agpN ? f1(agpSum) : '-')
  tr('AVERAGE', (k, t) => counts[k][t] ? f1(totals[k][t] / counts[k][t]) : '-', agpN ? f1(agpSum / agpN) : '-')
  y += 6
  txt(pdf, 7.8, 'italic', GREY); pdf.text('KEYS:  M – Mean of the three terms.   AGP – Annual Grade Point, the mean of the three annual means for the subject.   Marks are out of 100; "-" means no published result.', left, y, { maxWidth: tw })
  signOff(pdf, d, { note: 'Note: Any alteration of these entries will make this statement of result invalid.', leftSign: 'Exam Officer' })
  txt(pdf, 8.5, 'bold', INK, 'times'); pdf.text(`DATE OF ISSUE: ${longDate(d.issued)}`, W / 2, H - 50 + 12, { align: 'center' })
}