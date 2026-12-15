/*
 * Elements turned with Space go round in quarter turns: each press adds 90°, so four
 * presses bring them back. Stored as the `rotation` prop ('0', '90', '180' or '270').
 */

/** The element's turn, snapped to 0, 90, 180 or 270°. */
export function quarterAngle(rotation: unknown): number {
  const a = Math.round((Number(rotation ?? 0) || 0) / 90) * 90
  return ((a % 360) + 360) % 360
}

/** Lying across (90° or 270°): its length runs along the other axis. */
export const isQuarterTurned = (rotation: unknown) => quarterAngle(rotation) % 180 === 90

/** Yaw for the 3D model; negative so it turns the same way positions do with Space. */
export const quarterYaw = (rotation: unknown) => (-quarterAngle(rotation) * Math.PI) / 180

/** The rotation after one more Space press. */
export const nextQuarter = (rotation: unknown) => String((quarterAngle(rotation) + 90) % 360)
