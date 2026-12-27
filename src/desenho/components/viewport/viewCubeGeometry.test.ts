import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cellDirection, cubeMatrix, directionName } from './viewCubeGeometry.ts'

test('meio de cada face olha de frente para ela', () => {
  assert.deepEqual(cellDirection('front', 0, 0), [0, 0, 1])
  assert.deepEqual(cellDirection('right', 0, 0).map((v) => v + 0), [1, 0, 0])
  assert.deepEqual(cellDirection('top', 0, 0), [0, 1, 0])
})

test('o mesmo canto visto de três faces dá a mesma direção', () => {
  assert.deepEqual(cellDirection('front', 1, -1), [1, 1, 1])
  assert.deepEqual(cellDirection('right', -1, -1), [1, 1, 1])
  assert.deepEqual(cellDirection('top', 1, 1), [1, 1, 1])
})

test('a borda de baixo não leva a câmera para debaixo do chão', () => {
  assert.equal(cellDirection('front', 0, 1)[1], 0)
})

test('nome da posição', () => {
  assert.equal(directionName([0, 0.03, 1]), 'Frente')
  assert.equal(directionName([0, 1, 0.001]), 'Cima')
  assert.equal(directionName([1, 1.1, 1]), 'Frente, direita e cima')
  assert.equal(directionName([-1, 0, -1]), 'Trás e esquerda')
})

test('câmera de frente não gira o cubo', () => {
  assert.equal(cubeMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)')
})
