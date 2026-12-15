import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { packageOfCategory } from '@/engine/budget'
import { PACKAGE_LABELS } from '@/data/costCatalog'
import { useEditorStore } from '@/store/editorStore'
import { formatNumber } from '@/utils/format'
import { assinaturaDesenho, linhasParaEap, type ItemDesenho } from '@/sync/desenhoParaEap'
import { sincronizarDesenho, type Mudanca, type ResultadoSync } from '@/sync/eapSync'
import { useEapBridge } from '@/sync/eapBridge'
import { custoDaComposicao } from '@/sync/catalogoEmpresa'
import { useCatalogoEmpresa } from '@/sync/catalogoEmpresaStore'

type Estado =
  | { fase: 'fechado' }
  | { fase: 'carregando' }
  | { fase: 'erro'; mensagem: string }
  | { fase: 'resumo'; resultado: ResultadoSync; bloqueio: string; aviso?: string }
  | { fase: 'importando'; resultado: ResultadoSync; bloqueio: string }
  | { fase: 'gravando'; resultado: ResultadoSync }
  | { fase: 'feito'; resultado: ResultadoSync }

const qtd = (n: number) => formatNumber(n, 2)

/**
 * Botão "Aplicar na EAP": o desenho só vai para o orçamento quando o
 * orçamentista confere o resumo e confirma.
 */
export function AplicarNaEap() {
  const bridge = useEapBridge()
  const lineItems = useEditorStore((s) => s.summary.lineItems)
  const [estado, setEstado] = useState<Estado>({ fase: 'fechado' })
  const [aplicada, setAplicada] = useState<string | null>(null)

  const itens = useMemo<ItemDesenho[]>(
    () =>
      lineItems.map((l) => ({
        code: l.code,
        description: l.description,
        unit: l.unit,
        quantity: l.quantity,
        reason: l.reason,
        pacote: PACKAGE_LABELS[packageOfCategory(l.category)],
      })),
    [lineItems],
  )
  const assinatura = useMemo(() => assinaturaDesenho(itens), [itens])
  if (!bridge) return null

  const ultimaAplicada = aplicada ?? bridge.assinaturaAplicada
  const pendenteDeAplicar = assinatura !== ultimaAplicada && (assinatura !== '' || ultimaAplicada !== '')

  const abrir = async (aviso?: string) => {
    setEstado({ fase: 'carregando' })
    try {
      const { orcamento, catalogo, bloqueio } = await bridge.carregar()
      // O mesmo catálogo passa a precificar o desenho, com os preços de hoje.
      const idx = useCatalogoEmpresa.getState().usar(catalogo)
      const comPrecoDeHoje = catalogo.composicoes.map((c) => ({ ...c, valorTotal: custoDaComposicao(c, idx.insumosPorId) }))
      const resultado = sincronizarDesenho(orcamento, linhasParaEap(itens, idx), comPrecoDeHoje)
      setEstado({ fase: 'resumo', resultado, bloqueio, aviso })
    } catch (err) {
      console.error('[desenho] carregar EAP', err)
      setEstado({ fase: 'erro', mensagem: 'Não foi possível ler a EAP deste orçamento. Tente de novo.' })
    }
  }

  const confirmar = async (resultado: ResultadoSync) => {
    setEstado({ fase: 'gravando', resultado })
    try {
      await bridge.gravar({ orcamento: resultado.orcamento, pendencias: resultado.pendencias, assinatura })
      setAplicada(assinatura)
      setEstado({ fase: 'feito', resultado })
    } catch (err) {
      console.error('[desenho] gravar EAP', err)
      setEstado({ fase: 'erro', mensagem: 'Não foi possível gravar na EAP. Nada foi alterado.' })
    }
  }

  const importar = async (resultado: ResultadoSync, bloqueio: string, codigos: string[]) => {
    setEstado({ fase: 'importando', resultado, bloqueio })
    try {
      const r = await bridge.importarSeinfra(codigos)
      const n = r.importadas.length
      const aviso =
        (n === 1 ? '1 composição da SEINFRA entrou no catálogo da empresa.' : `${n} composições da SEINFRA entraram no catálogo da empresa.`) +
        (r.naoAchadas.length ? ` Não achadas na SEINFRA: ${r.naoAchadas.join(', ')}.` : '')
      await abrir(aviso)
    } catch (err) {
      console.error('[desenho] importar SEINFRA', err)
      setEstado({ fase: 'erro', mensagem: 'Não foi possível importar da SEINFRA. Confira sua permissão e tente de novo.' })
    }
  }

  const fechar = () => setEstado({ fase: 'fechado' })

  return (
    <>
      <button
        type="button"
        onClick={() => abrir()}
        title={pendenteDeAplicar ? 'O desenho tem mudanças que ainda não estão na EAP' : 'A EAP está com o desenho atual'}
        className={`relative shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition ${
          pendenteDeAplicar
            ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white hover:opacity-90'
            : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
        }`}
      >
        Aplicar na EAP
        {pendenteDeAplicar && (
          <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-400" />
        )}
      </button>
      {estado.fase !== 'fechado' &&
        createPortal(
          <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30 p-4" onClick={fechar}>
            <div
              className="flex max-h-[85vh] w-[640px] max-w-full flex-col rounded-[var(--radius-lg)] bg-white shadow-[var(--shadow-md)]"
              onClick={(e) => e.stopPropagation()}
            >
              <Conteudo
                estado={estado}
                podeImportar={bridge.podeEditar}
                onConfirmar={confirmar}
                onImportar={importar}
                onFechar={fechar}
              />
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}

function Conteudo({
  estado,
  podeImportar,
  onConfirmar,
  onImportar,
  onFechar,
}: {
  estado: Exclude<Estado, { fase: 'fechado' }>
  podeImportar: boolean
  onConfirmar: (r: ResultadoSync) => void
  onImportar: (r: ResultadoSync, bloqueio: string, codigos: string[]) => void
  onFechar: () => void
}) {
  if (estado.fase === 'carregando') return <p className="p-5 text-sm text-[var(--color-text-muted)]">Lendo a EAP e o catálogo…</p>
  if (estado.fase === 'erro')
    return (
      <div className="p-5">
        <p className="text-sm text-[var(--color-danger)]">{estado.mensagem}</p>
        <Rodape>
          <Botao onClick={onFechar}>Fechar</Botao>
        </Rodape>
      </div>
    )

  const r = estado.resultado
  const nada = r.mudancas.length === 0
  // Sem linhas para mudar, ainda vale gravar as pendências para a EAP mostrar o aviso.
  const soPendencias = nada && r.pendencias.length > 0
  const feito = estado.fase === 'feito'
  const bloqueio = estado.fase === 'resumo' || estado.fase === 'importando' ? estado.bloqueio : ''
  const aviso = estado.fase === 'resumo' ? estado.aviso : undefined
  const importando = estado.fase === 'importando'
  // Pendências sem composição cuja SEINFRA do de-para dá para trazer ao catálogo.
  const importaveis = [
    ...new Set(
      r.pendencias.flatMap((p) => (p.tipo === 'sem_composicao' && p.linha.seinfraParaImportar ? [p.linha.seinfraParaImportar] : [])),
    ),
  ]
  const semSeinfra = r.pendencias.some((p) => p.tipo === 'sem_composicao' && !p.linha.seinfraParaImportar)

  return (
    <>
      <div className="border-b border-[var(--color-border)] px-5 py-4">
        <p className="text-base font-semibold">{feito ? (nada ? 'Pendências registradas' : 'EAP atualizada') : 'Aplicar o desenho na EAP'}</p>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          {feito
            ? nada
              ? 'A EAP vai mostrar o aviso com os itens abaixo.'
              : 'As mudanças abaixo já estão na EAP.'
            : soPendencias
              ? 'Nenhuma linha da EAP muda. Registre as pendências para elas aparecerem na EAP.'
              : nada
                ? 'A EAP já está igual ao desenho.'
                : 'Confira o que vai mudar. Linhas que você mexeu ou apagou na EAP não são tocadas.'}
        </p>
        {!nada && (
          <div className="mt-3 flex flex-wrap gap-2 text-xs">
            <Contador n={r.resumo.incluidas} rotulo="incluídas" cor="bg-emerald-50 text-emerald-700" />
            <Contador n={r.resumo.atualizadas} rotulo="atualizadas" cor="bg-blue-50 text-blue-700" />
            <Contador n={r.resumo.retiradas} rotulo="retiradas" cor="bg-gray-100 text-gray-700" />
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
        {aviso && (
          <p className="mb-3 rounded-[var(--radius-sm)] bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{aviso}</p>
        )}
        {r.pendencias.length > 0 && (
          <div className="mb-4 rounded-[var(--radius-sm)] border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-semibold text-amber-900">
              {r.pendencias.length === 1
                ? '1 item do desenho não está na EAP como no desenho'
                : `${r.pendencias.length} itens do desenho não estão na EAP como no desenho`}
            </p>
            <ul className="mt-2 space-y-1 text-xs text-amber-900">
              {r.pendencias.map((p) => (
                <li key={p.chave} className="flex gap-2">
                  <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                  <span>{p.mensagem}</span>
                </li>
              ))}
            </ul>
            {!feito && importaveis.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!podeImportar || importando}
                  onClick={() => onImportar(r, bloqueio, importaveis)}
                  className="rounded-[var(--radius-sm)] border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                >
                  {importando
                    ? 'Importando…'
                    : importaveis.length === 1
                      ? `Importar ${importaveis[0]} da SEINFRA`
                      : `Importar ${importaveis.length} composições da SEINFRA`}
                </button>
                <span className="text-xs text-amber-800">
                  {podeImportar
                    ? 'Entram no catálogo da empresa, com os insumos, e o resumo é refeito.'
                    : 'Você não tem permissão para mexer no catálogo da empresa.'}
                </span>
              </div>
            )}
            {semSeinfra && (
              <p className="mt-2 text-xs text-amber-800">
                Os que não têm SEINFRA: escolha uma composição para o serviço na aba Custo do elemento (Trocar) e aplique de novo.
              </p>
            )}
          </div>
        )}
        {!nada && <ListaMudancas mudancas={r.mudancas} />}
      </div>

      <div className="border-t border-[var(--color-border)] px-5 py-3">
        {bloqueio && <p className="mb-2 text-xs text-[var(--color-danger)]">{bloqueio}</p>}
        <Rodape>
          {feito || (nada && !soPendencias) ? (
            <Botao onClick={onFechar}>Fechar</Botao>
          ) : (
            <>
              <Botao onClick={onFechar}>Cancelar</Botao>
              <Botao
                principal
                disabled={estado.fase === 'gravando' || importando || !!bloqueio}
                onClick={() => onConfirmar(r)}
              >
                {estado.fase === 'gravando' ? 'Gravando…' : soPendencias ? 'Registrar pendências' : 'Aplicar na EAP'}
              </Botao>
            </>
          )}
        </Rodape>
      </div>
    </>
  )
}

const ROTULO: Record<Mudanca['tipo'], string> = { incluida: 'Entra', atualizada: 'Muda', retirada: 'Sai' }
const COR: Record<Mudanca['tipo'], string> = {
  incluida: 'text-emerald-700',
  atualizada: 'text-blue-700',
  retirada: 'text-gray-500',
}

function ListaMudancas({ mudancas }: { mudancas: Mudanca[] }) {
  const porPacote = new Map<string, Mudanca[]>()
  for (const m of mudancas) porPacote.set(m.pacote, [...(porPacote.get(m.pacote) ?? []), m])
  return (
    <div className="space-y-3">
      {[...porPacote.entries()].map(([pacote, lista]) => (
        <div key={pacote}>
          <p className="text-xs font-semibold tracking-wide text-[var(--color-text-muted)] uppercase">{pacote}</p>
          <table className="mt-1 w-full text-xs">
            <tbody>
              {lista.map((m, i) => (
                <tr key={`${m.codigo}-${i}`} className="border-b border-[var(--color-border)] last:border-0">
                  <td className={`w-12 py-1.5 pr-2 font-medium ${COR[m.tipo]}`}>{ROTULO[m.tipo]}</td>
                  <td className="py-1.5 pr-2">
                    <span className="text-[var(--color-text-muted)]">{m.codigo}</span> {m.nome}
                  </td>
                  <td className="py-1.5 text-right whitespace-nowrap tabular-nums">
                    {m.tipo === 'atualizada' ? `${qtd(m.de)} → ${qtd(m.para)}` : qtd(m.tipo === 'retirada' ? m.de : m.para)}{' '}
                    {m.unidade}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  )
}

function Contador({ n, rotulo, cor }: { n: number; rotulo: string; cor: string }) {
  if (!n) return null
  return (
    <span className={`rounded-full px-2 py-0.5 font-medium ${cor}`}>
      {n} {rotulo}
    </span>
  )
}

function Rodape({ children }: { children: React.ReactNode }) {
  return <div className="mt-1 flex justify-end gap-2">{children}</div>
}

function Botao({
  children,
  principal,
  disabled,
  onClick,
}: {
  children: React.ReactNode
  principal?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-[var(--radius-sm)] px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
        principal
          ? 'bg-[var(--color-accent)] text-white hover:opacity-90'
          : 'border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-bg)]'
      }`}
    >
      {children}
    </button>
  )
}
