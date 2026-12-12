import { supabase } from '../supabase'

export type Level = 'JSS' | 'SSS'

export function levelOf(className?: string | null): Level | null {
  const c = (className ?? '').trim().toUpperCase()
  return c.startsWith('JSS') ? 'JSS' : c.startsWith('SSS') ? 'SSS' : null
}

// Subjects offered at a class or level. Mathematics and any subject with no level appear for everyone.
export async function subjectsFor(classOrLevel?: string | null): Promise<any[]> {
  const { data, error } = await supabase.rpc('subjects_for_class', { cls: classOrLevel ?? '' })
  if (!error) return data ?? []
  console.error(error.message)
  const lvl = levelOf(classOrLevel)
  const all = (await supabase.from('subjects').select('*').order('name')).data ?? []
  return all.filter(s => !lvl || !s.level || s.level === 'JSS/SSS' || s.level === lvl)
}