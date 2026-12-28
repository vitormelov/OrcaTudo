import type { ReactNode } from 'react'
import { useEditorStore } from '@/store/editorStore'
import { useSiteLabels } from '@/modules/site/SiteLabel'
import { LevelsMenu, UnderlayMenu } from '@/components/layout/LevelsMenu'
import { ViewRangeButton } from '@/components/viewport/ViewRangePanel'
import { PackageToggles } from '@/components/viewport/PackageToggles'
import { resetSectionBox, toggleSectionBox, useSectionBox } from '@/components/viewport/SectionBox'
import { BarMenu, barButton, barButtonOn } from '@/components/ui/Flyout'

function Switch({ on, onClick, title, children }: { on: boolean; onClick: () => void; title: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onClick}
      title={title}
      className="flex w-full items-center justify-between gap-3 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-xs font-medium hover:bg-[var(--color-bg)]"
    >
      {children}
      <span className={`relative inline-block h-3.5 w-6 shrink-0 rounded-full transition-colors ${on ? 'bg-[var(--color-accent)]' : 'bg-slate-300'}`}>
        <span className={`absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white shadow transition-all ${on ? 'left-3' : 'left-0.5'}`} />
      </span>
    </button>
  )
}

/** What shows on the drawing: things set once in a while, out of the way. */
function ShowMenu() {
  const mode = useEditorStore((s) => s.viewMode)
  const ceilings = useEditorStore((s) => !s.hiddenTypes.includes('ceiling'))
  const toggleHiddenType = useEditorStore((s) => s.toggleHiddenType)
  const appearance = useEditorStore((s) => s.appearance)
  const setAppearance = useEditorStore((s) => s.setAppearance)
  const section = useSectionBox((s) => s.enabled)
  const labels = useSiteLabels((s) => s.on)
  const toggleLabels = useSiteLabels((s) => s.toggle)
  return (
    <BarMenu label="Exibir" title="O que aparece no desenho" align="right" width="w-56" on={!ceilings || appearance === 'cor'}>
      <div className="p-1.5">
        {mode === '3d' && (
          <Switch on={section} onClick={toggleSectionBox} title="Arraste as setas azuis para cortar o modelo · BX: em volta da seleção">
            Caixa de corte
          </Switch>
        )}
        <Switch on={ceilings} onClick={() => toggleHiddenType('ceiling')} title="Desligue para enxergar o interior">
          Forros
        </Switch>
        <Switch on={labels} onClick={toggleLabels} title="Balões com as informações dos objetos do canteiro">
          Balões do canteiro
        </Switch>
        <Switch
          on={appearance === 'material'}
          onClick={() => setAppearance(appearance === 'material' ? 'cor' : 'material')}
          title="Desligado: cada tipo de elemento com sua cor"
        >
          Aparência dos materiais
        </Switch>
      </div>
    </BarMenu>
  )
}

/** Fixed bar over the drawing: which pavimento, which view, what shows. */
export function ViewBar() {
  const requestCamera = useEditorStore((s) => s.requestCamera)
  const openSection = useEditorStore((s) => s.openSection)
  const mode = useEditorStore((s) => s.viewMode)
  const sectionDir = useEditorStore((s) => s.sectionDir)
  const section = useSectionBox((s) => s.enabled)
  const existing = useEditorStore((s) => s.drawExisting)
  const setExisting = useEditorStore((s) => s.setDrawExisting)
  const views = [
    { label: '3D', on: mode === '3d', act: () => requestCamera('iso'), title: 'Vista 3D de todo o projeto' },
    { label: 'Planta', on: mode === 'planta', act: () => requestCamera('top'), title: 'Planta baixa do pavimento ativo' },
    { label: 'Corte A', on: mode === 'corte' && sectionDir === 'A', act: () => openSection('A'), title: 'Corte de frente, com a cota de cada pavimento' },
    { label: 'Corte B', on: mode === 'corte' && sectionDir === 'B', act: () => openSection('B'), title: 'Corte de lado, com a cota de cada pavimento' },
  ]
  return (
    <div className="relative z-30 shrink-0 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="flex min-h-10 flex-wrap items-center gap-x-1 gap-y-0.5 px-2 py-1">
        <LevelsMenu />
        <div className="mx-1 h-4 w-px bg-[var(--color-border)]" />
        <div role="group" aria-label="Vista" className="flex items-center gap-0.5">
          {views.map((v) => (
            <button key={v.label} type="button" aria-pressed={v.on} onClick={v.act} title={v.title} className={`${barButton} ${v.on ? barButtonOn : ''}`}>
              {v.label}
            </button>
          ))}
        </div>
        <div className="mx-1 h-4 w-px bg-[var(--color-border)]" />
        <button
          type="button"
          aria-pressed={existing}
          onClick={() => setExisting(!existing)}
          title="Ligado: o que você desenhar já existe no local. Só o acabamento entra no orçamento."
          className={existing ? 'whitespace-nowrap rounded-[var(--radius-sm)] bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900' : barButton}
        >
          Desenhar como já existente
        </button>
        <div className="ml-auto flex items-center gap-0.5">
          {mode === '3d' && section && (
            <button type="button" className={barButton} onClick={resetSectionBox} title="Voltar a caixa de corte para envolver tudo">
              ↺ Caixa
            </button>
          )}
          {mode === 'planta' && <ViewRangeButton className={barButton} />}
          <button type="button" className={barButton} onClick={() => requestCamera('fit')} title="Enquadrar tudo (F)">
            Enquadrar
          </button>
          <UnderlayMenu />
          <ShowMenu />
        </div>
      </div>
      <PackageToggles />
    </div>
  )
}
