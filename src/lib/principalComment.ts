// The principal's end-of-year comment, chosen from the pupil's scores.
// Change the wording or the bands here; nothing else needs to change.
// The comment is a proposal printed for the principal to sign. It only appears once Term 3 results exist.

export interface CommentInput {
  yearAverage: number                                  // average of the term percentages
  weakSubjects: { name: string; avg: number }[]       // subjects whose year average is below the pass mark, weakest first
  termPercentages: (number | null)[]                  // terms 1 to 3
}

const BANDS: { min: number; text: string }[] = [
  { min: 75, text: 'An outstanding result. Keep up the excellent work and remain a good example to others.' },
  { min: 70, text: 'A very good result. Keep working hard to reach the top grade.' },
  { min: 65, text: 'A good performance. More effort will lift this result further.' },
  { min: 60, text: 'A satisfactory result. With greater effort, a better grade is within reach.' },
  { min: 55, text: 'A fair result. Study more regularly and give more time to weaker subjects.' },
  { min: 50, text: 'A modest result. Greater effort and regular revision are needed.' },
  { min: 40, text: 'A weak result, below what is expected. Work much harder and seek help from teachers.' },
  { min: 0,  text: 'A poor result. Serious improvement is needed. Parents are advised to meet the school.' },
]

const list = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? '') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]

export function principalComment(c: CommentInput): string {
  const base = (BANDS.find(b => c.yearAverage >= b.min) ?? BANDS[BANDS.length - 1]).text
  const parts = [base]
  // Trend: compare Term 3 with Term 1 when both exist
  const [t1, , t3] = c.termPercentages
  if (t1 != null && t3 != null) {
    if (t3 - t1 >= 5) parts.push('Steady improvement through the year.')
    else if (t1 - t3 >= 5) parts.push('Performance dropped during the year and must be corrected.')
  }
  const weak = c.weakSubjects.slice(0, 3).map(w => w.name)
  if (weak.length) parts.push(`Improve in ${list(weak)}.`)
  return parts.join(' ')
}

export const PASS_MARK = 50   // year average needed to be promoted

// Promoted at or above the pass mark, otherwise repeated. Printed on the "Repeated / Promoted to" line for the principal to confirm.
export function promotionText(className: string | null | undefined, yearAverage: number): string {
  const m = (className ?? '').trim().match(/^([A-Za-z]+)\s*(\d+)/)
  if (yearAverage < PASS_MARK) return m ? `REPEATED ${m[1].toUpperCase()} ${m[2]}` : 'REPEATED'
  if (!m) return 'PROMOTED'
  if (m[1].toUpperCase() === 'SSS' && Number(m[2]) >= 3) return 'COMPLETED SSS 3'
  return `PROMOTED TO ${m[1].toUpperCase()} ${Number(m[2]) + 1}`
}