// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { closureOf, floorOf, shedLayout, shedServices, shedWalls, SHED_FLOORS, SHED_WALLS, wallOf, type ShedSpec } from './shed.ts'
import { MAPA_COMPOSICOES } from '../../sync/mapaComposicoes.ts'

const base: ShedSpec = { length: 6, depth: 4, height: 2.8, use: 'refeitorio', closure: 'fechado', wall: 'compensado', floor: 'contrapiso' }
const qtd = (s: Partial<ShedSpec>, code: string) => shedServices({ ...base, ...s }, 'refeitório').find((x) => x.code === code)?.quantity ?? 0

test('aberto não cobra parede; terra não cobra contrapiso', () => {
  const codes = shedServices({ ...base, closure: 'aberto', floor: 'terra' }, 'x').map((s) => s.code)
  assert.deepEqual(codes, ['03.003.001'])
})

test('meia parede cobra 1,10 m em volta, menos a passagem', () => {
  assert.ok(Math.abs(qtd({ closure: 'meia' }, '01.006.002') - (20 - 0.9) * 1.1) < 1e-9)
})

test('chapa já inclui portas e janelas; bloco desconta e cobra à parte', () => {
  const w = shedWalls(base)
  assert.equal(qtd({}, '01.006.002'), w.gross)
  assert.equal(qtd({}, '01.006.004'), 0)
  assert.ok(Math.abs(qtd({ wall: 'bloco' }, '04.010.001') - (w.gross - w.doorArea - w.windowArea)) < 1e-9)
  assert.equal(qtd({ wall: 'bloco' }, '01.006.004'), 1)
  assert.equal(qtd({ wall: 'bloco', use: 'almoxarifado' }, '01.006.004'), 2)
  assert.equal(qtd({ wall: 'bloco' }, '01.006.005'), w.windowArea)
})

test('cerâmica soma lastro, contrapiso e o piso na mesma área', () => {
  for (const c of ['03.002.001', '08.002.010', '08.001.001']) assert.equal(qtd({ floor: 'ceramica' }, c), 24)
  assert.equal(qtd({ floor: 'brita' }, '03.003.010'), 24)
  assert.equal(qtd({ floor: 'brita' }, '08.002.010'), 0)
})

test('desenho antigo ou valor estranho vira fechado, compensado e contrapiso', () => {
  assert.deepEqual([closureOf(undefined), wallOf('toString'), floorOf(null)], ['fechado', 'compensado', 'contrapiso'])
})

test('janela não encosta na porta, nem no barracão pequeno', () => {
  for (let length = 1; length <= 30; length += 0.5)
    for (const use of ['refeitorio', 'banheiro', 'escritorio', 'almoxarifado', 'cimento'] as const) {
      const l = shedLayout({ ...base, length, use })
      const left = l.door.x - l.door.width / 2
      assert.ok(l.door.x + l.door.width / 2 <= length / 2, `${use} ${length}`)
      for (const x of l.windows) assert.ok(x + 0.55 < left)
      for (const x of l.highWindows) assert.ok(x + 0.3 < left)
      const w = shedWalls({ ...base, length, use })
      assert.ok(w.gross > w.doorArea + w.windowArea)
    }
})

test('todo serviço de parede e piso tem linha no de-para', () => {
  const mapa = new Set(MAPA_COMPOSICOES.map((m) => m.desenho))
  const codes = [...Object.values(SHED_WALLS).map((w) => w.code), ...Object.values(SHED_FLOORS).flatMap((f) => f.services.map((s) => s.code)), '01.006.004', '01.006.005']
  for (const c of codes) assert.ok(mapa.has(c), c)
})
