// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OUTER, sliceAt, wheelCenter, WHEEL_TOOLS } from './wheelGeometry.ts'

const n = WHEEL_TOOLS.length
const at = (deg: number, r = 80) => sliceAt(Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r, n)

test('as opções ficam em volta, no sentido horário a partir de cima', () => {
  assert.deepEqual([0, 60, 120, 180, 240, 300].map((d) => at(d)), [0, 1, 2, 3, 4, 5])
  assert.equal(at(-29), 0)
  assert.equal(at(29), 0)
  assert.equal(at(31), 1)
})

test('no meio não escolhe nada; longe da roda continua valendo a direção', () => {
  assert.equal(at(90, 10), null)
  assert.equal(at(180, 900), 3)
})

test('perto da borda a roda inteira fica na tela', () => {
  const c = wheelCenter(2, 795, 1200, 800)
  assert.ok(c.x >= OUTER && c.y <= 800 - OUTER)
  assert.deepEqual(wheelCenter(600, 400, 1200, 800), { x: 600, y: 400 })
})
