import * as THREE from 'three'
import type { Vec2 } from '@/types'

/**
 * Shape for horizontal slabs in XZ world space.
 * ExtrudeGeometry lives in XY; after rotation -90° about X,
 * shape Y maps to world -Z — so we pass -z into the shape.
 */
export function createHorizontalShape(vertices: Vec2[]): THREE.Shape {
  const shape = new THREE.Shape()
  if (vertices.length === 0) return shape
  shape.moveTo(vertices[0][0], -vertices[0][1])
  for (let i = 1; i < vertices.length; i++) {
    shape.lineTo(vertices[i][0], -vertices[i][1])
  }
  shape.closePath()
  return shape
}
