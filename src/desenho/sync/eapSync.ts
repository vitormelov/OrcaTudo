/*
 * Desenho → EAP do Orça Obra.
 *
 * O desenho sempre gera o orçamento, mas o que o orçamentista mexe à mão vence:
 *  - linha que veio do desenho acompanha o desenho (quantidade atualiza sozinha);
 *  - linha do desenho editada à mão deixa de acompanhar ("editada");
 *  - linha do desenho apagada à mão continua apagada, mesmo se o desenho mudar;
 *  - linha incluída à mão nunca é tocada.
 *
 * Funções puras, sem Firestore e sem React: recebem o orçamento e devolvem o novo.
 */

/** Uma linha que o desenho pede: um serviço num pacote, com a quantidade somada. */
export interface LinhaDesenho {
  /** Código da composição no catálogo da empresa (SEINFRA ou próprio), ex.: "C1802" */
  codigo: string
  /** Pacote da EAP onde a linha entra, ex.: "Canteiro" */
  pacote: string
  quantidade: number
  /** Por que essa quantidade (o "porquê" do desenho) */
  motivo?: string
  /** Nome do serviço no desenho, para as mensagens quando não há composição */
  descricao?: string
  /** Unidade do serviço no desenho */
  unidade?: string
  /** Composição do catálogo escolhida para o serviço (vence o código) */
  composicaoId?: string
  /** Sem composição, mas o de-para aponta esta SEINFRA: dá para importar */
  seinfraParaImportar?: string
}

/** Composição do catálogo da empresa (coleção `composicoes` do Orça Obra). */
export interface ComposicaoCatalogo {
  id: string
  codigo?: string
  nome: string
  unidade: string
  valorTotal?: number
  insumos?: unknown[]
}

/** Linha de composição dentro do orçamento (orcamento.composicoes). */
export interface ComposicaoEap {
  uid: string
  composicaoId: string
  codigo: string
  nome: string
  unidade: string
  quantidade: number
  custoUnitario: number
  custoTotal: number
  insumos: unknown[]
  pacoteId: string
  grupoId: string | null
  subgrupoId: string | null
  ordem: number
  quantidadeFormula?: string | null
  /** Chave da linha do desenho que gerou esta composição */
  origemDesenho?: string
  /** Editada à mão: não acompanha mais o desenho */
  desenhoEditada?: boolean
  motivoDesenho?: string
  [k: string]: unknown
}

export interface PacoteEap {
  /** As linhas da EAP apontam para o pacote por este id */
  id?: string
  uid?: string
  nome: string
  ordem: number
  grupos: unknown[]
  [k: string]: unknown
}

/** O que o orçamento lembra de cada linha que o desenho já gerou. */
export interface VinculoDesenho {
  /** ligada: acompanha · editada: mexida à mão · removida: apagada à mão */
  status: 'ligada' | 'editada' | 'removida'
  /** Quantidade que o desenho escreveu da última vez (para notar edição à mão) */
  quantidadeGerada: number
  composicaoId: string
}

export interface OrcamentoEap {
  pacotes?: PacoteEap[]
  composicoes?: ComposicaoEap[]
  desenhoVinculos?: Record<string, VinculoDesenho>
  [k: string]: unknown
}

/**
 * Algo que está no desenho e não está igual na EAP: fica sinalizado para o
 * orçamentista não esquecer.
 */
export interface Pendencia {
  chave: string
  linha: LinhaDesenho
  /**
   * sem_composicao: o código não existe no catálogo da empresa, não entrou na EAP ·
   * removida: apagada à mão da EAP, mas o desenho ainda tem · editada: a quantidade
   * da EAP foi mexida à mão e não bate com o desenho
   */
  tipo: 'sem_composicao' | 'removida' | 'editada'
  /** Quantidade que está na EAP (0 quando não entrou ou foi apagada) */
  quantidadeEap: number
  mensagem: string
}

/** Uma mudança que a aplicação vai fazer na EAP (para o resumo antes de confirmar). */
export interface Mudanca {
  tipo: 'incluida' | 'atualizada' | 'retirada'
  pacote: string
  codigo: string
  nome: string
  unidade: string
  /** Quantidade antes (0 quando é nova) */
  de: number
  /** Quantidade depois (0 quando sai) */
  para: number
}

export interface ResultadoSync {
  orcamento: OrcamentoEap
  mudancas: Mudanca[]
  /** Linhas do desenho sem composição no catálogo da empresa (não entraram) */
  semComposicao: LinhaDesenho[]
  /** Tudo do desenho que não está igual na EAP */
  pendencias: Pendencia[]
  resumo: { incluidas: number; atualizadas: number; retiradas: number; editadas: number; removidasAMao: number }
}

const EPS = 1e-6
const arred = (n: number) => Math.round(n * 1e6) / 1e6

/** Chave estável de uma linha do desenho: o mesmo serviço no mesmo pacote. */
export const chaveDesenho = (codigo: string, pacote: string) => `${codigo.trim().toUpperCase()}|${pacote.trim().toLowerCase()}`

/** Soma as linhas repetidas (o mesmo serviço vindo de vários elementos do desenho). */
export function agruparLinhas(linhas: LinhaDesenho[]): Map<string, LinhaDesenho> {
  const out = new Map<string, LinhaDesenho>()
  for (const l of linhas) {
    if (!(l.quantidade > 0)) continue
    const k = chaveDesenho(l.codigo, l.pacote)
    const prev = out.get(k)
    if (prev) {
      prev.quantidade = arred(prev.quantidade + l.quantidade)
      if (l.motivo) prev.motivo = prev.motivo ? `${prev.motivo}; ${l.motivo}` : l.motivo
    } else out.set(k, { ...l, quantidade: arred(l.quantidade) })
  }
  return out
}

/** A composição de uma linha: pela escolhida (id) e, senão, pelo código. */
function acharNoCatalogo(catalogo: ComposicaoCatalogo[]) {
  const porCodigo = new Map<string, ComposicaoCatalogo>()
  const porId = new Map<string, ComposicaoCatalogo>()
  for (const c of catalogo) {
    porId.set(c.id, c)
    if (c.codigo && !porCodigo.has(c.codigo.trim().toUpperCase())) porCodigo.set(c.codigo.trim().toUpperCase(), c)
  }
  return (l: LinhaDesenho) => (l.composicaoId && porId.get(l.composicaoId)) || porCodigo.get(l.codigo.trim().toUpperCase())
}

let seq = 0
const novoId = (prefixo: string) => `${prefixo}_${Date.now()}_${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`

/**
 * Aplica o desenho ao orçamento. `catalogo` é o catálogo de composições da empresa;
 * as linhas são achadas pelo código.
 */
export function sincronizarDesenho(orcamento: OrcamentoEap, linhas: LinhaDesenho[], catalogo: ComposicaoCatalogo[]): ResultadoSync {
  const acharCat = acharNoCatalogo(catalogo)

  const pedidas = agruparLinhas(linhas)
  const pacotes = (orcamento.pacotes ?? []).map((p) => ({ ...p }))
  let composicoes = (orcamento.composicoes ?? []).map((c) => ({ ...c }))
  const vinculos: Record<string, VinculoDesenho> = { ...(orcamento.desenhoVinculos ?? {}) }
  const semComposicao: LinhaDesenho[] = []
  const resumo = { incluidas: 0, atualizadas: 0, retiradas: 0, editadas: 0, removidasAMao: 0 }
  const mudancas: Mudanca[] = []
  const idDoPacote = (p: PacoteEap) => p.id ?? p.uid ?? ''
  const nomeDoPacote = (pacoteId: string) => pacotes.find((p) => idDoPacote(p) === pacoteId)?.nome ?? ''

  const linhaDaChave = new Map<string, ComposicaoEap>()
  for (const c of composicoes) if (c.origemDesenho) linhaDaChave.set(c.origemDesenho, c)

  // 1. Olhar o que o orçamentista fez à mão desde a última vez.
  for (const [chave, v] of Object.entries(vinculos)) {
    if (v.status !== 'ligada') continue
    const linha = linhaDaChave.get(chave)
    if (!linha) {
      vinculos[chave] = { ...v, status: 'removida' }
      resumo.removidasAMao++
    } else if (Math.abs((Number(linha.quantidade) || 0) - v.quantidadeGerada) > EPS || linha.composicaoId !== v.composicaoId) {
      vinculos[chave] = { ...v, status: 'editada' }
      linha.desenhoEditada = true
      resumo.editadas++
    }
  }

  // 2. Linhas ligadas que o desenho não pede mais saem do orçamento.
  const sair = new Set<string>()
  for (const [chave, v] of Object.entries(vinculos)) {
    if (v.status === 'ligada' && !pedidas.has(chave)) {
      sair.add(chave)
      delete vinculos[chave]
      resumo.retiradas++
    }
  }
  if (sair.size) {
    for (const c of composicoes) {
      if (c.origemDesenho && sair.has(c.origemDesenho)) {
        mudancas.push({ tipo: 'retirada', pacote: nomeDoPacote(c.pacoteId), codigo: c.codigo, nome: c.nome, unidade: c.unidade, de: Number(c.quantidade) || 0, para: 0 })
      }
    }
    composicoes = composicoes.filter((c) => !(c.origemDesenho && sair.has(c.origemDesenho)))
  }

  // 3. O que o desenho pede: atualizar as ligadas, incluir as novas.
  const pacoteDoNome = (nome: string) => {
    const achado = pacotes.find((p) => p.nome.trim().toLowerCase() === nome.trim().toLowerCase())
    if (achado) return achado
    const id = novoId('pacote')
    const novo: PacoteEap = { id, uid: id, nome, ordem: pacotes.length, grupos: [] }
    pacotes.push(novo)
    return novo
  }

  for (const [chave, pedida] of pedidas) {
    const v = vinculos[chave]
    if (v && v.status !== 'ligada') continue // editada ou removida à mão: o manual vence
    const cat = acharCat(pedida)
    if (!cat) {
      semComposicao.push(pedida)
      continue
    }
    const custoUnitario = Number(cat.valorTotal) || 0
    const existente = composicoes.find((c) => c.origemDesenho === chave)
    if (existente) {
      if (Math.abs(existente.quantidade - pedida.quantidade) > EPS) {
        resumo.atualizadas++
        mudancas.push({
          tipo: 'atualizada', pacote: nomeDoPacote(existente.pacoteId), codigo: existente.codigo, nome: existente.nome,
          unidade: existente.unidade, de: existente.quantidade, para: pedida.quantidade,
        })
      }
      existente.quantidade = pedida.quantidade
      existente.custoTotal = arred(pedida.quantidade * (existente.custoUnitario || 0))
      existente.quantidadeFormula = null
      existente.motivoDesenho = pedida.motivo
    } else {
      const pacote = pacoteDoNome(pedida.pacote)
      const pacoteId = idDoPacote(pacote)
      const irmas = composicoes.filter((c) => c.pacoteId === pacoteId && !c.grupoId && !c.subgrupoId)
      composicoes.push({
        uid: novoId('comp'),
        composicaoId: cat.id,
        codigo: cat.codigo ?? '',
        nome: cat.nome,
        unidade: cat.unidade,
        quantidade: pedida.quantidade,
        custoUnitario,
        custoTotal: arred(pedida.quantidade * custoUnitario),
        insumos: cat.insumos ?? [],
        pacoteId,
        grupoId: null,
        subgrupoId: null,
        ordem: irmas.length,
        origemDesenho: chave,
        motivoDesenho: pedida.motivo,
      })
      resumo.incluidas++
      mudancas.push({ tipo: 'incluida', pacote: pacote.nome, codigo: cat.codigo ?? '', nome: cat.nome, unidade: cat.unidade, de: 0, para: pedida.quantidade })
    }
    vinculos[chave] = { status: 'ligada', quantidadeGerada: pedida.quantidade, composicaoId: cat.id }
  }

  const pendencias = listarPendencias(pedidas, composicoes, vinculos, acharCat)
  return { orcamento: { ...orcamento, pacotes, composicoes, desenhoVinculos: vinculos }, mudancas, semComposicao, pendencias, resumo }
}

const fmt = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })

function listarPendencias(
  pedidas: Map<string, LinhaDesenho>,
  composicoes: ComposicaoEap[],
  vinculos: Record<string, VinculoDesenho>,
  acharCat: (l: LinhaDesenho) => ComposicaoCatalogo | undefined,
): Pendencia[] {
  const out: Pendencia[] = []
  for (const [chave, linha] of pedidas) {
    const cat = acharCat(linha)
    const un = cat?.unidade ?? ''
    const v = vinculos[chave]
    if (!cat && v?.status !== 'editada') {
      out.push({
        chave, linha, tipo: 'sem_composicao', quantidadeEap: 0,
        mensagem: linha.descricao
          ? `${linha.descricao} (${fmt(linha.quantidade)} ${linha.unidade ?? ''}): ${linha.codigo} não está no catálogo de composições da empresa e não entrou na EAP`.replace(' )', ')')
          : `${linha.codigo} (${fmt(linha.quantidade)}) não está no catálogo de composições da empresa e não entrou na EAP`,
      })
    } else if (v?.status === 'removida') {
      out.push({
        chave, linha, tipo: 'removida', quantidadeEap: 0,
        mensagem: `${cat?.nome ?? linha.codigo}: o desenho tem ${fmt(linha.quantidade)} ${un}, mas a linha foi apagada da EAP`,
      })
    } else if (v?.status === 'editada') {
      const naEap = composicoes.find((c) => c.origemDesenho === chave)
      const q = Number(naEap?.quantidade) || 0
      if (Math.abs(q - linha.quantidade) > EPS) {
        out.push({
          chave, linha, tipo: 'editada', quantidadeEap: q,
          mensagem: `${cat?.nome ?? linha.codigo}: o desenho tem ${fmt(linha.quantidade)} ${un}, a EAP tem ${fmt(q)} ${un} (editada à mão)`,
        })
      }
    }
  }
  return out
}
