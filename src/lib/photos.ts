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
export async function photoDataUrl(path: string) {
  const url = await signedUrl(path); if (!url) return null
  const blob = await (await fetch(url)).blob()
  return new Promise<string>(r => { const fr = new FileReader(); fr.onload = () => r(fr.result as string); fr.readAsDataURL(blob) })
}
