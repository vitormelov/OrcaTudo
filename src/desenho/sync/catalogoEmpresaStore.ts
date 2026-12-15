import { create } from 'zustand'
import { useEditorStore } from '@/store/editorStore'
import { indexarCatalogo, type CatalogoEmpresa, type CatalogoIndexado } from './catalogoEmpresa.ts'
import type { EapBridge } from './eapBridge.ts'

/**
 * O catálogo da empresa que precifica o desenho. Carrega ao abrir o editor,
 * de novo quando a aba volta a ficar visível (o insumo pode ter mudado em outra
 * aba) e depois de trocar ou importar composição.
 */
interface CatalogoEmpresaState {
  estado: 'vazio' | 'carregando' | 'pronto' | 'erro'
  catalogo: CatalogoEmpresa | null
  idx: CatalogoIndexado | null
  carregadoEm: number
  carregar(bridge: EapBridge): Promise<void>
  /** Usa um catálogo já lido (ex.: o do Aplicar na EAP) */
  usar(catalogo: CatalogoEmpresa): CatalogoIndexado
}

export const useCatalogoEmpresa = create<CatalogoEmpresaState>((set, get) => ({
  estado: 'vazio',
  catalogo: null,
  idx: null,
  carregadoEm: 0,
  async carregar(bridge) {
    if (get().estado === 'vazio') set({ estado: 'carregando' })
    try {
      get().usar(await bridge.catalogoEmpresa())
    } catch (err) {
      console.error('[desenho] catálogo da empresa', err)
      if (!get().catalogo) set({ estado: 'erro' })
    }
  },
  usar(catalogo) {
    const idx = indexarCatalogo(catalogo)
    set({ estado: 'pronto', catalogo, idx, carregadoEm: Date.now() })
    useEditorStore.getState().setCatalogoEmpresa(idx)
    return idx
  },
}))
