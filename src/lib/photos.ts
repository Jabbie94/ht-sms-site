import { supabase } from '../supabase'
export function compressPhoto(file: File): Promise<Blob> {
  return new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => {
      const s = Math.min(1, 500 / Math.max(img.width, img.height))
      const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      c.toBlob(b => (b ? res(b) : rej(new Error('Could not process photo'))), 'image/jpeg', 0.85)
    }
    img.onerror = () => rej(new Error('Not a valid image'))
    img.src = URL.createObjectURL(file)
  })
}
export async function signedUrl(path: string) {
  const { data } = await supabase.storage.from('student-photos').createSignedUrl(path, 300)
  return data?.signedUrl ?? ''
}
// Used by the ID cards. It now says WHY a photo failed instead of quietly returning nothing.
export async function photoDataUrl(path: string) {
  const { data, error } = await supabase.storage.from('student-photos').createSignedUrl(path, 300)
  if (error || !data?.signedUrl) throw new Error(error?.message ?? 'no link could be made for the photo')
  const r = await fetch(data.signedUrl)
  if (!r.ok) throw new Error(`the photo file could not be downloaded (status ${r.status})`)
  const blob = await r.blob()
  return new Promise<string>((res, rej) => {
    const fr = new FileReader()
    fr.onload = () => res(fr.result as string)
    fr.onerror = () => rej(new Error('the photo could not be read'))
    fr.readAsDataURL(blob)
  })
}