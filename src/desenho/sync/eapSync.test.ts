// Rodar: npm run test:desenho  (node --test, sem dependências)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sincronizarDesenho, chaveDesenho, type ComposicaoCatalogo, type OrcamentoEap } from './eapSync.ts'

const catalogo: ComposicaoCatalogo[] = [
  { id: 'cat_barracao', codigo: 'C0001', nome: 'BARRACÃO DE OBRA', unidade: 'M2', valorTotal: 200, insumos: [] },
  { id: 'cat_tapume', codigo: 'C0002', nome: 'TAPUME', unidade: 'M2', valorTotal: 50, insumos: [] },
  { id: 'cat_outro', codigo: 'C0003', nome: 'OUTRO SERVIÇO', unidade: 'M2', valorTotal: 10, insumos: [] },
]
const vazio = (): OrcamentoEap => ({ pacotes: [], composicoes: [] })
const kBarracao = chaveDesenho('C0001', 'Canteiro')
const linhaDe = (o: OrcamentoEap, chave: string) => o.composicoes!.find((c) => c.origemDesenho === chave)

test('desenho novo cria o pacote e as linhas, somando o mesmo serviço', () => {
  const r = sincronizarDesenho(
    vazio(),
    [
      { codigo: 'C0001', pacote: 'Canteiro', quantidade: 4.4 },
      { codigo: 'C0001', pacote: 'Canteiro', quantidade: 12 },
      { codigo: 'C0002', pacote: 'Canteiro', quantidade: 100 },
    ],
    catalogo,
  )
  assert.equal(r.orcamento.pacotes!.length, 1)
  assert.equal(r.orcamento.pacotes![0].nome, 'Canteiro')
  assert.equal(r.orcamento.composicoes!.length, 2)
  const b = linhaDe(r.orcamento, kBarracao)!
  assert.equal(b.quantidade, 16.4)
  assert.equal(b.custoTotal, 3280)
  assert.equal(b.composicaoId, 'cat_barracao')
  assert.equal(r.resumo.incluidas, 2)
  assert.deepEqual(r.pendencias, [])
})

test('linha ligada acompanha o desenho', () => {
  const a = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 10 }], catalogo).orcamento
  const b = sincronizarDesenho(a, [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 15 }], catalogo)
  assert.equal(linhaDe(b.orcamento, kBarracao)!.quantidade, 15)
  assert.equal(b.resumo.atualizadas, 1)
})

test('linha editada à mão não acompanha mais o desenho e fica pendente', () => {
  const a = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 10 }], catalogo).orcamento
  linhaDe(a, kBarracao)!.quantidade = 12 // o orçamentista mexeu na EAP
  const b = sincronizarDesenho(a, [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 20 }], catalogo)
  const linha = linhaDe(b.orcamento, kBarracao)!
  assert.equal(linha.quantidade, 12)
  assert.equal(linha.desenhoEditada, true)
  assert.equal(b.orcamento.desenhoVinculos![kBarracao].status, 'editada')
  assert.equal(b.pendencias.length, 1)
  assert.equal(b.pendencias[0].tipo, 'editada')
  assert.equal(b.pendencias[0].quantidadeEap, 12)
  assert.match(b.pendencias[0].mensagem, /desenho tem 20 M2, a EAP tem 12 M2/)
})

test('linha editada que volta a bater com o desenho não é pendência', () => {
  const a = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 10 }], catalogo).orcamento
  linhaDe(a, kBarracao)!.quantidade = 12
  const b = sincronizarDesenho(a, [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 12 }], catalogo)
  assert.equal(b.orcamento.desenhoVinculos![kBarracao].status, 'editada')
  assert.deepEqual(b.pendencias, [])
})

test('linha apagada à mão continua apagada e fica pendente', () => {
  const a = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 10 }], catalogo).orcamento
  a.composicoes = [] // o orçamentista apagou da EAP
  const b = sincronizarDesenho(a, [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 30 }], catalogo)
  assert.equal(linhaDe(b.orcamento, kBarracao), undefined)
  assert.equal(b.orcamento.desenhoVinculos![kBarracao].status, 'removida')
  assert.equal(b.resumo.removidasAMao, 1)
  assert.equal(b.pendencias[0].tipo, 'removida')
  assert.match(b.pendencias[0].mensagem, /desenho tem 30 M2, mas a linha foi apagada da EAP/)
})

test('linha incluída à mão nunca é tocada', () => {
  const a = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 10 }], catalogo).orcamento
  a.composicoes!.push({
    uid: 'manual_1', composicaoId: 'cat_outro', codigo: 'C0003', nome: 'OUTRO SERVIÇO', unidade: 'M2',
    quantidade: 7, custoUnitario: 10, custoTotal: 70, insumos: [], pacoteId: a.pacotes![0].id!,
    grupoId: null, subgrupoId: null, ordem: 1,
  })
  const b = sincronizarDesenho(a, [], catalogo)
  assert.equal(b.orcamento.composicoes!.length, 1)
  assert.equal(b.orcamento.composicoes![0].uid, 'manual_1')
  assert.equal(b.orcamento.composicoes![0].quantidade, 7)
})

test('o que sai do desenho sai da EAP (se não foi mexido à mão)', () => {
  const a = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 10 }], catalogo).orcamento
  const b = sincronizarDesenho(a, [], catalogo)
  assert.equal(b.orcamento.composicoes!.length, 0)
  assert.equal(b.resumo.retiradas, 1)
})

test('serviço sem composição no catálogo não entra e fica pendente', () => {
  const r = sincronizarDesenho(vazio(), [{ codigo: 'X9999', pacote: 'Canteiro', quantidade: 3 }], catalogo)
  assert.equal(r.orcamento.composicoes!.length, 0)
  assert.equal(r.semComposicao.length, 1)
  assert.equal(r.pendencias[0].tipo, 'sem_composicao')
  assert.match(r.pendencias[0].mensagem, /X9999 \(3\) não está no catálogo/)
})

test('usa o pacote que já existe na EAP, pelo nome', () => {
  const o: OrcamentoEap = { pacotes: [{ id: 'p1', nome: 'CANTEIRO', ordem: 0, grupos: [] }], composicoes: [] }
  const r = sincronizarDesenho(o, [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 1 }], catalogo)
  assert.equal(r.orcamento.pacotes!.length, 1)
  assert.equal(r.orcamento.composicoes![0].pacoteId, 'p1')
})

test('pacote novo ganha id e as linhas apontam para ele; o resumo lista as mudanças', () => {
  const r = sincronizarDesenho(vazio(), [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 2 }], catalogo)
  const p = r.orcamento.pacotes![0]
  assert.ok(p.id)
  assert.equal(r.orcamento.composicoes![0].pacoteId, p.id)
  assert.deepEqual(r.mudancas.map((m) => [m.tipo, m.pacote, m.de, m.para]), [['incluida', 'Canteiro', 0, 2]])
  const b = sincronizarDesenho(r.orcamento, [{ codigo: 'C0001', pacote: 'Canteiro', quantidade: 5 }], catalogo)
  assert.deepEqual(b.mudancas.map((m) => [m.tipo, m.de, m.para]), [['atualizada', 2, 5]])
  const c = sincronizarDesenho(b.orcamento, [], catalogo)
  assert.deepEqual(c.mudancas.map((m) => [m.tipo, m.pacote, m.de, m.para]), [['retirada', 'Canteiro', 5, 0]])
})

test('pendência sem composição usa o nome do serviço no desenho', () => {
  const r = sincronizarDesenho(vazio(), [{ codigo: '01.007.002', pacote: 'Canteiro', quantidade: 2, descricao: 'Locação de container 40 pés', unidade: 'mês' }], catalogo)
  assert.match(r.pendencias[0].mensagem, /^Locação de container 40 pés \(2 mês\): 01\.007\.002 não está no catálogo/)
})
