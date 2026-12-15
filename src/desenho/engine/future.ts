/**
 * Future extension slots — registered here when implemented.
 * Do not wire into the core engine yet.
 *
 * Planned modules:
 * - pillar, beam, stair, roof, terrain, slab
 * - MEP (plumbing, electrical, HVAC)
 * - furniture
 * - dimensions / sections / elevations
 *
 * Planned services:
 * - export IFC / DXF
 * - import DWG / DXF / PDF
 * - AI plan recognition pipeline
 */
export const FUTURE_EXTENSIONS = {
  elements: [
    'pillar',
    'beam',
    'stair',
    'roof',
    'terrain',
    'mep',
    'furniture',
  ] as const,
  io: ['ifc', 'dxf', 'dwg', 'pdf'] as const,
  ai: ['planRecognition'] as const,
}
