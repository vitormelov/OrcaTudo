import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useEapBridge, type ComposicaoSeinfra } from '@/sync/eapBridge'
import { custoDaComposicao, type ComposicaoEmpresa, type Resolucao } from '@/sync/catalogoEmpresa'
import { useCatalogoEmpresa } from '@/sync/catalogoEmpresaStore'
import { fonteDoCusto } from '@/services/costCatalog'
import type { FonteCusto } from '@/data/custosReferencia'
import { formatCurrency, formatNumber } from '@/utils/format'

const ORIGEM: Record<Resolucao['origem'], string> = {
  escolhida: 'escolhida pela empresa',
  mesmo_codigo: 'mesmo código do desenho',
  seinfra: 'padrão (SEINFRA)',
  sem: '',
}

/** De onde sai o custo quando a empresa não tem a composição. */
const FONTE: Record<FonteCusto, string> = {
  seinfra: 'custo da SEINFRA',
  insumos_seinfra: 'custo montado com insumos da SEINFRA',
  estimativa: 'preço estimado (não há na SEINFRA)',
}

/** "m²" e "M2" são a mesma unidade. */
const unidade = (u: string) =>
  u.toLowerCase().replace('²', '2').replace('³', '3').replace(/[^a-z0-9]/g, '')

/**
 * Faixa embaixo de cada serviço do orçamento do desenho: qual composição da
 * empresa ele usa, com Trocar e Editar. Só aparece dentro do Orça Obra.
 */
export function ComposicaoDoServico({
  servico,
  resolucao,
}: {
  servico: { code: string; description: string; unit: string; quantity: number }
  resolucao: Resolucao | undefined
}) {
  const bridge = useEapBridge()
  const [aberto, setAberto] = useState(false)
  if (!bridge || !resolucao) return null
  const c = resolucao.composicao

  return (
    <div
      className={`flex items-start justify-between gap-2 border-t px-3 py-1.5 text-[11px] leading-snug ${
        c ? 'border-[var(--color-border)] text-[var(--color-text-muted)]' : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
    >
      <span className="min-w-0">
        {c ? (
          <>
            <b className="text-[var(--color-text)]">{c.codigo || 'Sem código'}</b> {c.nome}
            <span className="ml-1 opacity-80">
              · {ORIGEM[resolucao.origem]}
              {resolucao.fator !== 1 && ` · fator ${formatNumber(resolucao.fator, 4)}`}
            </span>
          </>
        ) : (
          <>
            Sem composição no catálogo da empresa: {FONTE[fonteDoCusto(resolucao.servico)]}
            {resolucao.seinfraParaImportar && ` ${resolucao.seinfraParaImportar} (pode ser importada)`}
          </>
        )}
      </span>
      <span className="flex shrink-0 gap-2">
        {c?.codigo && (
          <a
            href={bridge.linkComposicao(c.codigo)}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[var(--color-accent)] hover:underline"
            title="Abre a composição no catálogo da empresa, em outra aba"
          >
            Editar
          </a>
        )}
        <button
          type="button"
          onClick={() => setAberto(true)}
          className="font-medium text-[var(--color-accent)] hover:underline"
        >
          Trocar
        </button>
      </span>
      {aberto &&
        createPortal(
          <TrocarComposicao servico={servico} resolucao={resolucao} onFechar={() => setAberto(false)} />,
          document.body,
        )}
    </div>
  )
}

type Selecionada = { tipo: 'empresa'; comp: ComposicaoEmpresa } | { tipo: 'seinfra'; item: ComposicaoSeinfra }

function TrocarComposicao({
  servico,
  resolucao,
  onFechar,
}: {
  servico: { code: string; description: string; unit: string; quantity: number }
  resolucao: Resolucao
  onFechar: () => void
}) {
  const bridge = useEapBridge()!
  const catalogo = useCatalogoEmpresa((s) => s.catalogo)
  const idx = useCatalogoEmpresa((s) => s.idx)
  const [aba, setAba] = useState<'empresa' | 'seinfra'>('empresa')
  const [termo, setTermo] = useState('')
  const [seinfra, setSeinfra] = useState<ComposicaoSeinfra[]>([])
  const [buscando, setBuscando] = useState(false)
  const [sel, setSel] = useState<Selecionada | null>(null)
  const [fator, setFator] = useState(String(resolucao.fator))
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const busca = useRef<HTMLInputElement>(null)

  const custo = (c: ComposicaoEmpresa) => (idx ? custoDaComposicao(c, idx.insumosPorId) : Number(c.valorTotal) || 0)

  const daEmpresa = useMemo(() => {
    const t = termo.trim().toLowerCase()
    const lista = catalogo?.composicoes ?? []
    const filtrada = t
      ? lista.filter((c) => String(c.codigo ?? '').toLowerCase().includes(t) || c.nome.toLowerCase().includes(t))
      : lista
    return [...filtrada].sort((a, b) => String(a.codigo ?? '').localeCompare(String(b.codigo ?? ''))).slice(0, 60)
  }, [catalogo, termo])

  useEffect(() => {
    if (aba !== 'seinfra') return
    const t = termo.trim()
    if (t.length < 2) {
      setSeinfra([])
      return
    }
    setBuscando(true)
    const id = setTimeout(() => {
      bridge
        .buscarSeinfra(t)
        .then(setSeinfra)
        .catch(() => setErro('Não foi possível buscar na SEINFRA.'))
        .finally(() => setBuscando(false))
    }, 250)
    return () => clearTimeout(id)
  }, [aba, termo, bridge])

  const escolher = (s: Selecionada) => {
    setSel(s)
    const un = s.tipo === 'empresa' ? s.comp.unidade : s.item.unidade
    if (unidade(un) === unidade(servico.unit)) setFator('1')
  }

  const fatorNum = Number(fator.replace(',', '.'))
  const fatorOk = Number.isFinite(fatorNum) && fatorNum > 0
  const unSel = sel ? (sel.tipo === 'empresa' ? sel.comp.unidade : sel.item.unidade) : ''
  const custoSel = sel ? (sel.tipo === 'empresa' ? custo(sel.comp) : Number(sel.item.valorTotal) || 0) : 0

  const salvar = async () => {
    if (!sel || !fatorOk) return
    setSalvando(true)
    setErro('')
    try {
      let id: string | undefined
      if (sel.tipo === 'empresa') id = sel.comp.id
      else {
        const ja = catalogo?.composicoes.find((c) => String(c.codigo ?? '').toUpperCase() === sel.item.codigo.toUpperCase())
        if (ja) id = ja.id
        else {
          await bridge.importarSeinfra([sel.item.codigo])
          const novo = await bridge.catalogoEmpresa()
          id = novo.composicoes.find((c) => String(c.codigo ?? '').toUpperCase() === sel.item.codigo.toUpperCase())?.id
        }
      }
      if (!id) throw new Error('composição não encontrada depois de importar')
      await bridge.escolherComposicao(servico.code, id, fatorNum)
      await useCatalogoEmpresa.getState().carregar(bridge)
      onFechar()
    } catch (err) {
      console.error('[desenho] trocar composição', err)
      setErro('Não foi possível trocar a composição. Confira sua permissão e tente de novo.')
      setSalvando(false)
    }
  }

  const voltarAoPadrao = async () => {
    setSalvando(true)
    setErro('')
    try {
      await bridge.escolherComposicao(servico.code, null, 1)
      await useCatalogoEmpresa.getState().carregar(bridge)
      onFechar()
    } catch (err) {
      console.error('[desenho] voltar ao padrão', err)
      setErro('Não foi possível voltar ao padrão.')
      setSalvando(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/30 p-4" onClick={onFechar}>
      <div
        className="flex max-h-[88vh] w-[640px] max-w-full flex-col rounded-[var(--radius-lg)] bg-white shadow-[var(--shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="border-b border-[var(--color-border)] px-5 py-4">
          <p className="text-base font-semibold">Composição do serviço</p>
          <p className="mt-1 text-sm">{servico.description}</p>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Hoje:{' '}
            {resolucao.composicao
              ? `${resolucao.composicao.codigo || 'sem código'} ${resolucao.composicao.nome} (${ORIGEM[resolucao.origem]})`
              : `nenhuma no catálogo da empresa (${FONTE[fonteDoCusto(resolucao.servico)]})`}
            . A troca vale para todos os orçamentos da empresa.
          </p>
        </div>

        <div className="flex gap-1 border-b border-[var(--color-border)] px-5 pt-3">
          {(['empresa', 'seinfra'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => {
                setAba(a)
                setSel(null)
                busca.current?.focus()
              }}
              className={`-mb-px border-b-2 px-3 pb-2 text-sm font-medium ${
                aba === a ? 'border-[var(--color-accent)] text-[var(--color-accent)]' : 'border-transparent text-[var(--color-text-muted)]'
              }`}
            >
              {a === 'empresa' ? 'Catálogo da empresa' : 'Base SEINFRA'}
            </button>
          ))}
        </div>

        <div className="px-5 pt-3">
          <input
            ref={busca}
            autoFocus
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
            placeholder={aba === 'empresa' ? 'Buscar por código ou nome…' : 'Buscar na SEINFRA por código ou nome (ex.: alvenaria)…'}
            className="w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-sm outline-none focus:border-[var(--color-accent)]"
          />
        </div>

        <div className="min-h-[180px] flex-1 overflow-y-auto px-5 py-2">
          {aba === 'empresa' ? (
            daEmpresa.length === 0 ? (
              <p className="py-4 text-xs text-[var(--color-text-muted)]">Nada no catálogo com esse termo. Procure na Base SEINFRA.</p>
            ) : (
              daEmpresa.map((c) => (
                <Opcao
                  key={c.id}
                  ativa={sel?.tipo === 'empresa' && sel.comp.id === c.id}
                  atual={resolucao.composicao?.id === c.id}
                  codigo={c.codigo || '—'}
                  nome={c.nome}
                  unidade={c.unidade}
                  preco={custo(c)}
                  onClick={() => escolher({ tipo: 'empresa', comp: c })}
                />
              ))
            )
          ) : buscando ? (
            <p className="py-4 text-xs text-[var(--color-text-muted)]">Buscando…</p>
          ) : seinfra.length === 0 ? (
            <p className="py-4 text-xs text-[var(--color-text-muted)]">
              {termo.trim().length < 2 ? 'Digite pelo menos 2 letras.' : 'Nada na SEINFRA com esse termo.'}
            </p>
          ) : (
            seinfra.map((c) => (
              <Opcao
                key={c.codigo}
                ativa={sel?.tipo === 'seinfra' && sel.item.codigo === c.codigo}
                atual={false}
                codigo={c.codigo}
                nome={c.nome}
                unidade={c.unidade}
                preco={Number(c.valorTotal) || 0}
                onClick={() => escolher({ tipo: 'seinfra', item: c })}
              />
            ))
          )}
        </div>

        <div className="border-t border-[var(--color-border)] px-5 py-3">
          {sel && (
            <div className="mb-3 rounded-[var(--radius-sm)] bg-[var(--color-bg)] px-3 py-2 text-xs">
              <label className="flex flex-wrap items-center gap-2">
                <span>
                  1 {servico.unit} do desenho =
                </span>
                <input
                  value={fator}
                  onChange={(e) => setFator(e.target.value)}
                  inputMode="decimal"
                  className={`w-20 rounded border px-2 py-0.5 text-right tabular-nums ${fatorOk ? 'border-[var(--color-border)]' : 'border-[var(--color-danger)]'}`}
                />
                <span>{unSel} da composição</span>
              </label>
              {unidade(unSel) !== unidade(servico.unit) && (
                <p className="mt-1 text-amber-800">As unidades são diferentes: confira o fator de conversão.</p>
              )}
              {fatorOk && (
                <p className="mt-1 text-[var(--color-text-muted)]">
                  {formatNumber(servico.quantity)} {servico.unit} × {formatNumber(fatorNum, 4)} ={' '}
                  {formatNumber(servico.quantity * fatorNum)} {unSel} × {formatCurrency(custoSel)} ={' '}
                  <b className="text-[var(--color-text)]">{formatCurrency(servico.quantity * fatorNum * custoSel)}</b>
                  {sel.tipo === 'seinfra' && ' (a composição entra no catálogo da empresa, com os insumos)'}
                </p>
              )}
            </div>
          )}
          {erro && <p className="mb-2 text-xs text-[var(--color-danger)]">{erro}</p>}
          {!bridge.podeEditar && (
            <p className="mb-2 text-xs text-[var(--color-danger)]">Você não tem permissão para mexer no catálogo da empresa.</p>
          )}
          <div className="flex items-center justify-between gap-2">
            <span>
              {resolucao.origem === 'escolhida' && (
                <button
                  type="button"
                  disabled={salvando || !bridge.podeEditar}
                  onClick={voltarAoPadrao}
                  className="text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:underline disabled:opacity-50"
                >
                  Voltar ao padrão
                </button>
              )}
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                onClick={onFechar}
                className="rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium hover:bg-[var(--color-bg)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!sel || !fatorOk || salvando || !bridge.podeEditar}
                onClick={salvar}
                className="rounded-[var(--radius-sm)] bg-[var(--color-accent)] px-3 py-1.5 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
              >
                {salvando ? 'Gravando…' : 'Usar esta composição'}
              </button>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

function Opcao({
  ativa,
  atual,
  codigo,
  nome,
  unidade: un,
  preco,
  onClick,
}: {
  ativa: boolean
  atual: boolean
  codigo: string
  nome: string
  unidade: string
  preco: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-start justify-between gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs transition ${
        ativa ? 'bg-blue-50 ring-1 ring-[var(--color-accent)]' : 'hover:bg-[var(--color-bg)]'
      }`}
    >
      <span className="min-w-0">
        <b>{codigo}</b> {nome}
        {atual && <span className="ml-1 rounded bg-emerald-50 px-1 text-[10px] text-emerald-700">em uso</span>}
      </span>
      <span className="shrink-0 whitespace-nowrap tabular-nums text-[var(--color-text-muted)]">
        {formatCurrency(preco)}/{un}
      </span>
    </button>
  )
}
