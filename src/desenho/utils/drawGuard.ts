/** Prevents double-commit when the same click fires twice (or a double-click). */
let lastAcceptedAt = 0
let lastPointKey = ''

export function acceptDrawClick(
  point: [number, number],
  minIntervalMs = 280,
): boolean {
  const now = performance.now()
  const key = `${point[0].toFixed(3)},${point[1].toFixed(3)}`
  if (now - lastAcceptedAt < minIntervalMs) return false
  // Ignore an immediate duplicate at the exact same snap (ghost second event)
  if (key === lastPointKey && now - lastAcceptedAt < 500) return false
  lastAcceptedAt = now
  lastPointKey = key
  return true
}

export function resetDrawGuard() {
  lastAcceptedAt = 0
  lastPointKey = ''
}
