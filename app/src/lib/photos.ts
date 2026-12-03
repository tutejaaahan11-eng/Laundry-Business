import imageCompression from 'browser-image-compression'
import { rpc, supabase, friendlyError } from './supabase'
import type { PhotoStage } from './types'

/** Shrink a camera photo to roughly 200 KB so the free storage tier lasts. */
export async function compressPhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image.')
  try {
    return await imageCompression(file, {
      maxSizeMB: 0.2,
      maxWidthOrHeight: 1280,
      initialQuality: 0.8,
      fileType: 'image/jpeg',
      useWebWorker: true,
    })
  } catch {
    return file // never block the user on compression failure
  }
}

export function newPhotoPath(orderId: string, stage: PhotoStage): string {
  const id = crypto.randomUUID()
  return `orders/${orderId}/${stage}/${id}.jpg`
}

/** Upload one already-compressed photo and record it on the order. Safe to retry with the same path. */
export async function uploadPhoto(orderId: string, stage: PhotoStage, blob: Blob, path = newPhotoPath(orderId, stage)) {
  const { error } = await supabase.storage
    .from('order-photos')
    .upload(path, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw new Error(friendlyError(error))
  await rpc('add_photo', { p_id: orderId, p_stage: stage, p_path: path })
  return path
}
