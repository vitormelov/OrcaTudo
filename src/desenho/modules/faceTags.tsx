import { Html } from '@react-three/drei'

/** Small numbered tags on the faces of the selected column / wall (to pick a face's finish). */
export function FaceTags({ faces }: { faces: { label: string; position: [number, number, number] }[] }) {
  return (
    <>
      {faces.map((f) => (
        <Html key={f.label} position={f.position} center zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
          <div className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-accent)] px-1 text-[11px] font-bold text-white shadow">
            {f.label}
          </div>
        </Html>
      ))}
    </>
  )
}
