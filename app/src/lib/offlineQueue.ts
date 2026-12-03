import { useSyncExternalStore } from 'react'
import { del, get, keys, set } from 'idb-keyval'
import type { QueryClient } from '@tanstack/react-query'
import { compressPhoto, newPhotoPath, uploadPhoto } from './photos'
import { rpc } from './supabase'
import type { PhotoStage } from './types'

/**
 * A durable action queue for riders and dhobis working on weak signal.
 *
 * Photos and actions are written to IndexedDB first, then replayed in order:
 * every photo uploads before the action that needs it. A network failure pauses the
 * queue until the connection returns. A server rejection (a business rule) parks that
 * item as "needs attention" so it never blocks the rest.
 */

interface PhotoJob { kind: 'photo'; id: string; orderId: string; stage: PhotoStage; path: string; blobKey: string; label: string }
interface RpcJob { kind: 'rpc'; id: string; fn: string; args: Record<string, unknown>; orderId: string; label: string }
type Job = (PhotoJob | RpcJob) & { createdAt: number; error?: string }

const PREFIX = 'job:'
const BLOB = 'blob:'

interface State { jobs: Job[]; syncing: boolean }
let state: State = { jobs: [], syncing: false }
const listeners = new Set<() => void>()
let loaded = false
let qcRef: QueryClient | null = null
let timer: ReturnType<typeof setInterval> | undefined

function emit(next: Partial<State>) {
  state = { ...state, ...next }
  listeners.forEach((l) => l())
}

async function load() {
  if (loaded) return
  loaded = true
  const all = await Promise.all((await keys()).filter((k) => String(k).startsWith(PREFIX)).map((k) => get<Job>(k)))
  const jobs = all.filter(Boolean) as Job[]
  jobs.sort((a, b) => a.createdAt - b.createdAt)
  emit({ jobs })
}

const isNetworkError = (e: unknown) =>
  !navigator.onLine || /No connection|Failed to fetch|NetworkError|Load failed|fetch/i.test(String((e as Error)?.message))

async function persist(job: Job) {
  await set(PREFIX + job.id, job)
}

async function remove(job: Job) {
  await del(PREFIX + job.id)
  if (job.kind === 'photo') await del(BLOB + job.blobKey)
  emit({ jobs: state.jobs.filter((j) => j.id !== job.id) })
}

export async function processQueue() {
  await load()
  if (state.syncing || !navigator.onLine) return
  emit({ syncing: true })
  try {
    for (const job of [...state.jobs]) {
      if (job.error) continue // needs attention; skip
      try {
        if (job.kind === 'photo') {
          const blob = await get<Blob>(BLOB + job.blobKey)
          if (!blob) { await remove(job); continue }
          await uploadPhoto(job.orderId, job.stage, blob, job.path)
        } else {
          await rpc(job.fn, job.args)
        }
        await remove(job)
      } catch (e) {
        if (isNetworkError(e)) break // pause until we are back online
        job.error = (e as Error).message
        await persist(job)
        emit({ jobs: [...state.jobs] })
      }
    }
  } finally {
    emit({ syncing: false })
    void qcRef?.invalidateQueries()
  }
}

export function startQueue(qc: QueryClient) {
  qcRef = qc
  void load().then(processQueue)
  const kick = () => void processQueue()
  window.addEventListener('online', kick)
  document.addEventListener('visibilitychange', kick)
  timer = setInterval(kick, 20_000)
  return () => {
    window.removeEventListener('online', kick)
    document.removeEventListener('visibilitychange', kick)
    clearInterval(timer)
  }
}

export interface ActionInput {
  orderId: string
  label: string
  photos?: { stage: PhotoStage; file: File }[]
  fn: string
  args: Record<string, unknown>
}

/** Save an action (and its photos) durably, then try to send it straight away. */
export async function submitAction(a: ActionInput) {
  await load()
  const now = Date.now()
  let n = 0
  for (const p of a.photos ?? []) {
    const blob = await compressPhoto(p.file)
    const id = crypto.randomUUID()
    await set(BLOB + id, blob)
    const job: Job = {
      kind: 'photo', id, orderId: a.orderId, stage: p.stage, path: newPhotoPath(a.orderId, p.stage),
      blobKey: id, label: `Photo for ${a.label}`, createdAt: now + n++,
    }
    await persist(job)
    emit({ jobs: [...state.jobs, job] })
  }
  const id = crypto.randomUUID()
  const job: Job = { kind: 'rpc', id, fn: a.fn, args: a.args, orderId: a.orderId, label: a.label, createdAt: now + n }
  await persist(job)
  emit({ jobs: [...state.jobs, job] })
  void processQueue()
}

export async function retryFailed() {
  for (const j of state.jobs) {
    if (j.error) {
      j.error = undefined
      await persist(j)
    }
  }
  emit({ jobs: [...state.jobs] })
  void processQueue()
}

export async function discardJob(id: string) {
  const j = state.jobs.find((x) => x.id === id)
  if (j) await remove(j)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const snapshot = () => state

export function useQueue() {
  const s = useSyncExternalStore(subscribe, snapshot)
  const pending = s.jobs.filter((j) => !j.error)
  const failed = s.jobs.filter((j) => j.error)
  return {
    pendingCount: pending.length,
    failed,
    syncing: s.syncing,
    /** Orders with something waiting to sync. */
    pendingOrders: new Set(pending.map((j) => j.orderId)),
  }
}
