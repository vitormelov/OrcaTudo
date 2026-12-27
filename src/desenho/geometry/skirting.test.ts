import { test } from 'node:test'
import assert from 'node:assert/strict'
import { floorSides, sideSkirting, type SkirtingWall } from './skirting.ts'
import type { Vec2 } from '../types/index.ts'

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`)
const total = (s: { from: number; to: number }[]) => s.reduce((t, x) => t + x.to - x.from, 0)
const sala: Vec2[] = [[0, 0], [4, 0], [4, 3], [0, 3]]
const parede = (start: Vec2, end: Vec2, gaps: [number, number][] = []): SkirtingWall => ({ start, end, half: 0.1, gaps })

test('só o lado com parede ganha rodapé', () => {
  const sides = floorSides(sala, [parede([0, 0], [4, 0])])
  assert.deepEqual(sides.map((s) => s.wall), [true, false, false, false])
  near(total(sideSkirting(sides[0], undefined)), 4)
  assert.equal(sideSkirting(sides[1], undefined).length, 0)
})

test('a porta sai do rodapé, mesmo com a parede no sentido contrário', () => {
  const ida = floorSides(sala, [parede([0, 0], [4, 0], [[0.5, 1.3]])])[0]
  assert.deepEqual(ida.spans.map((s) => [s.from, s.to]), [[0, 0.5], [1.3, 4]])
  const volta = floorSides(sala, [parede([4, 0], [0, 0], [[0.5, 1.3]])])[0]
  near(volta.spans[0].to, 2.7)
  near(volta.spans[1].from, 3.5)
})

test('parede em só parte do lado', () => {
  near(total(floorSides(sala, [parede([1, 0], [2.5, 0])])[0].spans), 1.5)
})

test('parede que passa do piso conta só até o canto', () => {
  near(total(floorSides(sala, [parede([-2, 0], [9, 0])])[0].spans), 4)
})

test('parede que só encosta no canto não vale para o lado', () => {
  assert.equal(floorSides(sala, [parede([4, 0], [4, 3])])[0].wall, false)
})

test('piso até a face da parede: o rodapé encosta nela', () => {
  // floor drawn on the wall's inner face: the axis is outside, by its half thickness
  near(floorSides(sala, [parede([0, -0.1], [4, -0.1])])[0].spans[0].inset, 0)
  // floor drawn on the axis: the face is half a wall in
  near(floorSides(sala, [parede([0, 0], [4, 0])])[0].spans[0].inset, 0.1)
})

test('o lado de dentro não depende do sentido em que o piso foi desenhado', () => {
  assert.deepEqual(floorSides(sala, [])[0].inward.map((v) => v + 0), [0, 1])
  const inverso = [...sala].reverse()
  const lado = floorSides(inverso, []).find((s) => s.a[1] === 0 && s.b[1] === 0)!
  assert.deepEqual(lado.inward.map((v) => v + 0), [0, 1])
})

test('marcado à mão: tira de onde há parede e põe onde não há', () => {
  const sides = floorSides(sala, [parede([0, 0], [4, 0])])
  assert.equal(sideSkirting(sides[0], false).length, 0)
  near(total(sideSkirting(sides[1], true)), 3)
})

test('duas paredes no mesmo trecho não dobram o rodapé', () => {
  near(total(floorSides(sala, [parede([0, 0], [3, 0]), parede([2, 0], [4, 0])])[0].spans), 4)
})
