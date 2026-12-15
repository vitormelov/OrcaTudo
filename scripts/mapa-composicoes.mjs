// Confere o de-para desenho → SEINFRA e escreve a tabela para revisão.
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

const { COMPOSICOES } = await carregar(join(desenho, 'data', 'costCatalog.ts'))
const { MAPA_COMPOSICOES } = await carregar(join(desenho, 'sync', 'mapaComposicoes.ts'))
const seinfra = JSON.parse(readFileSync(join(raiz, 'public', 'composicoes', 'seinfra.json'), 'utf8'))
const porSeinfra = new Map(seinfra.map((s) => [s.codigo, s]))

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

const reais = (v) => (typeof v === 'number' ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '—')
const cel = (t) => String(t ?? '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim()
const ROTULO = { boa: 'Boa', aproximada: 'Aproximada', propria: '**Própria**' }

const contagem = { boa: 0, aproximada: 0, propria: 0 }
const linhas = []
for (const m of MAPA_COMPOSICOES) {
  contagem[m.confianca]++
  const d = servicos.get(m.desenho)
  const s = m.seinfra ? porSeinfra.get(m.seinfra) : null
  const obs = [m.fator ? `fator × ${String(m.fator).replace('.', ',')}` : '', m.obs ?? ''].filter(Boolean).join(' — ')
  linhas.push(
    `| ${m.desenho} | ${cel(d?.description)} | ${cel(d?.unit)} | ${ROTULO[m.confianca]} | ${s ? s.codigo : '—'} | ${cel(s?.nome)} | ${cel(s?.unidade)} | ${s ? reais(s.valorTotal) : '—'} | ${cel(obs)} |`,
  )
}

const md = `# De-para: serviços do desenho → composições SEINFRA

Proposta para revisão. Gerada por \`npm run mapa:desenho\` a partir de
\`src/desenho/sync/mapaComposicoes.ts\` — para mudar uma linha, edite o arquivo
\`.ts\` e rode o comando de novo.

- **Boa** — mesmo serviço e mesma unidade.
- **Aproximada** — serviço parecido (outra bitola, outro acabamento, só o
  material sem o ponto…). Serve até a empresa ter a própria.
- **Própria** — a SEINFRA não tem; precisa virar composição da empresa.

Preços: SEINFRA 028, como estão em \`public/composicoes/seinfra.json\`.

| | Quantidade |
|---|---:|
| Boa | ${contagem.boa} |
| Aproximada | ${contagem.aproximada} |
| Própria | ${contagem.propria} |
| **Total** | **${MAPA_COMPOSICOES.length}** |

| Código desenho | Serviço no desenho | Un. | Sugestão | SEINFRA | Composição SEINFRA | Un. | Preço | Observação |
|---|---|---|---|---|---|---|---:|---|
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
