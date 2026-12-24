import { jsPDF } from 'jspdf'

export type Stream = 'Science' | 'Commercial' | 'Arts'

// [label printed on the card, subject name in the database], in the school's own order
export const REPORT_SUBJECTS: Record<Stream, [string, string][]> = {
  Science: [
    ['English Language', 'English Language'], ['Mathematics', 'Mathematics'],
    ['Principle of Economics', 'Economics'], ['Chemistry', 'Chemistry'],
    ['Agricultural Science', 'Agricultural Science'], ['Physics', 'Physics'],
    ['Biology', 'Biology'], ['Further Mathematics', 'Further Mathematics'],
    ['Core Science', 'Science Core'], ['Engineering Science', 'Engineering Science'],
  ],
  Arts: [
    ['English Language', 'English Language'], ['Mathematics', 'Mathematics'],
    ['Principle of Economics', 'Economics'], ['Principle of Governance', 'Government'],
    ['Literature in English', 'Lit. in English'], ['C.R.S', 'C.R.S'],
    ['African / S.L. History', 'History'], ['Biology', 'Biology'],
    ['Management in Living', 'Management in Living'], ['Agricultural Science', 'Agricultural Science'],
  ],
  Commercial: [
    ['English Language', 'English Language'], ['Mathematics', 'Mathematics'],
    ['Principle of Economics', 'Economics'], ['Principle of Accounting', 'Principle of Accounting'],
    ['Business Accounting', 'Business Accounting'], ['Management in Living', 'Management in Living'],
    ['Principle of Commerce', 'Principle of Commerce'], ['Business Management Studies', 'Business Management'],
    ['Health Science', 'Health Science'], ['Agricultural Science', 'Agricultural Science'],
  ],
}

// The school's own numbering for the rating rows. Put the trait names in the second slot once confirmed.
export const AFFECTIVE_ITEMS: [string, string][] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => [n, ''])
export const PSYCHOMOTOR_ITEMS: [string, string][] = ['1', '2', '3', '4a(i)', '4b', '5', '6'].map(n => [n, ''])

export type TraitRow = { code: string; name: string; t: (number | null)[] }   // t = ratings for terms 1 to 3
export const RATING_KEY = '5 Excellent   4 Very Good   3 Good   2 Fair   1 Poor'

export interface School { name: string; motto?: string; address?: string; phone?: string }
export interface Mark { subject: string; term: number; ca: number | null; exam: number | null }
export interface TermInfo {
  term: number; position?: number | null; classSize?: number | null; percentage?: number | null
  onTime?: number | null; late?: number | null; absent?: number | null; nextBegins?: string | null
}
export interface ReportData {
  school: School; badge?: string | null
  name: string; regNo: string; className: string; stream: Stream | null
  teacher?: string; age?: number | string | null; year: number; noInClass?: number | null
  maxCa: number; maxExam: number
  marks: Mark[]; terms: TermInfo[]
  grade: (n: number) => string
  traits?: { affective: TraitRow[]; psychomotor: TraitRow[] }
  principalComment?: string | null
  promotion?: string | null
}

type RGB = [number, number, number]
const NAVY: RGB = [20, 33, 61], GOLD: RGB = [201, 162, 39], LIGHT: RGB = [238, 241, 246]
const ZEBRA: RGB = [249, 250, 252], GRID: RGB = [110, 118, 132], WHITE: RGB = [255, 255, 255], INK: RGB = [25, 30, 40]

const num = (n: number | null | undefined) =>
  n == null || Number.isNaN(n) ? '' : Number.isInteger(n) ? String(n) : n.toFixed(1)

function setText(pdf: jsPDF, size: number, style: 'normal' | 'bold' | 'italic' = 'normal', color: RGB = INK) {
  pdf.setFont('helvetica', style); pdf.setFontSize(size); pdf.setTextColor(...color)
}
function rect(pdf: jsPDF, x: number, y: number, w: number, h: number, fill?: RGB) {
  if (fill) { pdf.setFillColor(...fill); pdf.rect(x, y, w, h, 'F') }
  pdf.setDrawColor(...GRID); pdf.setLineWidth(0.2); pdf.rect(x, y, w, h)
}
// Text centred vertically in a cell; shrinks to fit maxW
function cellText(pdf: jsPDF, s: string, x: number, y: number, w: number, h: number,
  o: { size?: number; style?: 'normal' | 'bold' | 'italic'; color?: RGB; align?: 'left' | 'center' | 'right' } = {}) {
  if (!s) return
  let size = o.size ?? 8; setText(pdf, size, o.style, o.color)
  while (size > 4.5 && pdf.getTextWidth(s) > w - 2) { size -= 0.25; pdf.setFontSize(size) }
  const base = y + h / 2 + size * 0.1235
  const align = o.align ?? 'center'
  const px = align === 'left' ? x + 1.2 : align === 'right' ? x + w - 1.2 : x + w / 2
  pdf.text(s, px, base, { align })
}
function dotted(pdf: jsPDF, x: number, y: number, w: number) {
  pdf.setDrawColor(...GRID); pdf.setLineWidth(0.15); pdf.setLineDashPattern([0.5, 0.9], 0)
  pdf.line(x, y, x + w, y); pdf.setLineDashPattern([], 0)
}
function gradeKey(grade: (n: number) => string): string {
  const out: string[] = []; let hi = 100; let cur = grade(100)
  for (let n = 99; n >= 0; n--) { const g = grade(n); if (g !== cur) { out.push(`${cur} ${n + 1}-${hi}`); hi = n; cur = g } }
  out.push(`${cur} 0-${hi}`); return out.filter(x => !x.startsWith('-')).join('   |   ')
}

export function drawReportCard(pdf: jsPDF, d: ReportData) {
  const PW = 297, M = 8, CW = PW - 2 * M

  // Letterhead
  pdf.setFillColor(...NAVY); pdf.rect(M, M, CW, 17, 'F')
  pdf.setFillColor(...GOLD); pdf.rect(M, M + 17, CW, 0.9, 'F')
  if (d.badge) {
    pdf.setFillColor(...WHITE); pdf.roundedRect(M + 2, M + 1.5, 14, 14, 1.5, 1.5, 'F')
    try { pdf.addImage(d.badge, 'PNG', M + 2.6, M + 2.1, 12.8, 12.8) } catch { /* badge is optional */ }
  }
  setText(pdf, 15, 'bold', WHITE); pdf.text(d.school.name.toUpperCase(), PW / 2, M + 8, { align: 'center' })
  setText(pdf, 7.5, 'normal', [225, 228, 235])
  pdf.text([d.school.address, d.school.phone].filter(Boolean).join('   |   '), PW / 2, M + 12.4, { align: 'center' })
  if (d.school.motto) { setText(pdf, 7, 'italic', [232, 205, 120]); pdf.text(d.school.motto, PW / 2, M + 15.6, { align: 'center' }) }

  // Title and pupil details
  setText(pdf, 9.5, 'bold', NAVY); pdf.text('STUDENT PROGRESS REPORT', M, M + 24)
  setText(pdf, 8.5, 'bold', NAVY); pdf.text(`ACADEMIC YEAR: ${d.year}`, PW - M, M + 24, { align: 'right' })
  const iy = M + 26.5, ih = 6
  const field = (label: string, value: string, x: number, y: number, w: number) => {
    rect(pdf, x, y, w, ih, LIGHT)
    setText(pdf, 6.5, 'bold', NAVY); pdf.text(label, x + 1.4, y + 3.9)
    const lw = pdf.getTextWidth(label) + 3
    cellText(pdf, value, x + lw, y, w - lw, ih, { size: 8.5, style: 'bold', align: 'left' })
  }
  const u = CW / 4
  field('NAME', d.name.toUpperCase(), M, iy, u * 1.5)
  field('REG. NO.', d.regNo, M + u * 1.5, iy, u * 0.9)
  field('FORM', d.className, M + u * 2.4, iy, u * 0.8)
  field('OPTION', d.stream ?? '', M + u * 3.2, iy, u * 0.8)
  field('TEACHER', d.teacher ?? '', M, iy + ih, u * 1.5)
  field('AGE', d.age == null ? '' : String(d.age), M + u * 1.5, iy + ih, u * 0.9)
  field('NO. IN CLASS', d.noInClass == null ? '' : String(d.noInClass), M + u * 2.4, iy + ih, u * 0.8)
  field('ACADEMIC YEAR', String(d.year), M + u * 3.2, iy + ih, u * 0.8)

  // Subject rows
  const bySubject = new Map<string, Mark[]>()
  d.marks.forEach(m => { const k = m.subject.trim().toLowerCase(); bySubject.set(k, [...(bySubject.get(k) ?? []), m]) })
  const rows: { label: string; marks: Mark[] }[] = []
  const used = new Set<string>()
  if (d.stream) REPORT_SUBJECTS[d.stream].forEach(([label, db]) => {
    const k = db.toLowerCase(); used.add(k); rows.push({ label, marks: bySubject.get(k) ?? [] })
  })
  Array.from(bySubject.keys()).filter(k => !used.has(k)).sort()
    .forEach(k => rows.push({ label: bySubject.get(k)![0].subject, marks: bySubject.get(k)! }))

  // Cognitive table
  const top = iy + ih * 2 + 3.5
  const subjW = 46, tw = [10.5, 10.5, 11], termW = 32, yw = [13, 11, 10], leftW = subjW + 3 * termW + 34
  const hh1 = 5.8, hh2 = 4.4
  const bodyH = 68, rowH = Math.min(7.4, bodyH / (rows.length + 1))
  const x0 = M
  rect(pdf, x0, top, leftW, hh1, NAVY); cellText(pdf, 'COGNITIVE', x0, top, leftW, hh1, { size: 9, style: 'bold', color: WHITE })
  const labelH = 4.2
  rect(pdf, x0, top + hh1, subjW, hh2 + labelH, LIGHT); cellText(pdf, 'SUBJECTS', x0, top + hh1, subjW, hh2 + labelH, { size: 8, style: 'bold', color: NAVY })
  const ordinal = ['1ST TERM', '2ND TERM', '3RD TERM']
  for (let t = 0; t < 3; t++) {
    const tx = x0 + subjW + t * termW
    rect(pdf, tx, top + hh1, termW, hh2, LIGHT); cellText(pdf, ordinal[t], tx, top + hh1, termW, hh2, { size: 6.8, style: 'bold', color: NAVY })
  }
  const yx = x0 + subjW + 3 * termW
  rect(pdf, yx, top + hh1, 34, hh2, LIGHT); cellText(pdf, 'YEAR (TM 1+2+3)', yx, top + hh1, 34, hh2, { size: 6.8, style: 'bold', color: NAVY })

  const headTop = top + hh1 + hh2
  for (let t = 0; t < 3; t++) {
    let sx = x0 + subjW + t * termW
    ;[`CA /${d.maxCa}`, `EXAM /${d.maxExam}`, 'TOTAL'].forEach((s, i) => {
      rect(pdf, sx, headTop, tw[i], labelH, LIGHT); cellText(pdf, s, sx, headTop, tw[i], labelH, { size: 5.6, style: 'bold', color: NAVY }); sx += tw[i]
    })
  }
  let sx2 = yx
  ;['TOTAL', 'AVG %', 'GRADE'].forEach((s, i) => {
    rect(pdf, sx2, headTop, yw[i], labelH, LIGHT); cellText(pdf, s, sx2, headTop, yw[i], labelH, { size: 5.6, style: 'bold', color: NAVY }); sx2 += yw[i]
  })

  let y = headTop + labelH
  const termTotals = [0, 0, 0].map(() => ({ ca: 0, exam: 0, total: 0, n: 0 }))
  let grand = 0, grandN = 0
  rows.forEach((r, i) => {
    const fill = i % 2 ? ZEBRA : undefined
    rect(pdf, x0, y, subjW, rowH, fill); cellText(pdf, r.label, x0, y, subjW, rowH, { size: 8, style: 'bold', align: 'left' })
    let sum = 0, cnt = 0
    for (let t = 0; t < 3; t++) {
      const m = r.marks.find(k => k.term === t + 1)
      let cx = x0 + subjW + t * termW
      const vals = m && (m.ca != null || m.exam != null)
        ? [m.ca, m.exam, (m.ca ?? 0) + (m.exam ?? 0)] : [null, null, null]
      tw.forEach((w, k) => {
        rect(pdf, cx, y, w, rowH, fill)
        cellText(pdf, num(vals[k]), cx, y, w, rowH, { size: 8, style: k === 2 ? 'bold' : 'normal' }); cx += w
      })
      if (vals[2] != null) {
        const tt = termTotals[t]; tt.ca += vals[0] ?? 0; tt.exam += vals[1] ?? 0; tt.total += vals[2]; tt.n++
        sum += vals[2]; cnt++
      }
    }
    let cx = yx
    const avg = cnt ? sum / cnt : null
    const yv = [cnt ? num(sum) : '', avg == null ? '' : avg.toFixed(1), avg == null ? '' : d.grade(Math.round(avg))]
    yw.forEach((w, k) => { rect(pdf, cx, y, w, rowH, fill); cellText(pdf, yv[k], cx, y, w, rowH, { size: 8, style: 'bold' }); cx += w })
    grand += sum; grandN += cnt
    y += rowH
  })
  // Total row
  rect(pdf, x0, y, subjW, rowH, LIGHT); cellText(pdf, 'TOTAL', x0, y, subjW, rowH, { size: 8.5, style: 'bold', color: NAVY, align: 'left' })
  for (let t = 0; t < 3; t++) {
    let cx = x0 + subjW + t * termW; const tt = termTotals[t]
    const v = tt.n ? [num(tt.ca), num(tt.exam), num(tt.total)] : ['', '', '']
    tw.forEach((w, k) => { rect(pdf, cx, y, w, rowH, LIGHT); cellText(pdf, v[k], cx, y, w, rowH, { size: 8, style: 'bold', color: NAVY }); cx += w })
  }
  {
    let cx = yx; const avg = grandN ? grand / grandN : null
    const v = [grandN ? num(grand) : '', avg == null ? '' : avg.toFixed(1), avg == null ? '' : d.grade(Math.round(avg))]
    yw.forEach((w, k) => { rect(pdf, cx, y, w, rowH, LIGHT); cellText(pdf, v[k], cx, y, w, rowH, { size: 8, style: 'bold', color: NAVY }); cx += w })
  }
  const tableBottom = y + rowH

  // Affective and psychomotor (right side)
  const rx = x0 + leftW + 3, rw = PW - M - rx
  const labW = rw - 4 * 14.5, rc = 14.5
  const yearRating = (t: (number | null)[]) => {
    const got = t.filter((v): v is number => v != null)
    return t[2] != null && got.length ? String(Math.round(got.reduce((a, b) => a + b, 0) / got.length)) : ''
  }
  const asRows = (items: [string, string][]): TraitRow[] => items.map(([code, name]) => ({ code, name, t: [null, null, null] }))
  const aff = d.traits?.affective ?? asRows(AFFECTIVE_ITEMS)
  const psy = d.traits?.psychomotor ?? asRows(PSYCHOMOTOR_ITEMS)
  const ratingTable = (title: string, items: TraitRow[], ty: number, ih2: number) => {
    rect(pdf, rx, ty, rw, 5, NAVY); cellText(pdf, title, rx, ty, 40, 5, { size: 8.5, style: 'bold', color: WHITE, align: 'left' })
    setText(pdf, 5.3, 'normal', [225, 228, 235]); pdf.text(RATING_KEY, rx + rw - 1.5, ty + 3.3, { align: 'right' })
    const hy = ty + 5, hh = 4.2
    rect(pdf, rx, hy, labW, hh, LIGHT); cellText(pdf, 'ITEM', rx, hy, labW, hh, { size: 5.8, style: 'bold', color: NAVY })
    ;['TERM 1', 'TERM 2', 'TERM 3', 'YEAR'].forEach((s, i) => {
      const cx = rx + labW + i * rc; rect(pdf, cx, hy, rc, hh, LIGHT); cellText(pdf, s, cx, hy, rc, hh, { size: 5.8, style: 'bold', color: NAVY })
    })
    items.forEach((it, i) => {
      const iy2 = hy + hh + i * ih2, fill = i % 2 ? ZEBRA : undefined
      rect(pdf, rx, iy2, labW, ih2, fill); cellText(pdf, it.name ? `${it.code}. ${it.name}` : it.code, rx, iy2, labW, ih2, { size: 7, style: 'bold', align: 'left' })
      const vals = [...it.t.map(v => (v == null ? '' : String(v))), yearRating(it.t)]
      for (let k = 0; k < 4; k++) {
        rect(pdf, rx + labW + k * rc, iy2, rc, ih2, fill)
        cellText(pdf, vals[k], rx + labW + k * rc, iy2, rc, ih2, { size: 8, style: 'bold', color: k === 3 ? NAVY : INK })
      }
    })
    return hy + hh + items.length * ih2
  }
  const avail = tableBottom - top
  const ihh = (avail - 2 * 9.2 - 2.5) / (aff.length + psy.length)
  const e1 = ratingTable('AFFECTIVE', aff, top, ihh)
  ratingTable('PSYCHOMOTOR', psy, e1 + 2.5, ihh)

  // Term summary (bottom left)
  const by = tableBottom + 3.2
  const bw = 100, lw2 = 31, cw2 = (bw - lw2) / 3, rh = 4.7
  rect(pdf, M, by, bw, rh + 0.4, NAVY); cellText(pdf, 'TERM SUMMARY', M, by, bw, rh + 0.4, { size: 8, style: 'bold', color: WHITE })
  const hy2 = by + rh + 0.4
  rect(pdf, M, hy2, lw2, rh, LIGHT)
  ;['1ST TERM', '2ND TERM', '3RD TERM'].forEach((s, i) => {
    rect(pdf, M + lw2 + i * cw2, hy2, cw2, rh, LIGHT); cellText(pdf, s, M + lw2 + i * cw2, hy2, cw2, rh, { size: 6.5, style: 'bold', color: NAVY })
  })
  const T = (n: number) => d.terms.find(t => t.term === n)
  const summary: [string, (t?: TermInfo) => string][] = [
    ['PERCENTAGE', t => t?.percentage == null ? '' : `${t.percentage.toFixed(1)}%`],
    ['POSITION', t => t?.position == null ? '' : `${t.position}${t.classSize ? ` / ${t.classSize}` : ''}`],
    ['ON TIME (days)', t => num(t?.onTime)],
    ['LATE (days)', t => num(t?.late)],
    ['ABSENT (days)', t => num(t?.absent)],
    ["TEACHER'S SIGN", () => ''],
    ['DATE', () => ''],
    ['NEXT TERM BEGINS', t => t?.nextBegins ?? ''],
  ]
  summary.forEach(([label, f], i) => {
    const ry = hy2 + rh + i * rh, fill = i % 2 ? ZEBRA : undefined
    rect(pdf, M, ry, lw2, rh, fill); cellText(pdf, label, M, ry, lw2, rh, { size: 6.8, style: 'bold', align: 'left' })
    for (let k = 0; k < 3; k++) {
      rect(pdf, M + lw2 + k * cw2, ry, cw2, rh, fill)
      cellText(pdf, f(T(k + 1)), M + lw2 + k * cw2, ry, cw2, rh, { size: 8, style: 'bold' })
    }
  })
  const gy = hy2 + rh + summary.length * rh + 2.6
  setText(pdf, 7, 'bold', NAVY); pdf.text('GUIDANCE & COUNSELLING CONTINUOUS ASSESSMENT COMMENTS', M, gy)
  ;[1, 2, 3].forEach(t => {
    const ly = gy + 4.6 * t
    setText(pdf, 7, 'bold', INK); pdf.text(`TERM ${t}:`, M, ly); dotted(pdf, M + 14, ly, bw - 14)
  })

  // Signatures and principal's comment (bottom right)
  const sx0 = M + bw + 6, sw = PW - M - sx0, half = (sw - 6) / 2
  setText(pdf, 7.5, 'bold', NAVY)
  pdf.text("PRINCIPAL'S SIGNATURE & DATE", sx0, by + 3); pdf.text('GUARDIAN / PARENT SIGNATURE & DATE', sx0 + half + 6, by + 3)
  ;[1, 2, 3].forEach(t => {
    const ly = by + 3 + 6.4 * t
    setText(pdf, 7, 'bold', INK); pdf.text(`TERM ${t}:`, sx0, ly); dotted(pdf, sx0 + 13, ly, half - 13)
    pdf.text(`TERM ${t}:`, sx0 + half + 6, ly); dotted(pdf, sx0 + half + 19, ly, half - 13)
  })
  const cy = by + 3 + 6.4 * 3 + 6
  setText(pdf, 7.5, 'bold', NAVY); pdf.text("PRINCIPAL'S END OF YEAR COMMENT", sx0, cy)
  ;[1, 2, 3].forEach(i => dotted(pdf, sx0, cy + 5.6 * i, sw))
  if (d.principalComment) {
    setText(pdf, 7.2, 'italic', INK)
    const lines: string[] = pdf.splitTextToSize(d.principalComment, sw - 1)
    lines.slice(0, 3).forEach((ln, i) => pdf.text(ln, sx0 + 0.5, cy + 5.6 * (i + 1) - 0.9))
  }
  const py = cy + 5.6 * 3 + 6.2
  setText(pdf, 7.5, 'bold', INK); pdf.text('REPEATED / PROMOTED TO:', sx0, py); dotted(pdf, sx0 + 40, py, sw - 40 - 58)
  if (d.promotion) { setText(pdf, 8, 'bold', NAVY); pdf.text(d.promotion, sx0 + 41, py - 0.6) }
  pdf.text('SIGN:', PW - M - 54, py); dotted(pdf, PW - M - 46, py, 46)

  // Footer
  setText(pdf, 6, 'normal', [90, 98, 112])
  pdf.text(`Grading:  ${gradeKey(d.grade)}`, M, 210 - 5.2)
  pdf.text('Only published results are printed. Valid with the Principal\'s signature.', PW - M, 210 - 5.2, { align: 'right' })
}