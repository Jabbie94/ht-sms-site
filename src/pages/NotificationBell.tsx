import { useEffect, useRef, useState } from 'react'
import { supabase } from '../supabase'

const RED = '#b91c1c', AMBER = '#b45309', GREEN = '#166534', BLUE = '#1d4ed8', NAVY = '#14213d'

// Colour bar on the left of each alert: red absent, amber late, green attended, blue lesson finished, navy end of day
function accent(i: any): string {
  const t = String(i.title ?? '').toLowerCase()
  if (i.kind === 'day_ended') return NAVY
  if (i.kind === 'lesson_finished') return BLUE
  if (t.includes('absent')) return RED
  if (t.includes('late')) return AMBER
  return GREEN
}
function dayLabel(iso: string): string {
  const d = new Date(iso), now = new Date()
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const diff = Math.round((start(now) - start(d)) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })

// Alerts for the signed-in person. New alerts appear at once while the site is open.
export default function NotificationBell({ userId }: { userId: string }) {
  const [items, setItems] = useState<any[]>([]); const [open, setOpen] = useState(false); const [top, setTop] = useState(64)
  const [perm, setPerm] = useState<string>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const btn = useRef<HTMLButtonElement>(null)

  const load = async () => {
    const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(60)
    setItems(data ?? [])
  }
  useEffect(() => {
    load()
    const ch = supabase.channel(`alerts-${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, (p: any) => {
        setItems(prev => [p.new, ...prev.filter(x => x.id !== p.new.id)])
        try { if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification(p.new.title, { body: p.new.body }) } catch { /* ignore */ }
      }).subscribe()
    const t = setInterval(load, 60000) // safety net if the live connection drops
    return () => { supabase.removeChannel(ch); clearInterval(t) }
  }, [userId])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const unread = items.filter(i => !i.read_at).length
  function toggle() {
    if (!open) setTop((btn.current?.getBoundingClientRect().bottom ?? 58) + 6)
    setOpen(!open)
  }
  async function markAll() {
    const ids = items.filter(i => !i.read_at).map(i => i.id)
    if (!ids.length) return
    const now = new Date().toISOString()
    setItems(items.map(i => (i.read_at ? i : { ...i, read_at: now })))
    await supabase.from('notifications').update({ read_at: now }).in('id', ids)
  }
  async function markOne(i: any) {
    if (i.read_at) return
    const now = new Date().toISOString()
    setItems(items.map(x => (x.id === i.id ? { ...x, read_at: now } : x)))
    await supabase.from('notifications').update({ read_at: now }).eq('id', i.id)
  }
  async function allowBrowser() { if (typeof Notification !== 'undefined') setPerm(await Notification.requestPermission()) }

  const groups: { label: string; list: any[] }[] = []
  items.forEach(i => {
    const label = dayLabel(i.created_at); const g = groups[groups.length - 1]
    if (g && g.label === label) g.list.push(i); else groups.push({ label, list: [i] })
  })

  return (<span style={{ display: 'inline-block', marginRight: 8 }}>
    <button ref={btn} onClick={toggle}>Alerts{unread > 0 ? ` (${unread > 99 ? '99+' : unread})` : ''}</button>
    {open && <>
      <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 49, background: 'rgba(0,0,0,.25)' }} />
      <div role="dialog" aria-label="Alerts" style={{ position: 'fixed', top, left: 8, right: 8, maxWidth: 440, marginLeft: 'auto',
        maxHeight: `calc(100vh - ${top + 12}px)`, overflowY: 'auto', background: '#fff', color: NAVY, border: '1px solid #c9a227',
        borderRadius: 10, zIndex: 50, textAlign: 'left', boxShadow: '0 10px 30px rgba(0,0,0,.35)' }}>
        <div style={{ position: 'sticky', top: 0, background: '#fff', padding: '10px 12px', borderBottom: '1px solid #e3e6ec',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, zIndex: 1 }}>
          <b style={{ fontSize: 16 }}>Alerts{unread ? ` (${unread} new)` : ''}</b>
          <span><button onClick={markAll} disabled={!unread}>Mark all read</button> <button onClick={() => setOpen(false)} aria-label="Close">Close</button></span>
        </div>
        {perm === 'default' && <div style={{ padding: '8px 12px', background: '#fffbea', borderBottom: '1px solid #f0e3a8', fontSize: 13 }}>
          Get a pop-up when a new alert arrives (while this site is open). <button onClick={allowBrowser}>Allow</button></div>}
        {items.length === 0 && <p style={{ padding: 12, margin: 0 }}>No alerts yet. Attendance and lesson alerts will appear here.</p>}
        {groups.map(g => <div key={g.label}>
          <div style={{ padding: '6px 12px', background: '#eef1f6', fontSize: 12, fontWeight: 700, letterSpacing: .5, textTransform: 'uppercase' }}>{g.label}</div>
          {g.list.map(i => <div key={i.id} onClick={() => markOne(i)} style={{ display: 'flex', gap: 10, padding: '10px 12px',
            borderBottom: '1px solid #eef0f4', background: i.read_at ? '#fff' : '#f2f6ff', cursor: i.read_at ? 'default' : 'pointer' }}>
            <span style={{ width: 4, borderRadius: 2, background: accent(i), flex: 'none' }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700 }}>{i.title}{!i.read_at && <span aria-label="unread" style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: BLUE, marginLeft: 8 }} />}</div>
              <div style={{ fontSize: 14, margin: '2px 0 3px', overflowWrap: 'anywhere' }}>{i.body}</div>
              <small style={{ color: '#667085' }}>{timeOf(i.created_at)}</small>
            </div></div>)}
        </div>)}
      </div></>}
  </span>)
}