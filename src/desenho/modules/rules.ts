/**
 * Budget rules: services the model implies even though nobody drew them.
 * Each rule explains itself (`why`, and a `reason` on every line) so the budget reads
 * like an engineer talking: "limpeza porque você delimitou o terreno", etc.
 *
 * To add a rule: write a BudgetRule below and add it to RULES. Lines tied to an element
 * (pass the element to `line`) also show up in that element's Custo tab.
 */
import { registry } from '@/engine/registry'
import { structureExists } from '@/engine/existing'
import { because, lineFromCatalog } from '@/engine/quantify'
import type { BudgetRule, ModelCheck, QuantifyContext } from '@/engine/types'
import type { ElementRecord, Level, ModelAlert, QuantityLineItem, Vec2 } from '@/types'
import { distance2, pointInPolygon, polygonArea } from '@/geometry/polygon'
import { getWallProps } from '@/geometry/wall'
import { getFloorProps } from '@/modules/floor'
import { getOpeningProps } from '@/modules/door'
import { footingFootprint, footingMeasures } from '@/modules/structure/footing'
import { getPileProps, pileHost, pileMeasures, pileOffset } from '@/modules/structure/pile'
import { insideBy } from '@/modules/structure/footingGeometry'
import { getColumnProps } from '@/modules/structure/column'
import { slabMeasures } from '@/modules/structure/slab'
import { CODES } from '@/modules/structure/common'
import { getSiteProps, siteMeasures } from '@/modules/site'
import { getLocacaoProps } from '@/modules/site/canteiro'
import { formatNumber } from '@/utils/format'

const f = (n: number, digits = 2) => formatNumber(n, digits)

/** Swell factor: excavated soil takes ~30% more volume once loose (empolamento) */
const SWELL = 1.3
/** Bearing length of a lintel on each side of the opening, m */
const LINTEL_BEARING = 0.3
/** How close a column must be to a footing to count as sitting on it, m */
const SUPPORT_TOLERANCE = 0.4

function groundLevel(levels: Level[]): Level | undefined {
  return levels.find((l) => l.index === 0) ?? levels[0]
}

function isOnGround(el: ElementRecord, ctx: QuantifyContext) {
  return el.placement.levelId === groundLevel(ctx.levels)?.id
}

function ofType(ctx: QuantifyContext, type: string) {
  return ctx.elements.filter((e) => e.type === type)
}

/** The ones to be built: what is already there asks for no service. */
function toBuild(ctx: QuantifyContext, type: string) {
  return ofType(ctx, type).filter((e) => !structureExists(e))
}

function line(
  ctx: QuantifyContext,
  code: string,
  quantity: number,
  category: string,
  reason: string,
  el?: ElementRecord,
): QuantityLineItem[] {
  const l = because(lineFromCatalog(ctx.catalog, code, quantity, category, el?.id, el?.type), reason)
  return l ? [l] : []
}

/** A slab on the ground level drawn as "piso" rests on the soil; every other slab is suspended. */
function slabOnSoil(el: ElementRecord, ctx: QuantifyContext) {
  return slabMeasures(el).mode === 'piso' && isOnGround(el, ctx)
}

/** Footprint of the building on the ground: drawn floors, or the box around foundations/walls. */
function groundFootprint(ctx: QuantifyContext): number {
  const ground = ctx.elements.filter((e) => isOnGround(e, ctx) && !structureExists(e))
  const floors = ground.filter((e) => e.type === 'floor')
  if (floors.length > 0) return floors.reduce((a, e) => a + polygonArea(getFloorProps(e).vertices), 0)
  const pts: Vec2[] = []
  for (const e of ground) {
    if (e.type === 'wall') pts.push(getWallProps(e).start, getWallProps(e).end)
    if (e.type === 'footing' || e.type === 'column') pts.push(e.props.position as Vec2)
  }
  if (pts.length < 2) return 0
  const xs = pts.map((p) => p[0])
  const zs = pts.map((p) => p[1])
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs))
}

// ——— Terreno e canteiro ———

const limpezaTerreno: BudgetRule = {
  id: 'limpeza_terreno',
  title: 'Limpeza do terreno',
  why: 'Antes de marcar a obra é preciso tirar mato, entulho e a camada vegetal do lote.',
  trigger: 'Aparece quando você delimita o terreno (dá para desligar no próprio terreno).',
  pkg: 'terreno',
  apply: (ctx) =>
    toBuild(ctx, 'site').flatMap((s) => {
      const m = siteMeasures(s, ctx.elements)
      return m.limpezaMecanica ? line(ctx, '01.001.001', m.area, 'preliminares', `${f(m.area)} m² de terreno a limpar com trator`, s) : []
    }),
}

const raspagemTerreno: BudgetRule = {
  id: 'raspagem_terreno',
  title: 'Raspagem e limpeza manual',
  why: 'Onde a máquina não entra ou para o acabamento da limpeza: raspar a camada superficial e juntar o entulho à mão.',
  trigger: 'Aparece quando você marca "Raspagem e limpeza manual" no terreno.',
  pkg: 'terreno',
  apply: (ctx) =>
    toBuild(ctx, 'site').flatMap((s) => {
      const m = siteMeasures(s, ctx.elements)
      return m.raspagem ? line(ctx, '01.001.002', m.area, 'preliminares', `${f(m.area)} m² de terreno a raspar e limpar`, s) : []
    }),
}

const placaObra: BudgetRule = {
  id: 'placa_obra',
  title: 'Placa de obra',
  why: 'Obra com responsável técnico precisa expor a placa com os dados do projeto e da ART.',
  trigger: 'Aparece quando você delimita o terreno.',
  pkg: 'terreno',
  apply: (ctx) => {
    const site = toBuild(ctx, 'site')[0]
    return site ? line(ctx, '01.003.001', 6, 'preliminares', 'placa de 2,0 × 3,0 m na frente do lote', site) : []
  },
}

const ligacoesProvisorias: BudgetRule = {
  id: 'ligacoes_provisorias',
  title: 'Água e energia provisórias',
  why: 'A obra usa água e energia desde o primeiro dia, antes das ligações definitivas da casa.',
  trigger: 'Aparece quando você delimita o terreno.',
  pkg: 'terreno',
  apply: (ctx) => {
    const site = toBuild(ctx, 'site')[0]
    if (!site) return []
    return [
      ...line(ctx, '01.004.001', 1, 'preliminares', 'padrão de entrada provisório para betoneira e ferramentas', site),
      ...line(ctx, '01.004.010', 1, 'preliminares', 'cavalete com hidrômetro para concreto e argamassa', site),
    ]
  },
}

const locacaoObra: BudgetRule = {
  id: 'locacao_obra',
  title: 'Locação da obra',
  why: 'Antes de escavar, a posição das fundações e paredes é marcada no terreno com um gabarito de madeira.',
  trigger: 'Aparece quando há pisos, paredes ou fundações no térreo, ou quando você desenha a Locação no Canteiro.',
  pkg: 'terreno',
  apply: (ctx) => {
    // A gabarito drawn in the Canteiro wins over the estimate from the building's footprint.
    const drawn = toBuild(ctx, 'locacao')
    if (drawn.length > 0) {
      return drawn.flatMap((l) => {
        const a = getLocacaoProps(l).area
        return line(ctx, '01.005.001', a, 'preliminares', `gabarito desenhado no canteiro: ${f(a)} m²`, l)
      })
    }
    const area = groundFootprint(ctx)
    return area > 0
      ? line(ctx, '01.005.001', area, 'preliminares', `área ocupada pela construção no térreo: ${f(area)} m²`)
      : []
  },
}

// ——— Fundações ———

const escavacaoFundacoes: BudgetRule = {
  id: 'escavacao_fundacoes',
  title: 'Escavação, lastro e reaterro das sapatas',
  why: 'Cada sapata pede uma cava com folga para trabalhar, um lastro de concreto magro no fundo e o reaterro em volta depois de concretar.',
  trigger: 'Aparece quando você desenha sapatas.',
  pkg: 'estrutural',
  apply: (ctx) =>
    toBuild(ctx, 'footing').flatMap((el) => {
      const m = footingMeasures(el, ctx.elements)
      return [
        ...line(
          ctx,
          CODES.excavation,
          m.excavation,
          'fundação',
          `cava de ${f(m.sizeX + 0.4)} × ${f(m.sizeZ + 0.4)} × ${f(m.depth)} m (20cm de folga por lado)`,
          el,
        ),
        ...line(ctx, CODES.leanConcrete, m.leanArea, 'fundação', 'concreto magro de 5cm no fundo da cava', el),
        ...line(ctx, CODES.backfill, m.backfill, 'fundação', 'devolver e compactar a terra em volta da sapata', el),
      ]
    }),
}

const botaFora: BudgetRule = {
  id: 'bota_fora',
  title: 'Bota-fora da terra escavada',
  why: 'A terra que não volta para a cava (o volume ocupado pelas fundações) e a que a hélice tira das estacas precisa ser carregada e levada embora.',
  trigger: 'Aparece quando você desenha sapatas ou blocos.',
  pkg: 'estrutural',
  apply: (ctx) => {
    let leftover = 0
    for (const el of toBuild(ctx, 'footing')) {
      const m = footingMeasures(el, ctx.elements)
      leftover += Math.max(0, m.excavation - m.backfill)
    }
    const pileSoil = toBuild(ctx, 'pile').reduce((a, el) => a + pileMeasures(el).spoil, 0)
    const volume = (leftover + pileSoil) * SWELL
    const parts = [`${f(leftover)} m³ das cavas`]
    if (pileSoil > 0) parts.push(`${f(pileSoil)} m³ das estacas`)
    return line(ctx, CODES.muckAway, volume, 'fundação', `${parts.join(' + ')} × 1,30 de empolamento`)
  },
}

const mobilizacaoEstacas: BudgetRule = {
  id: 'mobilizacao_estacas',
  title: 'Mobilização da perfuratriz',
  why: 'A perfuratriz de hélice contínua vem de caminhão até a obra e volta no fim — paga-se uma vez, não por estaca.',
  trigger: 'Aparece quando você coloca estacas hélice contínua.',
  pkg: 'estrutural',
  apply: (ctx) => {
    const piles = toBuild(ctx, 'pile')
    if (piles.length === 0) return []
    const blocks = new Set(piles.map((p) => p.relations.hostId)).size
    return line(
      ctx,
      '02.004.001',
      1,
      'estaca',
      `uma ida e volta do equipamento para ${piles.length} estaca(s) em ${blocks} bloco(s)`,
    )
  },
}

// ——— Lajes ———

const escoramentoLajes: BudgetRule = {
  id: 'escoramento_lajes',
  title: 'Escoramento das lajes',
  why: 'Laje suspensa precisa de escoras por baixo até o concreto ganhar resistência (cerca de 21 dias).',
  trigger: 'Aparece quando há laje de teto ou laje de piso em pavimento superior.',
  pkg: 'estrutural',
  apply: (ctx) =>
    toBuild(ctx, 'slab')
      .filter((el) => !slabOnSoil(el, ctx))
      .flatMap((el) => {
        const m = slabMeasures(el)
        return line(ctx, CODES.shoring, m.area, 'laje', `${f(m.area)} m² de laje suspensa`, el)
      }),
}

const baseLajeSolo: BudgetRule = {
  id: 'base_laje_solo',
  title: 'Preparo do solo sob laje de piso',
  why: 'Laje apoiada no chão não leva escoras, mas o solo é compactado e recebe brita e lona antes da concretagem.',
  trigger: 'Aparece quando há laje de piso no térreo.',
  pkg: 'estrutural',
  apply: (ctx) =>
    toBuild(ctx, 'slab')
      .filter((el) => slabOnSoil(el, ctx))
      .flatMap((el) => {
        const { area } = slabMeasures(el)
        return [
          ...line(ctx, CODES.soilCompaction, area, 'laje', 'compactar o solo para a laje não trincar', el),
          ...line(ctx, CODES.gravelBed, area, 'laje', 'camada de brita para drenar a umidade', el),
          ...line(ctx, CODES.plasticSheet, area, 'laje', 'lona para o solo não puxar a água do concreto', el),
        ]
      }),
}

// ——— Paredes e esquadrias ———

const vergas: BudgetRule = {
  id: 'vergas',
  title: 'Vergas e contravergas',
  why: 'Toda abertura na alvenaria precisa de verga em cima (e contraverga embaixo das janelas) para não trincar nos cantos.',
  trigger: 'Aparece quando você coloca portas ou janelas.',
  pkg: 'arquitetura',
  apply: (ctx) =>
    ctx.elements
      .filter((e) => (e.type === 'door' || e.type === 'window') && !structureExists(e))
      .flatMap((el) => {
        const { width } = getOpeningProps(el)
        const each = width + 2 * LINTEL_BEARING
        const isWindow = el.type === 'window'
        return line(
          ctx,
          '04.040.001',
          isWindow ? 2 * each : each,
          'parede',
          isWindow
            ? `verga + contraverga de ${f(each)} m (vão de ${f(width)} m + 30cm de apoio de cada lado)`
            : `verga de ${f(each)} m (vão de ${f(width)} m + 30cm de apoio de cada lado)`,
          el,
        )
      }),
}

const peitoris: BudgetRule = {
  id: 'peitoris',
  title: 'Peitoris das janelas',
  why: 'O peitoril de granito protege a base da janela e joga a água da chuva para fora da parede.',
  trigger: 'Aparece quando você coloca janelas.',
  pkg: 'arquitetura',
  apply: (ctx) =>
    toBuild(ctx, 'window').flatMap((el) => {
      const { width } = getOpeningProps(el)
      return line(ctx, '07.020.001', width, 'janela', `peitoril de ${f(width)} m sob a janela`, el)
    }),
}

export const RULES: BudgetRule[] = [
  limpezaTerreno,
  raspagemTerreno,
  placaObra,
  ligacoesProvisorias,
  locacaoObra,
  escavacaoFundacoes,
  botaFora,
  mobilizacaoEstacas,
  escoramentoLajes,
  baseLajeSolo,
  vergas,
  peitoris,
]

// ——— Pendências do modelo ———

const columnsWithoutFooting: ModelCheck = (ctx) => {
  const footings = ofType(ctx, 'footing').filter((e) => isOnGround(e, ctx))
  return toBuild(ctx, 'column')
    .filter((c) => isOnGround(c, ctx))
    .filter((c) => {
      const p = getColumnProps(c).position
      return !footings.some(
        (ft) => ft.props.columnId === c.id || distance2(ft.props.position as Vec2, p) < SUPPORT_TOLERANCE,
      )
    })
    .map((c) => ({
      id: `col-no-footing-${c.id}`,
      severity: 'warn' as const,
      text: `${c.name} está no térreo sem sapata embaixo — a fundação dele não entra no orçamento.`,
      elementId: c.id,
      pkg: 'estrutural' as const,
    }))
}

const footingsWithoutColumn: ModelCheck = (ctx) => {
  const columns = ofType(ctx, 'column').filter((e) => isOnGround(e, ctx))
  return toBuild(ctx, 'footing')
    .filter(
      (ft) =>
        !columns.some(
          (c) => ft.props.columnId === c.id || distance2(getColumnProps(c).position, ft.props.position as Vec2) < SUPPORT_TOLERANCE,
        ),
    )
    .map((ft) => ({
      id: `footing-no-col-${ft.id}`,
      severity: 'info' as const,
      text: `${ft.name} não tem pilar em cima.`,
      elementId: ft.id,
      pkg: 'estrutural' as const,
    }))
}

const slabsWithoutSupport: ModelCheck = (ctx) =>
  toBuild(ctx, 'slab')
    .filter((s) => !slabOnSoil(s, ctx))
    .filter((s) => !ctx.elements.some((e) => (e.type === 'column' || e.type === 'wall') && e.placement.levelId === s.placement.levelId))
    .map((s) => ({
      id: `slab-no-support-${s.id}`,
      severity: 'warn' as const,
      text: `${s.name} é suspensa mas não há pilares nem paredes no pavimento para apoiá-la.`,
      elementId: s.id,
      pkg: 'estrutural' as const,
    }))

const missingSite: ModelCheck = (ctx) => {
  const built = ctx.elements.some((e) => registry.get(e.type)?.package !== 'terreno' && !structureExists(e))
  if (!built || ofType(ctx, 'site').length > 0) return []
  return [
    {
      id: 'no-site',
      severity: 'info',
      text: 'Delimite o terreno (aba Canteiro) para o orçamento incluir limpeza, placa de obra e ligações provisórias.',
      pkg: 'terreno',
    },
  ]
}

const missingFoundations: ModelCheck = (ctx) => {
  const groundBuilt = ctx.elements.some((e) => (e.type === 'wall' || e.type === 'column') && isOnGround(e, ctx) && !structureExists(e))
  if (!groundBuilt || ofType(ctx, 'footing').length > 0) return []
  return [
    {
      id: 'no-foundations',
      severity: 'info',
      text: 'Há construção no térreo mas nenhuma sapata. Desenhe as fundações no pacote Estrutural para incluir escavação, concreto e aço.',
      pkg: 'estrutural',
    },
  ]
}

const outsideSite: ModelCheck = (ctx) => {
  const sites = ofType(ctx, 'site').map((s) => getSiteProps(s).vertices).filter((v) => v.length >= 3)
  if (sites.length === 0) return []
  const inside = (p: Vec2) => sites.some((poly) => pointInPolygon(p, poly))
  const out: ModelAlert[] = []
  for (const e of ctx.elements) {
    if (!isOnGround(e, ctx) || e.type === 'site') continue
    let pts: Vec2[] = []
    if (e.type === 'floor') pts = getFloorProps(e).vertices
    else if (e.type === 'wall') pts = [getWallProps(e).start, getWallProps(e).end]
    else if (e.type === 'footing' || e.type === 'column') pts = [e.props.position as Vec2]
    if (pts.some((p) => !inside(p))) {
      out.push({
        id: `outside-${e.id}`,
        severity: 'warn',
        text: `${e.name} está (em parte) fora do terreno delimitado.`,
        elementId: e.id,
        pkg: registry.get(e.type)?.package,
      })
    }
  }
  return out
}

const pilesOutsideBlock: ModelCheck = (ctx) =>
  ofType(ctx, 'pile').flatMap((pile) => {
    const host = pileHost(pile, ctx.elements)
    if (!host) return []
    const { diameter } = getPileProps(pile)
    if (insideBy(pileOffset(pile, host), footingFootprint(host), diameter / 2)) return []
    return [
      {
        id: `pile-outside-${pile.id}`,
        severity: 'warn' as const,
        text: `Estaca ${pile.name} sai de ${host.name} — ajuste a posição ou use “Ajustar bloco às estacas”.`,
        elementId: pile.id,
        pkg: 'estrutural' as const,
      },
    ]
  })

export const CHECKS: ModelCheck[] = [
  pilesOutsideBlock,
  missingSite,
  missingFoundations,
  columnsWithoutFooting,
  footingsWithoutColumn,
  slabsWithoutSupport,
  outsideSite,
]

export function registerBudgetRules() {
  for (const rule of RULES) registry.registerRule(rule)
  for (const check of CHECKS) registry.registerCheck(check)
}
