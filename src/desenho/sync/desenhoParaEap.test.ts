// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linhasParaEap, assinaturaDesenho, type ItemDesenho } from './desenhoParaEap.ts'
import type { CatalogoEmpresa, ComposicaoEmpresa } from './catalogoEmpresa.ts'

const vazio: CatalogoEmpresa = { composicoes: [], insumos: [] }
const cat = (composicoes: ComposicaoEmpresa[]): CatalogoEmpresa => ({ composicoes, insumos: [] })

const item = (code: string, quantity: number, pacote = 'Canteiro'): ItemDesenho => ({
  code, description: `serviço ${code}`, unit: 'm²', quantity, pacote,
})

test('usa a composição SEINFRA do de-para', () => {
  const [l] = linhasParaEap([item('01.003.001', 6)], vazio)
  assert.equal(l.codigo, 'C1937')
  assert.equal(l.quantidade, 6)
  assert.equal(l.pacote, 'Canteiro')
})

test('aplica o fator quando a unidade muda (lastro em m² → m³)', () => {
  const [l] = linhasParaEap([item('03.002.001', 100, 'Terraplenagem')], vazio)
  assert.equal(l.codigo, 'C0837')
  assert.ok(Math.abs(l.quantidade - 5) < 1e-9)
})

test('composição da empresa com o código do desenho vence o de-para', () => {
  const c = cat([{ id: 'x', codigo: '01.003.001', nome: 'PLACA DA EMPRESA', unidade: 'M2' }])
  const [l] = linhasParaEap([item('01.003.001', 6)], c)
  assert.equal(l.codigo, '01.003.001')
  assert.equal(l.composicaoId, 'x')
})

test('serviço sem SEINFRA fica com o código do desenho e leva a descrição', () => {
  const [l] = linhasParaEap([item('01.007.002', 3)], vazio)
  assert.equal(l.codigo, '01.007.002')
  assert.equal(l.descricao, 'serviço 01.007.002')
})

test('ignora quantidade zero; a assinatura soma e ignora a ordem', () => {
  assert.equal(linhasParaEap([item('01.003.001', 0)], vazio).length, 0)
  const a = assinaturaDesenho([item('01.003.001', 1), item('01.003.001', 2), item('01.001.001', 5)])
  const b = assinaturaDesenho([item('01.001.001', 5), item('01.003.001', 3)])
  assert.equal(a, b)
})

test('composição escolhida pela empresa vence tudo e usa o fator dela', () => {
  const c = cat([
    { id: 'seinfra', codigo: 'C3744', nome: 'ALVENARIA SEINFRA', unidade: 'M2' },
    { id: 'minha', codigo: 'PC0099', nome: 'ALVENARIA DA EMPRESA', unidade: 'M2', desenhoServicos: [{ codigo: '04.010.010', fator: 1.1 }] },
  ])
  const [l] = linhasParaEap([item('04.010.010', 10, 'Arquitetura')], c)
  assert.equal(l.codigo, 'PC0099')
  assert.equal(l.composicaoId, 'minha')
  assert.ok(Math.abs(l.quantidade - 11) < 1e-9)
})

test('sem a SEINFRA no catálogo, a linha diz qual importar', () => {
  const [l] = linhasParaEap([item('04.010.010', 10, 'Arquitetura')], vazio)
  assert.equal(l.codigo, 'C3744')
  assert.equal(l.seinfraParaImportar, 'C3744')
  assert.equal(l.composicaoId, undefined)
})
