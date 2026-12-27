// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OUTER, sliceAt, wheelCenter, WHEEL_TOOLS } from './wheelGeometry.ts'

const n = WHEEL_TOOLS.length
const at = (deg: number, r = 80) => sliceAt(Math.sin((deg * Math.PI) / 180) * r, -Math.cos((deg * Math.PI) / 180) * r, n)

test('as opções ficam em volta, no sentido horário a partir de cima', () => {
  const passo = 360 / n
  assert.deepEqual(WHEEL_TOOLS.map((_, i) => at(i * passo)), WHEEL_TOOLS.map((_, i) => i))
  assert.equal(at(-passo / 2 + 1), 0)
  assert.equal(at(passo / 2 - 1), 0)
  assert.equal(at(passo / 2 + 1), 1)
})

test('no meio não escolhe nada; longe da roda continua valendo a direção', () => {
  assert.equal(at(90, 10), null)
  assert.equal(at(180, 900), at(180))
})

test('perto da borda a roda inteira fica na tela', () => {
  const c = wheelCenter(2, 795, 1200, 800)
  assert.ok(c.x >= OUTER && c.y <= 800 - OUTER)
  assert.deepEqual(wheelCenter(600, 400, 1200, 800), { x: 600, y: 400 })
})
