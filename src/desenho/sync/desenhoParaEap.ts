/*
 * Quantidades do editor → linhas que o desenho pede à EAP.
 *
 * Cada serviço do desenho vira a composição certa do catálogo da empresa:
 *  1. se a empresa tem uma composição com o mesmo código do desenho, é ela
 *     (é assim que se cadastra uma composição própria para o desenho);
 *  2. senão, a composição SEINFRA do de-para (mapaComposicoes.ts), com o fator
 *     de unidade quando a unidade muda;
 *  3. senão, fica com o código do desenho e aparece como pendência.
 *
 * Função pura: sem Firestore e sem React.
 */
import type { ComposicaoCatalogo, LinhaDesenho } from './eapSync.ts'
import { mapaDe } from './mapaComposicoes.ts'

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

const norm = (c: string) => c.trim().toUpperCase()

export function linhasParaEap(itens: ItemDesenho[], catalogo: ComposicaoCatalogo[]): LinhaDesenho[] {
  const daEmpresa = new Set(catalogo.filter((c) => c.codigo).map((c) => norm(c.codigo!)))
  const out: LinhaDesenho[] = []
  for (const it of itens) {
    if (!(it.quantity > 0)) continue
    const base = { pacote: it.pacote, motivo: it.reason, descricao: it.description, unidade: it.unit }
    if (daEmpresa.has(norm(it.code))) {
      out.push({ ...base, codigo: it.code, quantidade: it.quantity })
      continue
    }
    const m = mapaDe(it.code)
    if (m?.seinfra) {
      out.push({ ...base, codigo: m.seinfra, quantidade: it.quantity * (m.fator ?? 1) })
      continue
    }
    out.push({ ...base, codigo: it.code, quantidade: it.quantity })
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
