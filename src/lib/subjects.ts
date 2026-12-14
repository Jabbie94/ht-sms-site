
import { supabase } from '../supabase'

export type Level = 'JSS' | 'SSS'

export function levelOf(className?: string | null): Level | null {
  const c = (className ?? '').trim().toUpperCase()

  if (c.startsWith('JSS')) return 'JSS'
  if (c.startsWith('SSS')) return 'SSS'

  return null
}

export async function subjectsFor(
  className?: string | null,
  stream?: string | null
): Promise<any[]> {
  const { data, error } = await supabase.rpc(
    'subjects_for_student',
    {
      cls: className ?? '',
      student_stream: stream ?? ''
    }
  )

  if (!error) return data ?? []

  console.error('Subject loading error:', error.message)

  const level = levelOf(className)

  const { data: all, error: fallbackError } = await supabase
    .from('subjects')
    .select('*')
    .order('name')

  if (fallbackError) {
    console.error(fallbackError.message)
    return []
  }

  return (all ?? []).filter(subject => {
    const levelMatches =
      !level ||
      !subject.level ||
      subject.level === 'JSS/SSS' ||
      subject.level === level

    const streamMatches =
      level !== 'SSS' ||
      !subject.streams ||
      subject.streams.includes(stream)

    return levelMatches && streamMatches
  })
}
