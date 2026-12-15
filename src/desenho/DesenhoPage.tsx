import { useEffect, useState } from 'react'
import { AppShell } from '@/components/layout/AppShell'
import { persistenceBridge } from '@/engine/persistence'
import { projectService } from '@/services/projects'
import { useEditorStore, type AuthUser } from '@/store/editorStore'
import { registerAllModules } from '@/modules'
import { EapBridgeContext, type EapBridge } from '@/sync/eapBridge'
import './desenho.css'

registerAllModules()

export interface DesenhoPageProps {
  /** The orçamento being drawn: the drawing has the same id. */
  orcamentoId: string
  nome: string
  cliente?: string
  user: AuthUser
  /** Leitura e gravação da EAP, emprestadas pelo Orça Obra */
  eap?: EapBridge
}

/**
 * Aba Desenho de um orçamento: the QuantificaBIM editor, full screen. Its styles only apply
 * while it is open (the `desenho-root` class on <body>), so the Bootstrap pages are untouched.
 */
export default function DesenhoPage({ orcamentoId, nome, cliente, user, eap }: DesenhoPageProps) {
  const loadProject = useEditorStore((s) => s.loadProject)
  const clearProject = useEditorStore((s) => s.clearProject)
  const setUser = useEditorStore((s) => s.setUser)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    document.body.classList.add('desenho-root')
    return () => document.body.classList.remove('desenho-root')
  }, [])

  useEffect(() => setUser(user), [user, setUser])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setError('')
      try {
        const project = await projectService.open(orcamentoId, { name: nome, client: cliente, ownerId: user.uid })
        if (!cancelled) loadProject(project)
      } catch (err) {
        console.error('[desenho] load failed', err)
        if (!cancelled) setError('Não foi possível abrir o desenho deste orçamento')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
      void persistenceBridge.flush()
      clearProject()
    }
  }, [orcamentoId, nome, cliente, user.uid, loadProject, clearProject])

  // Save pending changes if the tab is closed or reloaded mid-debounce.
  useEffect(() => {
    const onUnload = () => void persistenceBridge.flush()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [])

  return (
    <div className="fixed inset-0 z-[1050]">
      {loading ? (
        <div className="flex h-full items-center justify-center text-sm text-[var(--color-text-muted)]">Abrindo desenho…</div>
      ) : error ? (
        <div className="flex h-full items-center justify-center text-sm text-[var(--color-danger)]">{error}</div>
      ) : (
        <EapBridgeContext.Provider value={eap ?? null}>
          <AppShell />
        </EapBridgeContext.Provider>
      )}
    </div>
  )
}
