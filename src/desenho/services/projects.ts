import type { Project, ProjectDocument, ProjectMeta, ElementRecord, Level } from '@/types'
import { createId } from '@/utils/id'
import { createDefaultLevels } from '@/utils/levels'
import { migrateSiteTapume } from '@/modules/site/tapumeMigrate'

/*
 * Desenho de um orçamento do Orça Obra: um por orçamento, com o mesmo id.
 * Por enquanto fica salvo neste navegador (localStorage); o próximo passo é gravar no
 * Firestore junto com o orçamento (documento à parte, por causa do limite de 1 MB).
 */

const keyOf = (orcamentoId: string) => `orcaobra.desenho.${orcamentoId}`

function normalizeElement(el: ElementRecord, levels: Level[]): ElementRecord {
  const levelId = el.placement?.levelId ?? levels[0]?.id ?? 'lvl_default'
  return {
    ...el,
    placement: {
      levelId,
      offset: el.placement?.offset ?? 0,
    },
  }
}

export function normalizeProject(project: Project): Project {
  const levels =
    project.document.levels?.length > 0
      ? project.document.levels
      : createDefaultLevels()
  return {
    ...project,
    document: {
      ...project.document,
      levels,
      elements: migrateSiteTapume(
        (project.document.elements ?? []).map((el) => normalizeElement(el as ElementRecord, levels)),
      ),
      version: project.document.version ?? 1,
    },
  }
}

export function createEmptyDocument(): ProjectDocument {
  return { elements: [], levels: createDefaultLevels(), version: 1 }
}

export function createProjectMeta(partial: {
  name: string
  client?: string
  city?: string
  state?: string
  notes?: string
  ownerId: string
}): ProjectMeta {
  const now = Date.now()
  return {
    id: createId('proj'),
    name: partial.name,
    client: partial.client ?? '',
    city: partial.city ?? '',
    state: partial.state ?? '',
    builtArea: 0,
    estimatedTotal: 0,
    notes: partial.notes ?? '',
    ownerId: partial.ownerId,
    createdAt: now,
    updatedAt: now,
  }
}

export const projectService = {
  /** The drawing of an orçamento, or null when it was never drawn. */
  async get(orcamentoId: string): Promise<Project | null> {
    const raw = localStorage.getItem(keyOf(orcamentoId))
    if (!raw) return null
    try {
      return normalizeProject(JSON.parse(raw) as Project)
    } catch {
      return null
    }
  },

  /** Opens the orçamento's drawing, creating an empty one the first time. */
  async open(orcamentoId: string, meta: { name: string; client?: string; ownerId: string }): Promise<Project> {
    const existing = await projectService.get(orcamentoId)
    if (existing) return { ...existing, meta: { ...existing.meta, name: meta.name, client: meta.client ?? existing.meta.client } }
    const project = normalizeProject({
      meta: { ...createProjectMeta(meta), id: orcamentoId },
      document: createEmptyDocument(),
    })
    await projectService.save(project)
    return project
  },

  async save(project: Project): Promise<void> {
    const next: Project = { ...project, meta: { ...project.meta, updatedAt: Date.now() } }
    localStorage.setItem(keyOf(next.meta.id), JSON.stringify(next))
  },
}
