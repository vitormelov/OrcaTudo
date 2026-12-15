// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { custoDaComposicao, indexarCatalogo, indexarInsumos, resolverServico, trocarEscolha, type ComposicaoEmpresa } from './catalogoEmpresa.ts'

const insumos = [
  { id: 'i1', nome: 'PEDREIRO', unidade: 'H', precoUnitario: 30, categoria: 'Mão de Obra' },
  { id: 'i2', nome: 'BLOCO', unidade: 'UN', precoUnitario: 4 },
]
const alv: ComposicaoEmpresa = {
  id: 'c1', codigo: 'C3744', nome: 'ALVENARIA', unidade: 'M2', valorTotal: 80,
  insumos: [{ insumoId: 'i1', quantidade: 0.5 }, { insumoId: 'i2', quantidade: 13 }],
}

test('o custo vem dos preços de hoje dos insumos, não do valor gravado', () => {
  assert.equal(custoDaComposicao(alv, indexarInsumos(insumos)), 0.5 * 30 + 13 * 4)
  const maisCaro = insumos.map((i) => (i.id === 'i2' ? { ...i, precoUnitario: 5 } : i))
  assert.equal(custoDaComposicao(alv, indexarInsumos(maisCaro)), 0.5 * 30 + 13 * 5)
})

test('sem insumos no catálogo, fica o valor gravado', () => {
  assert.equal(custoDaComposicao({ ...alv, insumos: [] }, indexarInsumos(insumos)), 80)
})

test('resolve pelo de-para SEINFRA quando a empresa tem a composição', () => {
  const r = resolverServico('04.010.010', indexarCatalogo({ composicoes: [alv], insumos }))
  assert.equal(r.origem, 'seinfra')
  assert.equal(r.composicao?.id, 'c1')
  assert.equal(r.custoUnitario, 67)
})

test('trocar a escolha tira o serviço da composição antiga e põe na nova', () => {
  const outra: ComposicaoEmpresa = { id: 'c2', codigo: 'PC1', nome: 'OUTRA', unidade: 'M2', desenhoServicos: [{ codigo: '04.010.010', fator: 1 }] }
  const mud = trocarEscolha([alv, outra], '04.010.010', 'c1', 1)
  assert.deepEqual(mud, [
    { id: 'c1', desenhoServicos: [{ codigo: '04.010.010', fator: 1 }] },
    { id: 'c2', desenhoServicos: [] },
  ])
  assert.deepEqual(trocarEscolha([alv, outra], '04.010.010', null, 1), [{ id: 'c2', desenhoServicos: [] }])
})
