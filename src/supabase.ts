import { createClient } from '@supabase/supabase-js'
export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)
export type Role = 'principal'|'vice_principal'|'admission_officer'|'exam_officer'|'teacher'|'bursar'|'parent'|'student'

export type GradeResult = {
  g: string
  r: string
  isPass: boolean
}

export async function getGrade(
  total: number,
  level: 'JSS' | 'SSS',
  academicYear: number
): Promise<GradeResult | null> {
  const { data, error } = await supabase
    .from('grading_scales')
    .select('grade_code, remark, is_pass')
    .eq('academic_year', academicYear)
    .eq('level', level)
    .lte('min_score', total)
    .gte('max_score', total)
    .maybeSingle()

  if (error) {
    console.error('Grading lookup error:', error.message)
    return null
  }

  if (!data) return null

  return {
    g: data.grade_code,
    r: data.remark,
    isPass: data.is_pass
  }
}

// WASSCE-style scale; confirm cut-offs with the school before use.
export function grade(total: number) {
  const t = [[75,'A1','Excellent'],[70,'B2','Very good'],[65,'B3','Good'],[60,'C4','Credit'],[55,'C5','Credit'],[50,'C6','Credit'],[45,'D7','Pass'],[40,'E8','Pass']] as const
  for (const [min,g,r] of t) if (total >= min) return { g, r }
  return { g: 'F9', r: 'Fail' }
}
