import { jsPDF } from 'jspdf'
import { supabase } from '../supabase'
import { loadGradingScales, makeGrader, levelOfClass, Scales } from './grading'
import { SCHOOL } from '../school'
import { schoolFor } from './schoolFor'
import { drawReportCard, ReportData, Stream, TermInfo, TraitRow } from './reportCard'
import { principalComment, promotionText } from './principalComment'

// SSS marks are out of 30 (continuous assessment) and 70 (exam), as on the school's SSS report card
export const SSS_MARKS = { ca: 30, exam: 70 }
export const isSSS = (c?: string | null) => (c ?? '').trim().toUpperCase().startsWith('SSS')

async function loadBadge(): Promise<string | null> {
  try {
    const r = await fetch(SCHOOL.badge); const b = await r.blob()
    return await new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result as string); f.readAsDataURL(b) })
  } catch { return null }
}
const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : null

// Gathers everything one report card needs. Only PUBLISHED results are ever read.
export async function loadReportData(studentId: string, year: number, badge: string | null, scales: Scales): Promise<ReportData | null> {
  const { data: st } = await supabase.from('students')
    .select('id, full_name, reg_no, class_name, stream, dob').eq('id', studentId).maybeSingle()
  if (!st) return null
  const [res, terms, standing, items, ratings] = await Promise.all([
    supabase.from('results').select('term, ca, exam, subjects(name)')
      .eq('student_id', studentId).eq('year', year).eq('status', 'published'),
    supabase.from('school_terms').select('term, starts_on, ends_on, next_begins').eq('year', year),
    supabase.rpc('term_standing', { p_student: studentId, p_year: year }),
    supabase.from('trait_items').select('kind, code, name, sort').order('sort'),
    supabase.from('trait_ratings').select('term, kind, code, rating').eq('student_id', studentId).eq('year', year),
  ])
  const marks = (res.data ?? [])
    .map((r: any) => ({ subject: r.subjects?.name ?? '', term: r.term as number,
      ca: r.ca == null ? null : Number(r.ca), exam: r.exam == null ? null : Number(r.exam) }))
    .filter((m: any) => m.subject)
  const termRows: any[] = terms.data ?? []
  const stand: any[] = standing.data ?? []
  let att: any[] = []
  if (termRows.length) {
    const from = termRows.map(t => t.starts_on).sort()[0]
    const to = termRows.map(t => t.ends_on).sort().slice(-1)[0]
    att = (await supabase.from('attendance').select('date, status')
      .eq('student_id', studentId).gte('date', from).lte('date', to)).data ?? []
  }
  const info: TermInfo[] = [1, 2, 3].map(n => {
    const tr = termRows.find(t => t.term === n)
    const sd = stand.find(s => s.term === n)
    const days = tr ? att.filter(a => a.date >= tr.starts_on && a.date <= tr.ends_on) : null
    // A day marked excused still counts as a day out of school
    const count = (...k: string[]) => (days ? days.filter(a => k.includes(a.status)).length : null)
    return {
      term: n, percentage: sd ? Number(sd.percentage) : null, position: sd?.pos ?? null, classSize: sd?.ranked_n ?? null,
      onTime: count('present'), late: count('late'), absent: count('absent', 'excused'), nextBegins: fmtDate(tr?.next_begins),
    }
  })
  // Ratings entered by the class teachers. If the trait tables are not installed yet, the card prints with blank boxes.
  const rated = (ratings.data ?? []) as any[]
  const rows = (kind: string): TraitRow[] => ((items.data ?? []) as any[]).filter(i => i.kind === kind).map(i => ({
    code: i.code, name: i.name ?? '',
    t: [1, 2, 3].map(n => { const r = rated.find(x => x.kind === kind && x.code === i.code && x.term === n); return r ? Number(r.rating) : null }),
  }))
  const traits = (items.data ?? []).length ? { affective: rows('affective'), psychomotor: rows('psychomotor') } : undefined

  // Principal's comment: only when Term 3 results are published, so the year is complete
  const grader = makeGrader(scales, year, levelOfClass(st.class_name))
  const pcts = info.map(t => t.percentage ?? null)
  const got = pcts.filter((v): v is number => v != null)
  let comment: string | null = null; let promotion: string | null = null
  if (pcts[2] != null && got.length) {
    const bySubject = new Map<string, number[]>()
    marks.forEach((m: any) => { const tot = (m.ca ?? 0) + (m.exam ?? 0); bySubject.set(m.subject, [...(bySubject.get(m.subject) ?? []), tot]) })
    const weak = [...bySubject.entries()].map(([name, v]) => ({ name, avg: v.reduce((a, b) => a + b, 0) / v.length }))
      .filter(x => { const p = grader(Math.round(x.avg)).isPass; return p == null ? x.avg < 50 : p === false })
      .sort((a, b) => a.avg - b.avg)
    const yearAvg = got.reduce((a, b) => a + b, 0) / got.length
    comment = principalComment({ yearAverage: yearAvg, weakSubjects: weak, termPercentages: pcts })
    promotion = promotionText(st.class_name, yearAvg)
  }
  const age = st.dob ? Math.floor((Date.now() - new Date(st.dob).getTime()) / 31557600000) : null
  const sss = isSSS(st.class_name)
  return {
    school: schoolFor(st.class_name), badge, name: st.full_name, regNo: st.reg_no, className: st.class_name ?? '',
    stream: (st.stream as Stream | null) ?? null, age, year, noInClass: stand[0]?.enrolled ?? null,
    maxCa: sss ? SSS_MARKS.ca : 40, maxExam: sss ? SSS_MARKS.exam : 60,
    marks, terms: info, traits, principalComment: comment, promotion, grade: (n: number) => makeGrader(scales, year, levelOfClass(st.class_name))(n).g,
  }
}

// One landscape A4 page per pupil
export async function buildReportPdf(ids: string[], year: number, progress?: (s: string) => void): Promise<jsPDF | null> {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const [badge, scales] = await Promise.all([loadBadge(), loadGradingScales()]); let first = true
  for (const id of ids) {
    const d = await loadReportData(id, year, badge, scales)
    if (!d) continue
    progress?.(`Preparing ${d.name}...`)
    if (!first) pdf.addPage()
    first = false
    drawReportCard(pdf, d)
  }
  return first ? null : pdf
}