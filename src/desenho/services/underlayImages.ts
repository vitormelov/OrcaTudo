import type { PdfVectors } from '@/utils/pdf/vectors'

/**
 * Images of the bases (PDF pages / pictures) live in the browser's IndexedDB, not in the
 * project document: they are megabytes, and the document must stay small to save quickly.
 */
const DB = 'quantifica-underlays'
const STORE = 'images'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

const cache = new Map<string, string>()

export async function saveUnderlayImage(key: string, blob: Blob): Promise<void> {
  const db = await open()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(blob, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  cache.set(key, URL.createObjectURL(blob))
}

/** Object URL of the stored image, or null when it is not on this device. */
export async function loadUnderlayImage(key: string): Promise<string | null> {
  const hit = cache.get(key)
  if (hit) return hit
  const db = await open()
  const blob = await new Promise<Blob | undefined>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result as Blob | undefined)
    req.onerror = () => reject(req.error)
  })
  if (!blob) return null
  const url = URL.createObjectURL(blob)
  cache.set(key, url)
  return url
}

export async function deleteUnderlayData(key: string): Promise<void> {
  const db = await open()
  db.transaction(STORE, 'readwrite').objectStore(STORE).delete(key)
  cache.delete(key)
  vectorCache.delete(key)
}

/** Keeps the lines, fills and letters of a vector base. */
export async function saveUnderlayVectors(key: string, vectors: PdfVectors) {
  const db = await open()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    tx.objectStore(STORE).put(vectors, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  vectorCache.set(key, vectors)
}

const vectorCache = new Map<string, PdfVectors>()

/** Lines already loaded (the layer loads them when the base is shown). */
export function getCachedVectors(key: string) {
  return vectorCache.get(key) ?? null
}

/** Bases saved before the fills existed: [count][x1,y1,x2,y2 floats…][r,g,b bytes…]. */
async function readOld(blob: Blob): Promise<PdfVectors> {
  const buf = await blob.arrayBuffer()
  const n = new Uint32Array(buf, 0, 1)[0]
  return {
    positions: new Float32Array(buf.slice(4, 4 + n * 16)),
    colors: new Uint8Array(buf.slice(4 + n * 16, 4 + n * 16 + n * 3)),
    kinds: new Uint8Array(n),
    fillPositions: new Float32Array(0),
    fillColors: new Uint8Array(0),
    fillIndex: new Uint32Array(0),
    centers: new Float32Array(0),
  }
}

export async function loadUnderlayVectors(key: string): Promise<PdfVectors | null> {
  const hit = vectorCache.get(key)
  if (hit) return hit
  const db = await open()
  const saved = await new Promise<Blob | PdfVectors | undefined>((resolve, reject) => {
    const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    req.onsuccess = () => resolve(req.result as Blob | PdfVectors | undefined)
    req.onerror = () => reject(req.error)
  })
  if (!saved) return null
  const v = saved instanceof Blob ? await readOld(saved) : saved
  vectorCache.set(key, v)
  return v
}
