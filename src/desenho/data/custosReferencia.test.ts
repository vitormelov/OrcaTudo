// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CUSTOS_REFERENCIA, INSUMOS_REFERENCIA } from './custosReferencia.ts'
import { MAPA_COMPOSICOES } from '../sync/mapaComposicoes.ts'

const ler = (p: string) => JSON.parse(readFileSync(new URL(`../../../public/${p}/seinfra.json`, import.meta.url), 'utf8'))
const composicoes = new Map<string, { valorTotal: number }>(ler('composicoes').map((c: { codigo: string }) => [c.codigo, c]))
const insumos = new Map<string, { precoUnitario: number }>(ler('insumos').map((i: { codigo: string }) => [i.codigo, i]))
const preco = new Map(INSUMOS_REFERENCIA.map((i) => [i.code, i.price]))
const custo = (servico: string) => CUSTOS_REFERENCIA[servico].items.reduce((s, i) => s + i.coef * preco.get(i.insumo)!, 0)
const perto = (a: number, b: number, nome: string) => assert.ok(Math.abs(a - b) <= 0.01 + b * 0.001, `${nome}: ${a} × ${b}`)

test('serviço com SEINFRA custa o preço da SEINFRA vezes o fator', () => {
  for (const m of MAPA_COMPOSICOES) {
    if (m.seinfra) perto(custo(m.desenho), composicoes.get(m.seinfra)!.valorTotal * (m.fator ?? 1), m.desenho)
  }
})

test('serviço montado soma os itens da SEINFRA', () => {
  for (const m of MAPA_COMPOSICOES) {
    if (!m.composta) continue
    const soma = m.composta.reduce((s, [c, q]) => s + q * (composicoes.get(c)?.valorTotal ?? insumos.get(c)!.precoUnitario), 0)
    perto(custo(m.desenho), soma, m.desenho)
  }
})

test('só os serviços sem SEINFRA usam insumo do editor', () => {
  for (const [servico, r] of Object.entries(CUSTOS_REFERENCIA)) {
    const doEditor = r.items.some((i) => !/^[A-Z]\d+$/.test(i.insumo))
    assert.equal(doEditor, r.fonte === 'estimativa', servico)
  }
})
