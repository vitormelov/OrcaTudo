/**
 * Minimal reader of raw PDF objects. pdf.js does not expose the measurement dictionaries
 * that CAD programs write into the page (/VP … /Measure), so they are read from the file.
 */
export interface Ref {
  ref: number
}
export type PdfValue = string | number | boolean | null | Ref | PdfValue[] | { [key: string]: PdfValue }
export type PdfDict = { [key: string]: PdfValue }

const isRef = (v: PdfValue | undefined): v is Ref => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as unknown as Ref).ref === 'number'
export const isDict = (v: PdfValue | undefined): v is PdfDict => !!v && typeof v === 'object' && !Array.isArray(v) && !isRef(v)

const SPACE = /[\s\0]/
const DELIM = /[\s\0()<>[\]{}/%]/

function parseString(t: string, i: number): [string, number] {
  let depth = 1
  let out = ''
  for (i++; i < t.length; i++) {
    const c = t[i]
    if (c === '\\') {
      const oct = /^[0-7]{1,3}/.exec(t.slice(i + 1, i + 4))
      if (oct) {
        out += String.fromCharCode(parseInt(oct[0], 8))
        i += oct[0].length
      } else out += { n: '\n', r: '\r', t: '\t' }[t[++i]] ?? t[i]
    } else if (c === '(') {
      depth++
      out += c
    } else if (c === ')') {
      if (!--depth) return [out, i + 1]
      out += c
    } else out += c
  }
  return [out, i]
}
/** Texts in UTF-16 (byte order mark first) come out as plain text. */
const decode = (s: string) => (s.startsWith('\xfe\xff') ? s.slice(2).replace(/([\s\S])([\s\S])/g, (_, a, b) => String.fromCharCode(a.charCodeAt(0) * 256 + b.charCodeAt(0))) : s)

/** Reads one value starting at `i`; returns it and where it ends. */
export function parseValue(t: string, i = 0): [PdfValue, number] {
  for (;;) {
    while (i < t.length && SPACE.test(t[i])) i++
    if (t[i] !== '%') break
    while (i < t.length && t[i] !== '\n' && t[i] !== '\r') i++
  }
  if (i >= t.length) return [null, i]
  const c = t[i]
  if (c === '<' && t[i + 1] === '<') {
    const d: PdfDict = {}
    i += 2
    for (;;) {
      while (i < t.length && SPACE.test(t[i])) i++
      if (i >= t.length) return [d, i]
      if (t[i] === '>') return [d, i + 2]
      const [k, a] = parseValue(t, i)
      const [v, b] = parseValue(t, a)
      if (b <= i) return [d, i + 1]
      if (typeof k === 'string') d[k.slice(1)] = v
      i = b
    }
  }
  if (c === '[') {
    const l: PdfValue[] = []
    i++
    for (;;) {
      while (i < t.length && SPACE.test(t[i])) i++
      if (i >= t.length || t[i] === ']') return [l, i + 1]
      const [v, b] = parseValue(t, i)
      if (b <= i) return [l, i + 1]
      l.push(v)
      i = b
    }
  }
  if (c === '(') {
    const [s, e] = parseString(t, i)
    return [decode(s), e]
  }
  if (c === '<') {
    const e = t.indexOf('>', i)
    if (e < 0) return [null, t.length]
    const hex = t.slice(i + 1, e).replace(/[^0-9a-f]/gi, '')
    return [decode((hex.match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join('')), e + 1]
  }
  if (c === '/') {
    let e = i + 1
    while (e < t.length && !DELIM.test(t[e])) e++
    return [t.slice(i, e), e]
  }
  const ref = /^(\d+)\s+(\d+)\s+R(?![a-zA-Z])/.exec(t.slice(i, i + 32))
  if (ref) return [{ ref: Number(ref[1]) }, i + ref[0].length]
  let e = i
  while (e < t.length && !DELIM.test(t[e])) e++
  if (e === i) return [null, i + 1]
  const w = t.slice(i, e)
  if (w === 'true' || w === 'false') return [w === 'true', e]
  const n = Number(w)
  return [Number.isFinite(n) ? n : null, e]
}

async function inflate(bytes: Uint8Array): Promise<string | null> {
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate'))
    return new TextDecoder('latin1').decode(await new Response(stream).arrayBuffer())
  } catch {
    return null
  }
}

/** Finds objects by number, including the ones packed in compressed object streams. */
export class PdfObjects {
  private latin: string
  private bytes: Uint8Array
  private packed: Map<number, string> | null = null

  constructor(bytes: Uint8Array) {
    this.bytes = bytes
    this.latin = new TextDecoder('latin1').decode(bytes)
  }

  private async unpack() {
    if (this.packed) return this.packed
    const out = new Map<number, string>()
    const re = /\/Type\s*\/ObjStm/g
    let m: RegExpExecArray | null
    while ((m = re.exec(this.latin))) {
      const from = this.latin.lastIndexOf(' obj', m.index)
      const [dict, end] = parseValue(this.latin, from + 4)
      if (from < 0 || !isDict(dict)) continue
      const s = this.latin.indexOf('stream', end - 1)
      if (s < 0) continue
      const start = s + (this.latin[s + 6] === '\r' ? 8 : 7)
      const length = typeof dict.Length === 'number' ? dict.Length : this.latin.indexOf('endstream', start) - start
      const text = dict.Filter ? await inflate(this.bytes.slice(start, start + length)) : this.latin.slice(start, start + length)
      if (!text) continue
      const first = Number(dict.First)
      const head = text.slice(0, first).trim().split(/\s+/).map(Number)
      for (let i = 0; i + 1 < head.length; i += 2)
        // Later streams are later saves of the file: they win.
        out.set(head[i], text.slice(first + head[i + 1], i + 3 < head.length ? first + head[i + 3] : undefined))
    }
    return (this.packed = out)
  }

  async get(num: number): Promise<PdfValue> {
    const re = new RegExp(`(?:^|[^0-9])${num}\\s+\\d+\\s+obj\\b`, 'g')
    let last = -1
    let m: RegExpExecArray | null
    while ((m = re.exec(this.latin))) last = m.index + m[0].length
    if (last >= 0) return parseValue(this.latin, last)[0]
    const text = (await this.unpack()).get(num)
    return text == null ? null : parseValue(text)[0]
  }

  async resolve(v: PdfValue | undefined): Promise<PdfValue> {
    let cur = v ?? null
    for (let i = 0; i < 8 && isRef(cur); i++) cur = await this.get(cur.ref)
    return cur
  }
}
