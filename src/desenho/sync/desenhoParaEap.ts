/*
 * Quantidades do editor → linhas que o desenho pede à EAP.
 *
 * Cada serviço do desenho usa a composição que catalogoEmpresa.ts escolhe
 * (a escolhida pela empresa, a de mesmo código, a SEINFRA do de-para), com o
 * fator de unidade. Sem composição, fica com o código e aparece como pendência.
 *
 * Função pura: sem Firestore e sem React.
 */
import type { LinhaDesenho } from './eapSync.ts'
import { indexarCatalogo, resolverServico, type CatalogoEmpresa, type CatalogoIndexado } from './catalogoEmpresa.ts'

/** O que o editor sabe de cada linha de quantidade (QuantityLineItem + pacote). */
export interface ItemDesenho {
  code: string
  description: string
  unit: string
  quantity: number
  reason?: string
  /** Nome do pacote na EAP: Canteiro, Terraplenagem, Estrutural, Arquitetura, Instalações */
  pacote: string
}

export function linhasParaEap(itens: ItemDesenho[], catalogo: CatalogoEmpresa | CatalogoIndexado): LinhaDesenho[] {
  const idx = 'porCodigo' in catalogo ? catalogo : indexarCatalogo(catalogo)
  const out: LinhaDesenho[] = []
  for (const it of itens) {
    if (!(it.quantity > 0)) continue
    const r = resolverServico(it.code, idx)
    out.push({
      pacote: it.pacote,
      motivo: it.reason,
      descricao: it.description,
      unidade: it.unit,
      codigo: r.composicao ? r.composicao.codigo || r.composicao.id : r.codigo,
      composicaoId: r.composicao?.id,
      quantidade: it.quantity * r.fator,
      seinfraParaImportar: r.seinfraParaImportar,
    })
  }
  return out
}

/** Assinatura do que o desenho pede, para saber se mudou desde a última aplicação. */
export function assinaturaDesenho(itens: ItemDesenho[]): string {
  const soma = new Map<string, number>()
  for (const it of itens) {
    if (!(it.quantity > 0)) continue
    const k = `${it.code}|${it.pacote}`
    soma.set(k, (soma.get(k) ?? 0) + it.quantity)
  }
  return [...soma.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, q]) => `${k}=${Math.round(q * 1e4) / 1e4}`)
    .join(';')
}
