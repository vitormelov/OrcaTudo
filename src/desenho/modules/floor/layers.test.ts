import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addLayer, bareMembrane, FLOOR_LAYERS, moveLayer, normalizeLayers, SKIRTINGS, totalThickness, usualSkirting, withFinish, FLOOR_FINISHES } from './layers.ts'

test('cada camada entra no lugar de costume', () => {
  let l = ['contrapiso', 'ceramica']
  l = addLayer(l, 'mecanica')
  l = addLayer(l, 'manta3')
  l = addLayer(l, 'brita')
  assert.deepEqual(l, ['brita', 'contrapiso', 'manta3', 'mecanica', 'ceramica'])
})

test('o acabamento fica sempre em cima e é um só', () => {
  assert.deepEqual(withFinish(['contrapiso', 'ceramica'], 'porcelanato'), ['contrapiso', 'porcelanato'])
  assert.deepEqual(withFinish(['contrapiso', 'ceramica'], null), ['contrapiso'])
  assert.deepEqual(moveLayer(['contrapiso', 'ceramica'], 0, 1), ['contrapiso', 'ceramica'])
  assert.deepEqual(normalizeLayers(['ceramica', 'xx', 'contrapiso', 'granito']), ['contrapiso', 'ceramica'])
})

test('trocar camadas de lugar', () => {
  assert.deepEqual(moveLayer(['contrapiso', 'manta3', 'ceramica'], 1, -1), ['manta3', 'contrapiso', 'ceramica'])
  assert.deepEqual(moveLayer(['contrapiso', 'manta3'], 0, -1), ['contrapiso', 'manta3'])
})

test('manta asfáltica sem proteção é avisada', () => {
  assert.equal(bareMembrane(['contrapiso', 'manta3', 'ceramica']), true)
  assert.equal(bareMembrane(['contrapiso', 'manta3', 'mecanica', 'ceramica']), false)
  assert.equal(bareMembrane(['contrapiso', 'ceramica']), false)
})

test('espessura é a soma das camadas', () => {
  assert.ok(Math.abs(totalThickness(['contrapiso', 'ceramica']) - 0.042) < 1e-9)
})

test('todo acabamento tem rodapé de costume e os códigos não se repetem', () => {
  for (const f of FLOOR_FINISHES) assert.ok(SKIRTINGS.some((s) => s.id === usualSkirting(f.id)), f.id)
  assert.equal(new Set(FLOOR_LAYERS.map((l) => l.code)).size, FLOOR_LAYERS.length)
})
