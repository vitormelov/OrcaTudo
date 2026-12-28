import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existingMode, isExisting, onlyFinishes, setPart, structureExists } from './existing.ts'

const parts = [
  { id: 'base', label: 'Parede', body: true },
  { id: 'a:reboco', label: 'Reboco' },
  { id: 'a:pintura', label: 'Pintura' },
]
const wall = (existing?: string[]) => ({ type: 'wall', props: { existing } })

test('sem marcação, tudo é novo', () => {
  assert.equal(existingMode(wall(), parts), 'tudo')
  assert.equal(structureExists(wall()), false)
})

test('só o acabamento: a parede existe, e acabamento posto depois é novo', () => {
  const el = wall(onlyFinishes(parts))
  assert.equal(existingMode(el, parts), 'acabamento')
  assert.equal(structureExists(el), true)
  assert.equal(isExisting(el, 'b:ceramica'), false)
})

test('peça sem acabamento: existe inteira', () => {
  assert.deepEqual(onlyFinishes([]), ['*'])
  assert.equal(existingMode({ type: 'door', props: { existing: ['*'] } }, []), 'nada')
})

test('marcar parte por parte', () => {
  const el = wall(setPart(wall(['*']), parts, 'a:pintura', false))
  assert.deepEqual(el.props.existing, ['base', 'a:reboco'])
  assert.equal(existingMode(el, parts), 'escolha')
  assert.equal(setPart(wall(['base']), parts, 'base', false), undefined)
})

test('piso: as camadas de baixo são a peça', () => {
  assert.equal(structureExists({ type: 'floor', props: { existing: ['contrapiso'] } }), true)
  assert.equal(structureExists({ type: 'floor', props: { existing: ['rodape'] } }), false)
})
