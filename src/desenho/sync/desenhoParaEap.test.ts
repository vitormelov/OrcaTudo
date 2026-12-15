// Rodar: npm run test:desenho
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linhasParaEap, assinaturaDesenho, type ItemDesenho } from './desenhoParaEap.ts'
import type { ComposicaoCatalogo } from './eapSync.ts'

const item = (code: string, quantity: number, pacote = 'Canteiro'): ItemDesenho => ({
  code, description: `serviço ${code}`, unit: 'm²', quantity, pacote,
})

test('usa a composição SEINFRA do de-para', () => {
  const [l] = linhasParaEap([item('01.003.001', 6)], [])
  assert.equal(l.codigo, 'C1937')
  assert.equal(l.quantidade, 6)
  assert.equal(l.pacote, 'Canteiro')
})

test('aplica o fator quando a unidade muda (lastro em m² → m³)', () => {
  const [l] = linhasParaEap([item('03.002.001', 100, 'Terraplenagem')], [])
  assert.equal(l.codigo, 'C0837')
  assert.ok(Math.abs(l.quantidade - 5) < 1e-9)
})

test('composição da empresa com o código do desenho vence o de-para', () => {
  const cat: ComposicaoCatalogo[] = [{ id: 'x', codigo: '01.003.001', nome: 'PLACA DA EMPRESA', unidade: 'M2' }]
  const [l] = linhasParaEap([item('01.003.001', 6)], cat)
  assert.equal(l.codigo, '01.003.001')
})

test('serviço sem SEINFRA fica com o código do desenho e leva a descrição', () => {
  const [l] = linhasParaEap([item('01.007.002', 3)], [])
  assert.equal(l.codigo, '01.007.002')
  assert.equal(l.descricao, 'serviço 01.007.002')
})

test('ignora quantidade zero; a assinatura soma e ignora a ordem', () => {
  assert.equal(linhasParaEap([item('01.003.001', 0)], []).length, 0)
  const a = assinaturaDesenho([item('01.003.001', 1), item('01.003.001', 2), item('01.001.001', 5)])
  const b = assinaturaDesenho([item('01.001.001', 5), item('01.003.001', 3)])
  assert.equal(a, b)
})
