import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

// Alerts for the signed-in person. New alerts appear at once while the site is open.
export default function NotificationBell({ userId }: { userId: string }) {
  const [items, setItems] = useState<any[]>([]); const [open, setOpen] = useState(false)
  const [perm, setPerm] = useState<string>(typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const load = async () => {
    const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(40)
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
  const unread = items.filter(i => !i.read_at).length
  async function markAll() {
    const ids = items.filter(i => !i.read_at).map(i => i.id)
    if (!ids.length) return
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).in('id', ids); load()
  }
  async function allowBrowser() { if (typeof Notification !== 'undefined') setPerm(await Notification.requestPermission()) }
  return (<span style={{ position: 'relative', display: 'inline-block', marginRight: 8 }}>
    <button onClick={() => setOpen(!open)}>Alerts{unread > 0 ? ` (${unread})` : ''}</button>
    {open && <div style={{ position: 'absolute', right: 0, top: '110%', width: 330, maxHeight: 420, overflowY: 'auto', background: '#fff', color: '#14213d',
      border: '1px solid #c9a227', borderRadius: 8, padding: 10, zIndex: 50, textAlign: 'left', boxShadow: '0 6px 20px rgba(0,0,0,.25)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}><b>Alerts</b>
        <button onClick={markAll} disabled={!unread}>Mark all read</button></div>
      {perm === 'default' && <p style={{ margin: '0 0 8px' }}><small>Get a pop-up when a new alert arrives (while this site is open). <button onClick={allowBrowser}>Allow</button></small></p>}
      {items.length === 0 && <p>No alerts yet.</p>}
      {items.map(i => <div key={i.id} style={{ padding: '7px 0', borderTop: '1px solid #e3e6ec', fontWeight: i.read_at ? 400 : 700 }}>
        <div>{i.title}</div><div style={{ fontWeight: 400, fontSize: 13 }}>{i.body}</div>
        <small style={{ fontWeight: 400, color: '#666' }}>{new Date(i.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</small></div>)}
    </div>}</span>)
}