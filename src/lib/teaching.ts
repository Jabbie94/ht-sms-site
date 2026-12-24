import { supabase } from '../supabase'

// What a teacher has been approved to teach, kept in teacher_subjects.
// A teacher with no approved subject yet is not restricted (the staged rollout).
export type Teaching = { any: boolean; JSS: Set<string> | null; SSS: Set<string> | null }
const CORE = ['mathematics', 'english language']
const none: Teaching = { any: false, JSS: null, SSS: null }

export async function myTeaching(role: string, userId: string): Promise<Teaching> {
  if (role !== 'teacher' || !userId) return none
  const { data, error } = await supabase.from('teacher_subjects').select('level, subject_id').eq('teacher_id', userId).eq('status', 'approved')
  if (error || !data || data.length === 0) return none
  const t: Teaching = { any: true, JSS: null, SSS: null }
  for (const r of data as any[]) {
    const lv = r.level === 'SSS' ? 'SSS' : 'JSS'
    ;(t[lv] ??= new Set<string>()).add(String(r.subject_id))
  }
  return t
}

// Keeps the subjects a teacher is approved for in that section, plus the two core subjects every teacher may mark.
export function onlyMine<T extends { id: any; name?: string }>(list: T[], level: 'JSS' | 'SSS' | null, t: Teaching): T[] {
  if (!t.any || !level) return list
  const set = t[level]
  if (!set) return list
  return list.filter(x => set.has(String(x.id)) || CORE.includes(String(x.name ?? '').trim().toLowerCase()))
}