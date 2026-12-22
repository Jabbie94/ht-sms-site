import type { Role } from '../supabase'

type ReportSigningProps = {
  role: Role
  userId: string
}

export default function ReportSigning({
  role,
  userId
}: ReportSigningProps) {
  return (
    <section>
      <h2>Report Signing</h2>
      <p>Current role: {role}</p>
      <p>User ID: {userId}</p>
    </section>
  )
}