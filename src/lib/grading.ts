import { supabase } from '../supabase'

export type Level = 'JSS' | 'SSS'
export type GradeInfo = { g: string; r: string; isPass: boolean | null }
type Band = { min: number; max: number; g: string; r: string; isPass: boolean | null }
export type Scales = Record<string, Band[]>

export const levelOfClass = (c?: string | null): Level | null => {
  const u = (c ?? '').trim().toUpperCase()
  return u.startsWith('JSS') ? 'JSS' : u.startsWith('SSS') ? 'SSS' : null
}

// One query loads every grading band, so a screen never needs one query per result
export async function loadGradingScales(): Promise<Scales> {
  const { data, error } = await supabase.from('grading_scales')
    .select('academic_year, level, grade_code, remark, is_pass, min_score, max_score')
  if (error) { console.error('Grading scales:', error.message); return {} }
  const out: Scales = {}
  ;(data ?? []).forEach((b: any) => {
    const k = `${b.academic_year}|${String(b.level).trim().toUpperCase()}`
    if (!out[k]) out[k] = []
    out[k].push({ min: Number(b.min_score), max: Number(b.max_score), g: b.grade_code, r: b.remark ?? '', isPass: b.is_pass ?? null })
  })
  return out
}

// Uses the scale of that academic year, or the latest earlier year when none is defined yet
export function gradeFor(scales: Scales, year: number, level: Level | null, total: number): GradeInfo {
  const none: GradeInfo = { g: '-', r: '', isPass: null }
  if (!level || Number.isNaN(total)) return none
  const years = Object.keys(scales).filter(k => k.endsWith(`|${level}`)).map(k => Number(k.split('|')[0])).sort((a, b) => b - a)
  const y = years.find(v => v <= year) ?? years[0]
  if (y == null) return none
  const bands = scales[`${y}|${level}`] ?? []
  const r = Math.round(total)
  const hit = bands.find(b => total >= b.min && total <= b.max) ?? bands.find(b => r >= b.min && r <= b.max)
  return hit ? { g: hit.g, r: hit.r, isPass: hit.isPass } : none
}

export const makeGrader = (scales: Scales, year: number, level: Level | null) =>
  (total: number): GradeInfo => gradeFor(scales, year, level, total)