/*
 * Qual composição do catálogo da empresa cada serviço do desenho usa, e quanto custa.
 *
 * Ordem de escolha para um serviço do desenho (ex.: "04.010.010", alvenaria de bloco de concreto):
 *  1. escolhida: a composição que a empresa marcou para esse serviço (desenhoServicos);
 *  2. mesmo código: a empresa tem uma composição com o código do serviço;
 *  3. SEINFRA: a composição do de-para (mapaComposicoes.ts), se a empresa já a tem;
 *  4. sem composição: o serviço fica com o custo de referência (data/custosReferencia.ts,
 *     da SEINFRA quando há) e vira pendência na EAP.
 *     Se o de-para aponta uma SEINFRA, ela pode ser importada com um clique.
 *
 * O custo vem dos insumos da empresa com os preços de hoje: mexeu no insumo,
 * mudou a composição e o desenho.
 *
 * Funções puras: sem Firestore e sem React.
 */
import { mapaDe } from './mapaComposicoes.ts'

export interface InsumoEmpresa {
  id: string
  codigo?: string
  nome: string
  unidade: string
  precoUnitario?: number
  /** "Material", "Mão de Obra", "Equipamento"… */
  categoria?: string
}

/** Serviço do desenho que a empresa ligou a esta composição, com o fator de unidade. */
export interface ServicoLigado {
  codigo: string
  /** Quantas unidades da composição por unidade do desenho (1 quando a unidade é a mesma) */
  fator: number
}

export interface ComposicaoEmpresa {
  id: string
  codigo?: string
  nome: string
  unidade: string
  valorTotal?: number
  insumos?: { insumoId: string; quantidade: number | string }[]
  desenhoServicos?: ServicoLigado[]
  [k: string]: unknown
}

export interface CatalogoEmpresa {
  composicoes: ComposicaoEmpresa[]
  insumos: InsumoEmpresa[]
}

export type OrigemEscolha = 'escolhida' | 'mesmo_codigo' | 'seinfra' | 'sem'

export interface InsumoDaComposicao {
  insumo: InsumoEmpresa
  /** Quantidade do insumo por unidade da composição */
  quantidade: number
}

export interface Resolucao {
  servico: string
  origem: OrigemEscolha
  /** A composição da empresa usada (null quando não há) */
  composicao: ComposicaoEmpresa | null
  /** Código que a EAP vai procurar: o da composição, ou o SEINFRA a importar, ou o do serviço */
  codigo: string
  /** Unidades da composição por unidade do desenho */
  fator: number
  /** Custo de uma unidade da composição, com os preços de hoje (0 sem composição) */
  custoUnitario: number
  /** Quando não há composição mas o de-para aponta uma SEINFRA: dá para importar */
  seinfraParaImportar?: string
}

const norm = (c: string | undefined) => String(c ?? '').trim().toUpperCase()

export function indexarInsumos(insumos: InsumoEmpresa[]): Map<string, InsumoEmpresa> {
  return new Map(insumos.map((i) => [i.id, i]))
}

/** Insumos da composição com o insumo do catálogo (os que sumiram do catálogo ficam de fora). */
export function insumosDaComposicao(comp: ComposicaoEmpresa, porId: Map<string, InsumoEmpresa>): InsumoDaComposicao[] {
  return (comp.insumos ?? []).flatMap((it) => {
    const insumo = porId.get(it.insumoId)
    if (!insumo) return []
    return [{ insumo, quantidade: Number(it.quantidade) || 0 }]
  })
}

/**
 * Custo de uma unidade da composição: soma dos insumos com o preço atual. É a
 * mesma conta do "Atualizar valores" da EAP; sem insumos, fica o valor gravado.
 */
export function custoDaComposicao(comp: ComposicaoEmpresa, porId: Map<string, InsumoEmpresa>): number {
  const total = insumosDaComposicao(comp, porId).reduce((s, r) => s + r.quantidade * (Number(r.insumo.precoUnitario) || 0), 0)
  return total > 0 ? total : Number(comp.valorTotal) || 0
}

/** Índices do catálogo para resolver muitos serviços de uma vez. */
export interface CatalogoIndexado {
  insumosPorId: Map<string, InsumoEmpresa>
  porCodigo: Map<string, ComposicaoEmpresa>
  porId: Map<string, ComposicaoEmpresa>
  /** serviço do desenho → composição escolhida e fator */
  escolhas: Map<string, { composicao: ComposicaoEmpresa; fator: number }>
}

export function indexarCatalogo(cat: CatalogoEmpresa): CatalogoIndexado {
  const porCodigo = new Map<string, ComposicaoEmpresa>()
  const porId = new Map<string, ComposicaoEmpresa>()
  const escolhas = new Map<string, { composicao: ComposicaoEmpresa; fator: number }>()
  for (const c of cat.composicoes) {
    porId.set(c.id, c)
    if (c.codigo && !porCodigo.has(norm(c.codigo))) porCodigo.set(norm(c.codigo), c)
    for (const s of c.desenhoServicos ?? []) {
      if (!s?.codigo) continue
      const fator = Number(s.fator) > 0 ? Number(s.fator) : 1
      escolhas.set(norm(s.codigo), { composicao: c, fator })
    }
  }
  return { insumosPorId: indexarInsumos(cat.insumos), porCodigo, porId, escolhas }
}

export function resolverServico(servico: string, idx: CatalogoIndexado): Resolucao {
  const custo = (c: ComposicaoEmpresa) => custoDaComposicao(c, idx.insumosPorId)

  const escolhida = idx.escolhas.get(norm(servico))
  if (escolhida) {
    const c = escolhida.composicao
    return { servico, origem: 'escolhida', composicao: c, codigo: c.codigo ?? '', fator: escolhida.fator, custoUnitario: custo(c) }
  }
  const mesmo = idx.porCodigo.get(norm(servico))
  if (mesmo) {
    return { servico, origem: 'mesmo_codigo', composicao: mesmo, codigo: mesmo.codigo ?? servico, fator: 1, custoUnitario: custo(mesmo) }
  }
  const m = mapaDe(servico)
  if (m?.seinfra) {
    const fator = m.fator ?? 1
    const c = idx.porCodigo.get(norm(m.seinfra))
    if (c) return { servico, origem: 'seinfra', composicao: c, codigo: c.codigo ?? m.seinfra, fator, custoUnitario: custo(c) }
    return { servico, origem: 'sem', composicao: null, codigo: m.seinfra, fator, custoUnitario: 0, seinfraParaImportar: m.seinfra }
  }
  return { servico, origem: 'sem', composicao: null, codigo: servico, fator: 1, custoUnitario: 0 }
}

/** "Mão de Obra" → mao_de_obra etc., para as cores do editor. */
export function tipoDoInsumo(categoria: string | undefined): 'material' | 'mao_de_obra' | 'equipamento' {
  const c = String(categoria ?? '').toLowerCase()
  if (c.includes('mão') || c.includes('mao') || c.includes('obra')) return 'mao_de_obra'
  if (c.includes('equip')) return 'equipamento'
  return 'material'
}

/**
 * Nova lista de serviços ligados de cada composição depois de escolher
 * `composicaoId` (ou nenhuma, para voltar ao padrão) para o serviço.
 * Devolve só as composições que mudam.
 */
export function trocarEscolha(
  composicoes: ComposicaoEmpresa[],
  servico: string,
  composicaoId: string | null,
  fator: number,
): { id: string; desenhoServicos: ServicoLigado[] }[] {
  const out: { id: string; desenhoServicos: ServicoLigado[] }[] = []
  for (const c of composicoes) {
    const atual = c.desenhoServicos ?? []
    const sem = atual.filter((s) => norm(s.codigo) !== norm(servico))
    const nova = c.id === composicaoId ? [...sem, { codigo: servico, fator: Number(fator) > 0 ? Number(fator) : 1 }] : sem
    const mudou =
      nova.length !== atual.length || nova.some((s, i) => s.codigo !== atual[i]?.codigo || s.fator !== atual[i]?.fator)
    if (mudou) out.push({ id: c.id, desenhoServicos: nova })
  }
  return out
}
