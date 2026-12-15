import { createContext, useContext } from 'react'
import type { OrcamentoEap, Pendencia } from './eapSync.ts'
import type { CatalogoEmpresa } from './catalogoEmpresa.ts'

/** Uma composição da base SEINFRA (para buscar e importar). */
export interface ComposicaoSeinfra {
  codigo: string
  nome: string
  unidade: string
  valorTotal?: number
}

export interface ResultadoImportacao {
  importadas: string[]
  jaExistiam: string[]
  naoAchadas: string[]
}

/**
 * O que o Orça Obra empresta ao editor para ler e gravar a EAP e o catálogo. A
 * parte que fala com o Firestore fica no Orça Obra (src/components/Desenho.js);
 * o editor só monta a proposta e mostra o resumo.
 */
export interface EapBridge {
  /** Lê a EAP atual e o catálogo da empresa (composições e insumos), na hora. */
  carregar(): Promise<{
    orcamento: OrcamentoEap
    catalogo: CatalogoEmpresa
    /** Por que não dá para gravar (revisão travada, sem permissão); vazio se dá */
    bloqueio: string
  }>
  /** Grava a EAP nova, as pendências e a assinatura do desenho aplicado. */
  gravar(dados: { orcamento: OrcamentoEap; pendencias: Pendencia[]; assinatura: string }): Promise<void>
  /** Assinatura do desenho na última vez que foi aplicado (vazia se nunca foi) */
  assinaturaAplicada: string

  /** Pode mexer no catálogo da empresa (trocar composição, importar) */
  podeEditar: boolean
  /** Catálogo de composições e insumos da empresa, com os preços de hoje. */
  catalogoEmpresa(): Promise<CatalogoEmpresa>
  /**
   * A empresa passa a usar `composicaoId` para o serviço do desenho (vale para
   * todos os orçamentos dela). null volta à composição padrão.
   */
  escolherComposicao(servico: string, composicaoId: string | null, fator: number): Promise<void>
  /** Cadastra composições SEINFRA no catálogo da empresa, com os insumos que faltarem. */
  importarSeinfra(codigos: string[]): Promise<ResultadoImportacao>
  /** Busca na base SEINFRA por código ou parte do nome. */
  buscarSeinfra(termo: string): Promise<ComposicaoSeinfra[]>
  /** Endereço da tela Composições já filtrada, para editar a composição. */
  linkComposicao(codigo: string): string
}

export const EapBridgeContext = createContext<EapBridge | null>(null)

export const useEapBridge = () => useContext(EapBridgeContext)
