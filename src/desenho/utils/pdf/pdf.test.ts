import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { PdfObjects } from './objects.ts'
import { readPage } from './page.ts'
import { decideScale, dimensionMeters, metersPerPoint, readViewports, scaleFromDimensions, scaleLabel, scaleOf, writtenScales } from './scale.ts'
import { snapToVectors } from './snap.ts'
import { triangulate } from './vectors.ts'

const FONTS = fileURLToPath(new URL('../../../../node_modules/pdfjs-dist/standard_fonts/', import.meta.url)).replace(/\\/g, '/')

/** Hand-written one-page PDF. */
function makePdf(content: string, page = '') {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> ${/MediaBox/.test(page) ? '' : '/MediaBox [0 0 1000 800]'} ${page} >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let out = '%PDF-1.7\n'
  const at: number[] = []
  objects.forEach((o, i) => {
    at.push(out.length)
    out += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((a) => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}`
  return new TextEncoder().encode(`${out}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`)
}

async function read(content: string, page = '') {
  const bytes = makePdf(content, page)
  const objects = new PdfObjects(bytes.slice())
  const doc = await pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: false, standardFontDataUrl: FONTS, verbosity: 0 }).promise
  const p = await doc.getPage(1)
  const r = await readPage(doc as never, p as never)
  const views = await readViewports(objects, p.ref!.num, p.userUnit)
  await doc.loadingTask.destroy()
  const dims = scaleFromDimensions(r.texts, r.vectors.positions, r.vectors.kinds, writtenScales(r.texts))
  return { ...r, views, dims, scale: decideScale(views, dims, writtenScales(r.texts)) }
}
const lengthOf = (p: Float32Array, i = 0) => Math.hypot(p[i * 4 + 2] - p[i * 4], p[i * 4 + 3] - p[i * 4 + 1])
/** Points on paper of `m` meters at 1:n. */
const pt = (m: number, n: number) => (m / n) * (72 / 0.0254)
const close = (a: number, b: number, e = 1e-3) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`)

test('1 m do desenho mede 1 m, em qualquer escala', async () => {
  for (const n of [20, 50, 75, 100, 125, 200]) {
    const r = await read(`100 100 m ${100 + pt(1, n)} 100 l S`)
    close(lengthOf(r.vectors.positions) * metersPerPoint(n), 1, 1e-5)
  }
})

test('página girada, recortada e com unidade própria mantém a medida', async () => {
  const w = pt(5, 50)
  for (const page of ['/Rotate 90', '/Rotate 270', '/CropBox [50 50 900 700]']) {
    const r = await read(`100 100 m ${100 + w} 100 l S`, page)
    close(lengthOf(r.vectors.positions) * metersPerPoint(50), 5, 1e-4)
    assert.ok(r.vectors.positions.every((v) => v >= 0 && v <= 1000), page)
  }
  // UserUnit 2: each unit of the file is 2/72 in of paper.
  const r = await read(`100 100 m ${100 + w / 2} 100 l S`, '/UserUnit 2')
  close(lengthOf(r.vectors.positions) * metersPerPoint(50), 5, 1e-4)
  assert.equal(r.width, 2000)
})

test('transformações encadeadas são aplicadas', async () => {
  const r = await read('q 0.5 0 0 0.5 10 10 cm q 2 0 0 2 0 0 cm 0 0 m 100 0 l S Q 0 0 m 100 0 l S Q')
  close(lengthOf(r.vectors.positions, 0), 100)
  close(lengthOf(r.vectors.positions, 1), 50)
})

test('recorte da vista corta as linhas (caixa e contorno em L)', async () => {
  const box = await read('q 100 100 200 200 re W n 0 150 m 900 150 l S 0 500 m 900 500 l S Q')
  assert.equal(box.vectors.kinds.length, 1)
  close(lengthOf(box.vectors.positions), 200)
  const l = await read('q 100 100 m 300 100 l 300 200 l 200 200 l 200 300 l 100 300 l h W n 0 250 m 900 250 l S 0 150 m 900 150 l S Q')
  close(lengthOf(l.vectors.positions, 0), 100)
  close(lengthOf(l.vectors.positions, 1), 200)
})

test('linha tracejada: traços na tela e a linha inteira para encaixar', async () => {
  const r = await read('[10 10] 0 d 100 100 m 200 100 l S')
  assert.deepEqual([...r.vectors.kinds], [3, 2, 2, 2, 2, 2])
  close(lengthOf(r.vectors.positions, 0), 100)
  const s = snapToVectors(r.vectors, 150, 700.5, 5)!
  assert.equal(s.kind, 'midpoint')
  close(s.x, 150)
})

test('textos viram contornos preenchidos, e não imagem', async () => {
  const r = await read('BT /F1 20 Tf 100 100 Td (Bo) Tj ET')
  assert.ok(r.vectors.fillIndex.length > 60)
  assert.equal(r.hasImages, false)
  assert.equal(r.vectors.kinds.length, 0)
})

test('furos ficam vazios', () => {
  const sq = (a: number, b: number, ccw = true) => (ccw ? [a, a, b, a, b, b, a, b] : [a, a, a, b, b, b, b, a])
  const area = (m: { pts: number[]; index: number[] }) => {
    let t = 0
    for (let i = 0; i < m.index.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [m.pts[m.index[i + k] * 2], m.pts[m.index[i + k] * 2 + 1]])
      t += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
    }
    return t
  }
  close(area(triangulate([sq(0, 10), sq(2, 8, false)], false)), 64)
  close(area(triangulate([sq(0, 10), sq(2, 8)], true)), 64)
  close(area(triangulate([sq(0, 10), sq(2, 8)], false)), 100)
})

test('encaixe: canto, cruzamento, meio, ao longo e centro do círculo', async () => {
  const k = 0.5522847498
  const c = 20
  const circle = `${500 + c} 500 m ${500 + c} ${500 + c * k} ${500 + c * k} ${500 + c} 500 ${500 + c} c ${500 - c * k} ${500 + c} ${500 - c} ${500 + c * k} ${500 - c} 500 c ${500 - c} ${500 - c * k} ${500 - c * k} ${500 - c} 500 ${500 - c} c ${500 + c * k} ${500 - c} ${500 + c} ${500 - c * k} ${500 + c} 500 c h S`
  const { vectors: v } = await read(`100 100 m 300 100 l S 150 50 m 150 200 l S ${circle}`)
  const at = (x: number, y: number) => snapToVectors(v, x, 800 - y, 6)
  assert.equal(at(101, 102)?.kind, 'endpoint')
  const x = at(152, 101)!
  assert.equal(x.kind, 'intersection')
  close(x.x, 150)
  close(x.y, 700)
  assert.equal(at(201, 101)?.kind, 'midpoint')
  assert.equal(at(250, 102)?.kind, 'nearest')
  assert.equal(at(501, 501)?.kind, 'center')
  assert.equal(at(600, 600), null)
})

test('hachura é desenhada, mas não rouba o encaixe da face da parede', async () => {
  let hatch = ''
  for (let i = 0; i < 40; i++) hatch += `${100 + i * 2} 100 m ${106 + i * 2} 106 l S `
  const { vectors: v } = await read(`100 100 m 300 100 l S 100 106 m 300 106 l S ${hatch}`)
  assert.equal(v.kinds.filter((k) => k === 2).length, 40)
  const s = snapToVectors(v, 131, 800 - 100.4, 5)!
  assert.equal(s.kind, 'nearest')
  close(s.y, 700)
  // Stair treads (28 cm at 1:100) keep their snaps.
  const stairs = await read(Array.from({ length: 12 }, (_, i) => `${100 + i * pt(0.28, 100)} 100 m ${100 + i * pt(0.28, 100)} 140 l S`).join(' '))
  assert.ok(stairs.vectors.kinds.every((k) => k === 0))
})

test('na cota, o encaixe é o cruzamento e não a ponta do tique', async () => {
  const { vectors: v } = await read('100 100 m 300 100 l S 97 97 m 103 103 l S 100 90 m 100 130 l S')
  const s = snapToVectors(v, 102, 800 - 101.6, 8)!
  close(s.x, 100)
  close(s.y, 700)
})

/** Horizontal dimensions: text over the middle of its line, with extension lines. */
function dimensions(values: number[], n: number, over = 0, label = (v: number) => v.toFixed(2)) {
  let out = ''
  let y = 60
  for (const v of values) {
    const w = pt(v, n)
    const t = label(v)
    // Helvetica digits are 0.556 em wide, the point 0.278.
    const tw = [...t].reduce((s, ch) => s + (/[.,]/.test(ch) ? 0.278 : 0.556), 0) * 6
    out += `${100 - over} ${y} m ${100 + w + over} ${y} l S 100 ${y - 5} m 100 ${y + 5} l S ${100 + w} ${y - 5} m ${100 + w} ${y + 5} l S BT /F1 6 Tf ${100 + w / 2 - tw / 2} ${y + 2} Td (${t}) Tj ET\n`
    y += 40
  }
  return out
}

test('escala pelas cotas, mesmo com a linha passando do tique', async () => {
  const values = [3.27, 4.15, 1.8, 6.05, 2.37, 5.44, 7.12]
  for (const over of [0, 2.5]) {
    const r = await read(dimensions(values, 75, over))
    assert.equal(r.scale?.source, 'cotas')
    assert.equal(scaleLabel(r.scale!.metersPerPoint), '1:75')
    assert.equal(r.scale!.checked, 7)
  }
  const cm = await read(dimensions(values, 50, 0, (v) => String(Math.round(v * 100))))
  assert.equal(scaleLabel(cm.scale!.metersPerPoint), '1:50')
})

test('prancha impressa ajustada ao papel: vale a medida, não o texto', async () => {
  const r = await read(`${dimensions([3.27, 4.15, 1.8, 6.05, 2.37, 5.44], 97.4)} BT /F1 8 Tf 600 700 Td (ESCALA 1:100) Tj ET`)
  close(scaleOf(r.scale!.metersPerPoint), 97.4, 0.15)
  assert.equal(r.scale!.written, 100)
})

test('escala gravada pelo AutoCAD, com a unidade em branco', async () => {
  const vp = (c: number, box: string) => `<< /Type /Viewport /BBox [${box}] /Measure << /Type /Measure /Subtype /RL /R ( ) /X [<< /U ( ) /C ${c} >>] /D [<< /U ( ) /C 1 >>] /A [<< /U ( ) /C 1 >>] >> >>`
  const r = await read('0 0 m 10 0 l S', `/VP [${vp(0.3528, '0 0 1000 800')} ${vp(0.01764, '10 10 200 200')} ${vp(0.03528, '10 210 900 790')}]`)
  assert.equal(r.scale?.source, 'arquivo')
  assert.equal(r.scale!.metersPerPoint, metersPerPoint(100))
  assert.deepEqual(r.scale!.others, [50])
})

test('sem nenhuma pista não inventa escala', async () => {
  const r = await read('0 0 m 500 0 l S BT /F1 8 Tf 600 700 Td (PLANTA BAIXA) Tj ET')
  assert.equal(r.scale, null)
})

test('textos de cota', () => {
  assert.deepEqual(dimensionMeters('3,60'), [3.6])
  assert.deepEqual(dimensionMeters('10714mm'), [10.714])
  assert.deepEqual(dimensionMeters('12'), [])
  assert.deepEqual(dimensionMeters('PM01'), [])
})

test('coincidências disputadas (listas, tabelas) não viram escala; cm × mm não é disputa', () => {
  const d = (n: number, votes: number) => ({ mpp: metersPerPoint(n), votes, count: votes })
  assert.equal(decideScale([], [d(497, 4), d(1349, 3)], []), null)
  close(scaleOf(decideScale([], [d(50, 5), d(500, 5)], [])!.metersPerPoint), 50)
  close(scaleOf(decideScale([], [d(100, 18), d(20, 12)], [])!.metersPerPoint), 100)
})
