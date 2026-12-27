// Confere o de-para desenho → SEINFRA, escreve a tabela para revisão e gera os
// custos de referência do desenho (src/desenho/data/custosReferencia.ts).
//   npm run mapa:desenho
// Falha (código 1) se algum serviço do desenho ficou sem linha no mapa,
// se o mapa cita código SEINFRA inexistente ou se a unidade não bate e não há fator.
import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const desenho = join(raiz, 'src', 'desenho')

async function carregar(entrada) {
  const r = await build({
    entryPoints: [entrada],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    alias: { '@': desenho },
    logLevel: 'error',
  })
  const url = 'data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64')
  return import(url)
}

const { COMPOSICOES, INSUMOS } = await carregar(join(desenho, 'data', 'costCatalog.ts'))
const { MAPA_COMPOSICOES, INSUMO_SEINFRA } = await carregar(join(desenho, 'sync', 'mapaComposicoes.ts'))
const seinfra = JSON.parse(readFileSync(join(raiz, 'public', 'composicoes', 'seinfra.json'), 'utf8'))
const porSeinfra = new Map(seinfra.map((s) => [s.codigo, s]))
const insumosSeinfra = JSON.parse(readFileSync(join(raiz, 'public', 'insumos', 'seinfra.json'), 'utf8'))
const porInsumo = new Map(insumosSeinfra.map((i) => [i.codigo, i]))
const doEditor = new Map(INSUMOS.map((i) => [i.code, i]))

const unidade = (u) =>
  String(u).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s/g, '')
    .replace('²', '2').replace('³', '3')
    .replace(/^pt$/, 'un') // "ponto" é contado por unidade

const servicos = new Map()
for (const c of COMPOSICOES) if (!servicos.has(c.code)) servicos.set(c.code, c)

const problemas = []
const noMapa = new Set()
for (const m of MAPA_COMPOSICOES) {
  if (noMapa.has(m.desenho)) problemas.push(`${m.desenho} aparece duas vezes no mapa`)
  noMapa.add(m.desenho)
  if (!servicos.has(m.desenho)) problemas.push(`${m.desenho} está no mapa mas não existe no desenho`)
  if (m.seinfra) {
    const s = porSeinfra.get(m.seinfra)
    if (!s) problemas.push(`${m.desenho}: ${m.seinfra} não existe na SEINFRA`)
    else if (servicos.has(m.desenho) && !m.fator && unidade(s.unidade) !== unidade(servicos.get(m.desenho).unit))
      problemas.push(`${m.desenho}: unidade ${servicos.get(m.desenho).unit} × ${s.unidade} (${m.seinfra}) sem fator`)
  }
}
for (const code of servicos.keys()) if (!noMapa.has(code)) problemas.push(`${code} não tem linha no mapa`)

// ── Custos de referência: o que o desenho cobra enquanto a empresa não tem a composição ──
const tipo = (categoria) =>
  /m[ãa]o de obra/i.test(categoria ?? '') ? 'mao_de_obra' : /equip/i.test(categoria ?? '') ? 'equipamento' : 'material'
const categoriaDe = new Map(seinfra.flatMap((c) => (c.insumos ?? []).map((i) => [i.codigo, i.categoria])))
const insumosRef = new Map()
const referencia = {}

function usarInsumo(i) {
  if (insumosRef.has(i.codigo)) return
  insumosRef.set(i.codigo, {
    code: i.codigo,
    description: i.nome.replace(/\s+/g, ' ').trim(),
    unit: i.unidade,
    type: i.type ?? tipo(i.categoria ?? categoriaDe.get(i.codigo)),
    price: Math.round(i.precoUnitario * 1e4) / 1e4,
  })
}

/** Insumos de `qtd` unidades de um item SEINFRA: o próprio insumo ou os da composição. */
function abrirItem(codigo, qtd, servico) {
  const comp = porSeinfra.get(codigo)
  if (comp) {
    comp.insumos.forEach(usarInsumo)
    return comp.insumos.map((i) => [i.codigo, i.quantidade * qtd])
  }
  const ins = porInsumo.get(codigo)
  if (!ins) {
    problemas.push(`${servico}: ${codigo} não existe na SEINFRA`)
    return []
  }
  usarInsumo(ins)
  return [[codigo, qtd]]
}

/** Insumos do serviço que não tem nada na SEINFRA: material estimado, mão de obra da SEINFRA. */
function estimar(servico) {
  return servico.items.flatMap(({ insumo, coef }) => {
    if (INSUMO_SEINFRA[insumo]) return abrirItem(INSUMO_SEINFRA[insumo], coef, servico.code)
    const i = doEditor.get(insumo)
    usarInsumo({ codigo: i.code, nome: i.description, unidade: i.unit, precoUnitario: i.price, type: i.type })
    return [[insumo, coef]]
  })
}

const precoRef = (code) =>
  (referencia[code]?.items ?? []).reduce((s, i) => s + i.coef * insumosRef.get(i.insumo).price, 0)

for (const m of MAPA_COMPOSICOES) {
  const d = servicos.get(m.desenho)
  if (!d) continue
  const fonte = m.seinfra ? 'seinfra' : m.composta ? 'insumos_seinfra' : 'estimativa'
  const itens = m.seinfra
    ? abrirItem(m.seinfra, m.fator ?? 1, m.desenho)
    : m.composta
      ? m.composta.flatMap(([codigo, qtd]) => abrirItem(codigo, qtd, m.desenho))
      : estimar(d)
  const soma = new Map()
  for (const [codigo, q] of itens) soma.set(codigo, (soma.get(codigo) ?? 0) + q)
  referencia[m.desenho] = {
    fonte,
    items: [...soma].map(([insumo, q]) => ({ insumo, coef: Math.round(q * 1e6) / 1e6 })),
  }
  if (!(precoRef(m.desenho) > 0)) problemas.push(`${m.desenho} ficou com custo zero`)
}

writeFileSync(
  join(desenho, 'data', 'custosReferencia.ts'),
  `// GERADO por "npm run mapa:desenho". Não edite: mude sync/mapaComposicoes.ts e rode de novo.
// Preços da SEINFRA 028 (public/composicoes e public/insumos).
import type { Insumo } from '@/types'

/** seinfra: composição da SEINFRA · insumos_seinfra: montada com itens dela · estimativa: não há lá */
export type FonteCusto = 'seinfra' | 'insumos_seinfra' | 'estimativa'

export interface CustoReferencia {
  fonte: FonteCusto
  items: { insumo: string; coef: number }[]
}

export const INSUMOS_REFERENCIA: Insumo[] = [
${[...insumosRef.values()].map((o) => `  ${JSON.stringify(o)},`).join('\n')}
]

export const CUSTOS_REFERENCIA: Record<string, CustoReferencia> = {
${Object.entries(referencia).map(([k, v]) => `  '${k}': ${JSON.stringify(v)},`).join('\n')}
}
`,
)

const reais = (v) => (typeof v === 'number' ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—')
const cel = (t) => String(t ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim()
const ROTULO = { boa: 'Boa', aproximada: 'Aproximada', propria: '**Própria**' }

const contagem = { boa: 0, aproximada: 0, propria: 0 }
const linhas = []
for (const m of MAPA_COMPOSICOES) {
  contagem[m.confianca]++
  const d = servicos.get(m.desenho)
  const s = m.seinfra ? porSeinfra.get(m.seinfra) : null
  const montada = m.composta?.map(([c, q]) => `${c} × ${String(q).replace('.', ',')}`).join(' + ')
  const obs = [montada, m.fator ? `fator × ${String(m.fator).replace('.', ',')}` : '', m.obs ?? ''].filter(Boolean).join(' — ')
  linhas.push(
    `| ${m.desenho} | ${cel(d?.description)} | ${cel(d?.unit)} | ${m.confianca === 'propria' ? (m.composta ? '**Própria** (itens SEINFRA)' : '**Própria** (estimativa)') : ROTULO[m.confianca]} | ${s ? s.codigo : '—'} | ${cel(s?.nome)} | ${cel(s?.unidade)} | ${s ? reais(s.valorTotal) : '—'} | ${reais(precoRef(m.desenho))} | ${cel(obs)} |`,
  )
}

const md = `# De-para: serviços do desenho → composições SEINFRA

Proposta para revisão. Gerada por \`npm run mapa:desenho\` a partir de
\`src/desenho/sync/mapaComposicoes.ts\` — para mudar uma linha, edite o arquivo
\`.ts\` e rode o comando de novo.

- **Boa** — mesmo serviço e mesma unidade.
- **Aproximada** — serviço parecido (outra bitola, outro acabamento, só o
  material sem o ponto…). Serve até a empresa ter a própria.
- **Própria** — a SEINFRA não tem a composição; precisa virar composição da
  empresa. Com "itens SEINFRA", o custo foi montado com insumos e composições
  dela; com "estimativa", o material tem preço estimado e só a mão de obra é da
  SEINFRA (candidatos a vir da SINAPI).

"Custo no desenho" é o valor por unidade do serviço que o desenho usa enquanto a
composição não está no catálogo da empresa.

Preços: SEINFRA 028, como estão em \`public/composicoes/seinfra.json\`.

| | Quantidade |
|---|---:|
| Boa | ${contagem.boa} |
| Aproximada | ${contagem.aproximada} |
| Própria | ${contagem.propria} |
| **Total** | **${MAPA_COMPOSICOES.length}** |

| Código desenho | Serviço no desenho | Un. | Sugestão | SEINFRA | Composição SEINFRA | Un. | Preço SEINFRA | Custo no desenho | Observação |
|---|---|---|---|---|---|---|---:|---:|---|
${linhas.join('\n')}
`

mkdirSync(join(raiz, 'docs', 'desenho'), { recursive: true })
writeFileSync(join(raiz, 'docs', 'desenho', 'mapa-composicoes.md'), md)
console.log(`Boa ${contagem.boa} · Aproximada ${contagem.aproximada} · Própria ${contagem.propria} · Total ${MAPA_COMPOSICOES.length}`)
if (problemas.length) {
  console.error('\nProblemas:\n- ' + problemas.join('\n- '))
  process.exit(1)
}
console.log('Tudo conferido. Tabela em docs/desenho/mapa-composicoes.md')
