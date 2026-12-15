import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

const base = {
  width: 22,
  height: 22,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

export function IconFloor(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 18V8l8-4 8 4v10l-8 4-8-4z" />
      <path d="M4 8l8 4 8-4M12 12v10" />
    </svg>
  )
}

export function IconWall(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4" y="4" width="16" height="16" rx="1.5" />
      <path d="M4 10h16M4 16h16M10 4v16" />
    </svg>
  )
}

export function IconCeiling(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 14h18" />
      <path d="M5 14V9l7-4 7 4v5" />
      <path d="M9 14v4M15 14v4" />
    </svg>
  )
}

export function IconDoor(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M6 20V5.5A1.5 1.5 0 0 1 7.5 4h9A1.5 1.5 0 0 1 18 5.5V20" />
      <path d="M6 20h12" />
      <circle cx="15" cy="12" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconWindow(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4" y="5" width="16" height="14" rx="1.5" />
      <path d="M12 5v14M4 12h16" />
    </svg>
  )
}

export function IconSelect(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 4l5.5 15 2.2-6.3L19 10.5z" />
      <path d="M13 13l5 5" />
    </svg>
  )
}

export function IconRoom(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4" y="4" width="16" height="16" rx="1" />
      <path d="M4 13h7v7M14 4v6h6" />
    </svg>
  )
}

export function IconFooting(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M10 4h4v9h-4z" />
      <path d="M4 13h16v5H4z" />
      <path d="M2 21h20" strokeDasharray="2 2" />
    </svg>
  )
}

export function IconPile(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 5h14v4H5z" />
      <path d="M8 9v11M16 9v11" />
      <path d="M8 20h0M16 20h0" strokeWidth={3} />
    </svg>
  )
}

export function IconColumn(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M9 3h6v18H9z" />
      <path d="M6 3h12M6 21h12" />
    </svg>
  )
}

export function IconBeam(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 9h18v5H3z" />
      <path d="M5 14v6M19 14v6" />
    </svg>
  )
}

export function IconSlab(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 10l9-4 9 4-9 4z" />
      <path d="M3 10v3l9 4 9-4v-3" />
    </svg>
  )
}

export function IconSite(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 6h18v13H3z" strokeDasharray="3 2" />
      <path d="M8 15l3-4 2 2 3-4" />
    </svg>
  )
}

export function IconSitePoly(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 7l7-3 9 4-2 11-12 1z" strokeDasharray="3 2" />
    </svg>
  )
}

export function IconExcavation(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 8h4l2 9h6l2-9h4" />
      <path d="M9 17l1.5-4M12 17v-4M15 17l-1.5-4" strokeDasharray="1.5 1.5" />
    </svg>
  )
}

export function IconExcavationPoly(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 8h4l2 9h6l2-9h4" strokeDasharray="3 2" />
    </svg>
  )
}

function IconBuilding(props: IconProps & { mark: string }) {
  const { mark, ...rest } = props
  return (
    <svg {...base} {...rest}>
      <path d="M3 10l9-5 9 5" />
      <path d="M5 9v10h14V9" />
      <text x="12" y="17" textAnchor="middle" fontSize="7" fontWeight="700" stroke="none" fill="currentColor">
        {mark}
      </text>
    </svg>
  )
}
export const IconRefeitorio = (p: IconProps) => <IconBuilding {...p} mark="R" />
export const IconBanheiro = (p: IconProps) => <IconBuilding {...p} mark="WC" />
export const IconEscritorio = (p: IconProps) => <IconBuilding {...p} mark="E" />
export const IconAlmoxarifado = (p: IconProps) => <IconBuilding {...p} mark="A" />

export function IconContainer(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="2.5" y="7" width="19" height="10" rx="0.5" />
      <path d="M6 9v6M9 9v6M12 9v6M15 9v6M18 9v6" />
    </svg>
  )
}

export function IconCimento(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 10l9-6 9 6v10H3z" />
      <path d="M7 20v-5h10v5M7 17.5h10" />
    </svg>
  )
}

export function IconGuarita(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 7h16M5 7v13h14V7" />
      <path d="M7.5 10h9v4h-9zM12 10v4" />
      <path d="M15 20v-4h2.5v4" />
    </svg>
  )
}

export function IconTapume(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 19V7M9 19V7M15 19V7M21 19V7" />
      <path d="M3 9h18M3 17h18" />
    </svg>
  )
}

export function IconTapumeContorno(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="1" strokeDasharray="2 2" />
      <rect x="6" y="7" width="12" height="10" />
    </svg>
  )
}

export function IconTree(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 21v-7" />
      <path d="M12 3a5 5 0 0 0-4.6 7A4 4 0 0 0 9 17.5h6A4 4 0 0 0 16.6 10 5 5 0 0 0 12 3z" />
      <path d="M8 21h8" />
    </svg>
  )
}

export function IconTapumePortao(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M2 18h3V8H2M22 18h-3V8h3" />
      <rect x="5" y="8" width="7" height="10" />
      <rect x="12" y="8" width="7" height="10" />
      <path d="M5 18l7-10M19 18l-7-10" />
    </svg>
  )
}

export function IconTapumePorta(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M2 19h7V6H2M22 19h-7V6h7" />
      <rect x="9" y="8" width="6" height="11" />
      <path d="M13.5 13.5h.01" />
    </svg>
  )
}

export function IconYardBaia(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 9v10h18V9" />
      <path d="M6 19c1.5-5 4-7 6-7s4.5 2 6 7" />
    </svg>
  )
}

export function IconYardConcreto(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 7h18M5 7v13M19 7v13" />
      <path d="M8.5 11.5l6-2 1.5 5-6 2z" />
      <path d="M10 18l-1 2M14 17l1 3" />
    </svg>
  )
}

export function IconYardForma(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 7h18M5 7v13M19 7v13" />
      <rect x="7" y="14" width="10" height="3" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  )
}

export function IconYardArmacao(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M3 7h18M5 7v13M19 7v13" />
      <path d="M7 12h10M7 15h7v3" />
    </svg>
  )
}

export function IconYardEstacionamento(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 17V7h4a3 3 0 010 6H9" />
    </svg>
  )
}

export function IconSpotCarro(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 16V12l2-5h10l2 5v4z" />
      <path d="M5 12h14" />
      <circle cx="8" cy="16.5" r="1.5" />
      <circle cx="16" cy="16.5" r="1.5" />
    </svg>
  )
}

export function IconSpotMoto(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="6" cy="16" r="3" />
      <circle cx="18" cy="16" r="3" />
      <path d="M6 16l4-6h4l4 6M14 10l-1-3h2" />
    </svg>
  )
}

export function IconSpotBicicleta(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <circle cx="6" cy="16" r="3.5" />
      <circle cx="18" cy="16" r="3.5" />
      <path d="M6 16l4-7h6l2 7M10 9l3 7h-7M15 6h2" />
    </svg>
  )
}

export function IconRoad(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M8 3L4 21M16 3l4 18" />
      <path d="M12 4v3M12 10v3M12 16v3" />
    </svg>
  )
}

export function IconLocacao(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="4" y="6" width="16" height="12" strokeDasharray="3 2" />
      <path d="M4 4v4M20 4v4M4 16v4M20 16v4" />
    </svg>
  )
}

export function IconMeasure(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 7h16v4H4z" />
      <path d="M8 7v4M12 7v2M16 7v4" />
      <path d="M6 15l12 4" />
    </svg>
  )
}

export function IconCopy(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <rect x="8" y="8" width="12" height="12" rx="1.5" />
      <path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" />
    </svg>
  )
}

export function IconMove(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M12 3v18M3 12h18" />
      <path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </svg>
  )
}

export function IconAlign(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 4v16" />
      <path d="M8 7h10v4H8zM8 14h6v4H8z" />
    </svg>
  )
}

export function IconEdit(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16v4z" />
      <path d="M13 7l4 4" />
    </svg>
  )
}

export function IconDelete(props: IconProps) {
  return (
    <svg {...base} {...props}>
      <path d="M5 8h14M10 8V6h4v2M7 8l1 12h8l1-12" />
    </svg>
  )
}

const MAP = {
  floor: IconFloor,
  wall: IconWall,
  ceiling: IconCeiling,
  door: IconDoor,
  window: IconWindow,
  measure: IconMeasure,
  edit: IconEdit,
  delete: IconDelete,
  select: IconSelect,
  room: IconRoom,
  footing: IconFooting,
  column: IconColumn,
  pile: IconPile,
  align: IconAlign,
  copy: IconCopy,
  move: IconMove,
  beam: IconBeam,
  slab: IconSlab,
  site: IconSite,
  'site-poly': IconSitePoly,
  'facility-refeitorio': IconRefeitorio,
  'facility-banheiro': IconBanheiro,
  'facility-escritorio': IconEscritorio,
  'facility-almoxarifado': IconAlmoxarifado,
  'facility-cimento': IconCimento,
  'facility-guarita': IconGuarita,
  'facility-container': IconContainer,
  tapume: IconTapume,
  'tapume-contorno': IconTapumeContorno,
  tree: IconTree,
  'tapume-portao': IconTapumePortao,
  'tapume-porta': IconTapumePorta,
  'yard-baia': IconYardBaia,
  'yard-central_concreto': IconYardConcreto,
  'yard-central_forma': IconYardForma,
  'yard-central_armacao': IconYardArmacao,
  'yard-estacionamento': IconYardEstacionamento,
  'spot-carro': IconSpotCarro,
  'spot-moto': IconSpotMoto,
  'spot-bicicleta': IconSpotBicicleta,
  road: IconRoad,
  locacao: IconLocacao,
  excavation: IconExcavation,
  'excavation-poly': IconExcavationPoly,
} as const

/** Glyphs of the installation systems (points); runs get the pipe icon in the system's colour */
const MEP_GLYPH: Record<string, string> = {
  eletrica: 'M13 3L6 13h5l-1 8 7-10h-5l1-8z',
  hidraulica: 'M12 3s-6 7-6 11a6 6 0 0012 0c0-4-6-11-6-11z',
  sanitario: 'M7 4h10v5a5 5 0 01-10 0V4zM9 14l-1 6h8l-1-6',
  pluvial: 'M7 13a4 4 0 010-8 5 5 0 019.6 1.5A3.5 3.5 0 0117 13H7zM9 16l-1 3M13 16l-1 3M17 16l-1 3',
  climatizacao: 'M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9M10 4l2 2 2-2M10 20l2-2 2 2',
  cftv: 'M3 8h12l4-3v10l-4-3H3V8zM7 12v5M5 17h4',
  incendio: 'M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-3 2-4 2-6 1 1 2 2 2 3 1-2 1-4 1-7z',
  som: 'M4 9h4l5-4v14l-5-4H4V9zM16 9a4 4 0 010 6M18.5 6.5a7.5 7.5 0 010 11',
  dados: 'M12 4v6M5 20v-4h14v4M12 10v6M9 4h6v4H9zM3 20h4M10 20h4M17 20h4',
  spda: 'M12 2v14M9 5l3-3 3 3M8 22l4-6 4 6M6 22h12',
  gas: 'M9 21h6M10 3h4v3h-4zM8 6h8v15H8zM10 10h4',
  seguranca: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6l8-3z',
}
const MEP_COLORS: Record<string, string> = {
  eletrica: '#f59e0b', hidraulica: '#2563eb', sanitario: '#92400e', pluvial: '#0891b2', climatizacao: '#0d9488', cftv: '#4f46e5',
  incendio: '#dc2626', som: '#9333ea', dados: '#16a34a', spda: '#57534e', gas: '#ca8a04', seguranca: '#db2777',
}

function MepIcon({ name }: { name: string }) {
  const run = name.startsWith('mep-run-')
  const sys = name.replace(/^mep-(run-)?/, '')
  const color = MEP_COLORS[sys] ?? 'currentColor'
  return (
    <svg {...base} stroke={color}>
      {run ? (
        <>
          <path d="M3 9h12a3 3 0 013 3v9M3 15h9a0 0 0 010 0v6" />
          <path d="M3 9v6M12 21h6" />
        </>
      ) : (
        <path d={MEP_GLYPH[sys] ?? 'M12 12m-6 0a6 6 0 1012 0a6 6 0 10-12 0'} />
      )}
    </svg>
  )
}

function IconPaving({ poly }: { poly?: boolean }) {
  return (
    <svg {...base}>
      {poly ? <path d="M4 7l7-3 9 4-2 11-12 1z" /> : <rect x="3.5" y="6" width="17" height="12" rx="1" />}
      <path d="M8 10h.01M12 12h.01M16 10h.01M9 15h.01M14 15h.01" strokeWidth={2.4} />
    </svg>
  )
}

export function ToolIcon({ name, className = '' }: { name: string; className?: string }) {
  if (name === 'paving' || name === 'paving-poly') {
    return (
      <span className={`inline-flex h-7 w-7 items-center justify-center ${className}`}>
        <IconPaving poly={name === 'paving-poly'} />
      </span>
    )
  }
  if (name.startsWith('mep-')) {
    return (
      <span className={`inline-flex h-7 w-7 items-center justify-center ${className}`}>
        <MepIcon name={name} />
      </span>
    )
  }
  const Cmp = MAP[name as keyof typeof MAP] ?? IconEdit
  return (
    <span className={`inline-flex h-7 w-7 items-center justify-center ${className}`}>
      <Cmp />
    </span>
  )
}
