import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { PdfObjects } from './objects'
import { decideScale, readViewports, scaleFromDimensions, writtenScales, type DetectedScale } from './scale'
import { readPage } from './page'
import { OP, type PdfVectors } from './vectors'

export { metersPerPoint, scaleLabel, scaleOf, type DetectedScale } from './scale'
export type { PdfVectors } from './vectors'

/** Longest side of the picture part (photos, logos, scans), in pixels. */
const MAX_PX = 6000

/** Fonts not embedded in the PDF (Arial…) and image decoders, served with the site. */
const ASSETS = import.meta.glob<string>(['/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}', '/node_modules/pdfjs-dist/wasm/*.{wasm,js}'], {
  query: '?url',
  import: 'default',
})
class Assets {
  async fetch({ filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const key = Object.keys(ASSETS).find((k) => k.endsWith(`/${filename}`))
    if (!key) throw new Error(`Arquivo de apoio do PDF não encontrado: ${filename}`)
    return new Uint8Array(await (await fetch(await ASSETS[key]())).arrayBuffer())
  }
}

export interface OpenPdf {
  doc: PDFDocumentProxy
  objects: PdfObjects
}

export async function openPdf(file: File): Promise<OpenPdf> {
  const lib = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  lib.GlobalWorkerOptions.workerSrc = worker.default
  const bytes = new Uint8Array(await file.arrayBuffer())
  const objects = new PdfObjects(bytes.slice())
  const doc = await lib.getDocument({
    data: bytes,
    // Letters come as outlines instead of browser fonts: they are drawn as geometry.
    disableFontFace: true,
    useSystemFonts: false,
    useWorkerFetch: false,
    // Never asked for by address: only has to be set for `Assets` to be used.
    standardFontDataUrl: '/pdf/',
    wasmUrl: '/pdf/',
    BinaryDataFactory: Assets,
  } as unknown as Parameters<typeof lib.getDocument>[0]).promise
  return { doc, objects }
}

export interface PdfPage {
  page: PDFPageProxy
  /** Size of the paper in points (rotation, crop and user unit applied) */
  width: number
  height: number
  /** The drawing's lines, fills and letters; null for a scanned page (only a picture) */
  vectors: PdfVectors | null
  /** The page also has pictures (logo, photo, scan) */
  hasImages: boolean
  scale: DetectedScale | null
}

/** Reads one page (1-based): its geometry and its scale. */
export async function loadPdfPage(pdf: OpenPdf, pageNumber: number): Promise<PdfPage> {
  const page = await pdf.doc.getPage(pageNumber)
  const read = await readPage(pdf.doc, page)
  const { vectors } = read
  const views = page.ref ? await readViewports(pdf.objects, page.ref.num, page.userUnit).catch(() => []) : []
  const written = writtenScales(read.texts)
  const dims = scaleFromDimensions(read.texts, vectors.positions, vectors.kinds, written)
  const drawn = vectors.kinds.length > 0 || vectors.fillIndex.length > 0
  return { page, width: read.width, height: read.height, vectors: drawn ? vectors : null, hasImages: read.hasImages, scale: decideScale(views, dims, written) }
}

/**
 * Picture of the page. With vectors, only its photos and logos, on a transparent background;
 * a scan is the whole page.
 */
export async function renderPictures(p: PdfPage): Promise<Blob> {
  const scale = MAX_PX / Math.max(p.width, p.height)
  const viewport = p.page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')!
  const only = !!p.vectors
  if (!only) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }
  const skip = new Set<number>([OP.showText])
  await p.page.render({
    canvas,
    viewport,
    ...(only
      ? {
          background: 'rgba(0,0,0,0)',
          // Lines and letters are already geometry. Paths that only cut (clip) stay.
          operationsFilter: (i: number, list: { fnArray: number[]; argsArray: unknown[][] }) =>
            !skip.has(list.fnArray[i]) && !(list.fnArray[i] === OP.constructPath && list.argsArray[i]?.[0] !== OP.endPath),
        }
      : {}),
  } as unknown as Parameters<typeof p.page.render>[0]).promise
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar a imagem'))), 'image/png'))
}

/** Pictures (PNG/JPG) come in as they are. */
export async function readImage(file: File): Promise<{ blob: Blob; width: number; height: number }> {
  const url = URL.createObjectURL(file)
  const img = new Image()
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
    img.src = url
  })
  URL.revokeObjectURL(url)
  return { blob: file, width: img.naturalWidth, height: img.naturalHeight }
}
