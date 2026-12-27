import type { ModelWorkspaceId } from '@/types'
import { WHEEL_TOOLS } from '@/components/viewport/wheelGeometry'
import { MEP_SYSTEMS, MEP_SYSTEM_IDS, mepPointToolId, mepRunToolId, type MepPointKind, type MepRunKind, type MepSystemId } from '@/data/mepCatalog'

/** Short toolbar names of the installation systems */
const MEP_SHORT: Record<MepSystemId, string> = {
  eletrica: 'Elétrica',
  hidraulica: 'Hidráulica',
  sanitario: 'Sanitário',
  pluvial: 'Pluvial',
  climatizacao: 'Climatiz.',
  cftv: 'CFTV',
  incendio: 'Incêndio',
  som: 'Som',
  dados: 'Dados',
  spda: 'SPDA',
  gas: 'Gás',
  seguranca: 'Segurança',
}

export interface ToolEntry {
  id: string
  label: string
  icon: string
  /** A group: the button opens a menu with these tools */
  children?: ToolEntry[]
}

/** Last tool used inside each group (the group's number key goes back to it). */
const lastInGroup = new Map<string, string>()

export function groupToolId(group: ToolEntry): string {
  const last = lastInGroup.get(group.id)
  return last && group.children?.some((c) => c.id === last) ? last : (group.children?.[0]?.id ?? group.id)
}

export function rememberGroupTool(group: ToolEntry, toolId: string) {
  lastInGroup.set(group.id, toolId)
}

/**
 * Editing tools: a block of its own at the top of the toolbar, the same in every package
 * (and the tool wheel). They have letter shortcuts; the number keys belong to the drawing tools.
 */
export const EDIT_TOOLS = WHEEL_TOOLS

export const EDIT_SHORTCUTS: Record<(typeof EDIT_TOOLS)[number]['id'], string> = {
  select: 'Esc',
  measure: 'M E',
  delete: 'Delete',
  align: 'A A',
  copy: 'C O',
  move: 'M V',
  edit: 'E D',
}

/** Alinhar works on faces: earthworks and installations have none. */
const NO_ALIGN = new Set<ModelWorkspaceId>(['terraplenagem', 'instalacoes'])

export const hasEditTool = (pkg: ModelWorkspaceId, id: string) => id !== 'align' || !NO_ALIGN.has(pkg)

/** Drawing tools per package; the number key shortcut is the 1-based position. */
export const TOOLS_BY_PACKAGE: Record<ModelWorkspaceId, ToolEntry[]> = {
  // One group per system: its runs (drawn segment by segment) and then its points.
  instalacoes: [
    ...MEP_SYSTEM_IDS.map((s) => ({
      id: `group.mep.${s}`,
      label: MEP_SHORT[s],
      icon: `mep-${s}`,
      children: [
        ...(MEP_SYSTEMS[s].runs as MepRunKind[]).map((r) => ({ id: mepRunToolId(s, r.id), label: `${r.label} (trecho a trecho)`, icon: `mep-run-${s}` })),
        ...(MEP_SYSTEMS[s].points as MepPointKind[]).map((p) => ({ id: mepPointToolId(s, p.id), label: p.label, icon: `mep-${s}` })),
      ],
    })),
  ],
  // Everything together: editing tools only (drawing stays in each discipline).
  completo: [],
  terreno: [
    {
      id: 'group.terreno',
      label: 'Terreno',
      icon: 'site',
      children: [
        { id: 'site.rect', label: 'Terreno retangular', icon: 'site' },
        { id: 'site.draw', label: 'Terreno irregular', icon: 'site-poly' },
        { id: 'tree.place', label: 'Árvore (retirar ou manter)', icon: 'tree' },
      ],
    },
    {
      id: 'group.tapume',
      label: 'Tapume',
      icon: 'tapume',
      children: [
        { id: 'tapume.draw', label: 'Tapume (trecho a trecho)', icon: 'tapume' },
        { id: 'tapume.contorno', label: 'Tapume no contorno do terreno', icon: 'tapume-contorno' },
        { id: 'tapume.portao', label: 'Portão (4 m)', icon: 'tapume-portao' },
        { id: 'tapume.porta', label: 'Porta de pedestres (1 m)', icon: 'tapume-porta' },
      ],
    },
    {
      id: 'group.barracoes',
      label: 'Barracões',
      icon: 'facility-escritorio',
      children: [
        { id: 'facility.refeitorio', label: 'Refeitório', icon: 'facility-refeitorio' },
        { id: 'facility.banheiro', label: 'Banheiros', icon: 'facility-banheiro' },
        { id: 'facility.escritorio', label: 'Escritório', icon: 'facility-escritorio' },
        { id: 'facility.almoxarifado', label: 'Almoxarifado', icon: 'facility-almoxarifado' },
        { id: 'facility.cimento', label: 'Depósito de cimento', icon: 'facility-cimento' },
        { id: 'facility.guarita', label: 'Guarita', icon: 'facility-guarita' },
        { id: 'facility.container', label: 'Container', icon: 'facility-container' },
      ],
    },
    {
      id: 'group.centrais',
      label: 'Centrais',
      icon: 'yard-central_concreto',
      children: [
        { id: 'yard.central_concreto', label: 'Central de concreto', icon: 'yard-central_concreto' },
        { id: 'yard.central_forma', label: 'Central de formas', icon: 'yard-central_forma' },
        { id: 'yard.central_armacao', label: 'Central de armação', icon: 'yard-central_armacao' },
        { id: 'yard.baia', label: 'Baia de agregado (brita / areias)', icon: 'yard-baia' },
      ],
    },
    {
      id: 'group.estacionamento',
      label: 'Estacion.',
      icon: 'yard-estacionamento',
      children: [
        { id: 'yard.estacionamento', label: 'Área do estacionamento', icon: 'yard-estacionamento' },
        { id: 'spot.carro', label: 'Vaga de carro', icon: 'spot-carro' },
        { id: 'spot.moto', label: 'Vaga de moto', icon: 'spot-moto' },
        { id: 'spot.bicicleta', label: 'Vaga de bicicleta', icon: 'spot-bicicleta' },
      ],
    },
    {
      id: 'group.arruamento',
      label: 'Arruamento',
      icon: 'road',
      children: [
        { id: 'road.draw', label: 'Arruamento (trecho a trecho)', icon: 'road' },
        { id: 'paving.rect', label: 'Calçada / área de brita retangular', icon: 'paving' },
        { id: 'paving.draw', label: 'Calçada / área de brita irregular', icon: 'paving-poly' },
      ],
    },
    { id: 'locacao.rect', label: 'Locação', icon: 'locacao' },
  ],
  terraplenagem: [
    { id: 'excavation.rect', label: 'Escavação', icon: 'excavation' },
    { id: 'excavation.draw', label: 'Irregular', icon: 'excavation-poly' },
  ],
  arquitetura: [
    { id: 'wall.draw', label: 'Parede', icon: 'wall' },
    { id: 'floor.draw', label: 'Piso', icon: 'floor' },
    { id: 'ceiling.create', label: 'Forro', icon: 'ceiling' },
    { id: 'door.place', label: 'Porta', icon: 'door' },
    { id: 'window.place', label: 'Janela', icon: 'window' },
  ],
  estrutural: [
    { id: 'footing.place', label: 'Sapata', icon: 'footing' },
    { id: 'pile.place', label: 'Estaca', icon: 'pile' },
    { id: 'column.place', label: 'Pilar', icon: 'column' },
    { id: 'beam.draw', label: 'Viga', icon: 'beam' },
    { id: 'slab.draw', label: 'Laje', icon: 'slab' },
  ],
}
