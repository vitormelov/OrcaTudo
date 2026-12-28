import { test } from 'node:test'
import assert from 'node:assert/strict'
import { areaBetween, clipBox, layoutBands, lengthAt, removeBand, splitBand, TRIMS, type WallBand, clipLayout, finishLimits } from './wallBands.ts'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)
const banheiro: WallBand[] = [
  { top: 1.5, layers: ['reboco', 'ceramica'], color: '#fff', trim: { kind: 'pastilha', color: '#00f' } },
  { top: null, layers: ['reboco', 'textura'], color: '#eee' },
]

test('meia parede: cerâmica até 1,50, pastilha de 10 cm e textura até o teto', () => {
  const { bands, trims } = layoutBands(banheiro, 2.8)
  assert.deepEqual(bands.map((b) => [b.y0, b.y1]), [[0, 1.5], [1.6, 2.8]])
  assert.deepEqual(trims.map((t) => [t.y0, t.y1]), [[1.5, 1.6]])
})

test('faixas e separador somam a parede inteira', () => {
  const { bands, trims } = layoutBands(banheiro, 2.8)
  near([...bands, ...trims].reduce((s, b) => s + b.y1 - b.y0, 0), 2.8)
})

test('parede mais baixa que a faixa: a faixa é cortada e não há separador', () => {
  const { bands, trims } = layoutBands(banheiro, 1.2)
  assert.deepEqual(bands.map((b) => [b.index, b.y0, b.y1]), [[0, 0, 1.2]])
  assert.equal(trims.length, 0)
})

test('a última faixa sempre vai até o topo', () => {
  assert.equal(layoutBands([{ top: 1, layers: [], color: '' }], 3).bands[0].y1, 3)
})

test('uma porta desconta de cada faixa só a parte que a corta', () => {
  const porta = [{ z0: 0, z1: 0.8, y0: 0, y1: 2.1 }]
  near(areaBetween(3, 0, 1.5, porta), 3 * 1.5 - 0.8 * 1.5)
  near(areaBetween(3, 1.6, 2.8, porta), 3 * 1.2 - 0.8 * 0.5)
})

test('janela acima da faixa não desconta dela; o separador para no vão', () => {
  const janela = [{ z0: 0, z1: 1.2, y0: 1.6, y1: 2.2 }]
  near(areaBetween(3, 0, 1.5, janela), 4.5)
  near(lengthAt(3, 1.5 + TRIMS.pastilha.height / 2, janela), 3)
  near(lengthAt(3, 1.8, janela), 1.8)
})

test('recorte de um pedaço da parede', () => {
  const b = { z0: 0, z1: 1, y0: 0, y1: 1 }
  assert.deepEqual(clipBox(b, 0.5, 2), { z0: 0, z1: 1, y0: 0.5, y1: 1 })
  assert.equal(clipBox(b, 1, 2), null)
})

test('dividir e tirar faixas', () => {
  const um: WallBand[] = [{ top: null, layers: ['pintura'], color: '#fff' }]
  const dois = splitBand(um, 0, 2.8)
  assert.deepEqual(dois.map((b) => b.top), [1.4, null])
  assert.deepEqual(removeBand(dois, 1).map((b) => b.top), [null])
  assert.deepEqual(removeBand(banheiro, 0).map((b) => b.layers[1]), ['textura'])
  assert.equal(removeBand(um, 0).length, 1)
})

test('revestimento só até o forro', () => {
  const bands = [
    { top: 1.5, layers: ['ceramica'], color: '#fff', trim: { kind: 'aluminio' as const, color: '#ccc' } },
    { top: null, layers: ['pintura'], color: '#fff' },
  ]
  const [y0, y1] = finishLimits({ a: { from: 0.1, to: 2.1 } }, 'a', 2.5)
  const cut = clipLayout(layoutBands(bands, 2.5), y0, y1)
  assert.deepEqual(cut.bands.map((b) => [b.y0, b.y1]), [[0.1, 1.5], [1.512, 2.1]])
  assert.equal(cut.trims.length, 1)
  assert.deepEqual(finishLimits(undefined, 'b', 2.5), [0, 2.5])
  assert.deepEqual(finishLimits({ b: { to: 9 } }, 'b', 2.5), [0, 2.5])
  assert.equal(clipLayout(layoutBands(bands, 2.5), 0, 1).trims.length, 0)
})
