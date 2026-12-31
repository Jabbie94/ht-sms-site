import { SCHOOL } from '../school'
import { LETTERHEAD } from './leavingDocs'

// The Junior and Senior sections are two schools on paper: each has its own name, address and telephone numbers.
// Everything printed for a pupil (ID card, report card, results page, exam label) takes its heading from the pupil's class.
export type SchoolHead = typeof SCHOOL & { name: string; badge: string; address: string; phone: string }

export function schoolFor(className?: string | null): SchoolHead {
  if (!/^\s*jss/i.test(className ?? '')) return SCHOOL as SchoolHead
  const l = LETTERHEAD.JSS
  return { ...(SCHOOL as SchoolHead), name: 'Hill Top Community Junior Secondary School', address: l.address, phone: l.tel }
}