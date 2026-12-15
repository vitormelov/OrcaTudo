import { createContext, useContext } from 'react'
import type { ComposicaoCatalogo, OrcamentoEap, Pendencia } from './eapSync.ts'

/**
 * O que o Orça Obra empresta ao editor para ler e gravar a EAP. A parte que fala
 * com o Firestore fica no Orça Obra (src/components/Desenho.js); o editor só
 * monta a proposta e mostra o resumo.
 */
export interface EapBridge {
  /** Lê a EAP atual e o catálogo de composições da empresa, na hora. */
  carregar(): Promise<{
    orcamento: OrcamentoEap
    catalogo: ComposicaoCatalogo[]
    /** Por que não dá para gravar (revisão travada, sem permissão); vazio se dá */
    bloqueio: string
  }>
  /** Grava a EAP nova, as pendências e a assinatura do desenho aplicado. */
  gravar(dados: { orcamento: OrcamentoEap; pendencias: Pendencia[]; assinatura: string }): Promise<void>
  /** Assinatura do desenho na última vez que foi aplicado (vazia se nunca foi) */
  assinaturaAplicada: string
}

export const EapBridgeContext = createContext<EapBridge | null>(null)

export const useEapBridge = () => useContext(EapBridgeContext)
