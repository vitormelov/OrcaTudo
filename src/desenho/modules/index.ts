import { registry } from '@/engine/registry'
import { floorModule } from '@/modules/floor'
import { wallModule } from '@/modules/wall'
import { ceilingModule, createCeilingFromFloor } from '@/modules/ceiling'
import { doorModule, windowModule } from '@/modules/door'
import { footingModule } from '@/modules/structure/footing'
import { columnModule } from '@/modules/structure/column'
import { beamModule } from '@/modules/structure/beam'
import { slabModule } from '@/modules/structure/slab'
import { pileModule } from '@/modules/structure/pile'
import { siteModule } from '@/modules/site'
import { excavationModule } from '@/modules/site/excavation'
import { facilityModule, locacaoModule, roadModule } from '@/modules/site/canteiro'
import { tapumeOpeningModule } from '@/modules/site/tapumeGate'
import { tapumeModule } from '@/modules/site/tapume'
import { treeModule } from '@/modules/site/tree'
import { yardModule } from '@/modules/site/yard'
import { parkingSpotModule } from '@/modules/site/parking'
import { registerBudgetRules } from '@/modules/rules'
import { copyRevitTool, copyTool, moveRevitTool } from '@/modules/copy'
import { alignTool } from '@/modules/align'
import { calibrateTool, moveUnderlayTool } from '@/modules/underlay/tools'
import type { ToolDefinition } from '@/engine/types'
import { distance2, rectangleFromCorners } from '@/geometry/polygon'
import { segmentCoveredByWall } from '@/geometry/wall'
import { useEditorStore, type NewElement } from '@/store/editorStore'
import { acceptDrawClick } from '@/utils/drawGuard'
import type { Vec2 } from '@/types'
import { openEditor } from '@/components/edit/elementEditorStore'
import { mepPointModule, mepRunModule } from '@/modules/mep'
import { pavingModule } from '@/modules/site/paving'

/** Minimum room side (m) */
const MIN_ROOM_SIDE = 0.5

function createRoom(a: Vec2, b: Vec2) {
  const store = useEditorStore.getState()
  const width = Math.abs(b[0] - a[0])
  const depth = Math.abs(b[1] - a[1])
  if (width < MIN_ROOM_SIDE || depth < MIN_ROOM_SIDE) {
    store.notify('Cômodo pequeno demais — mínimo 0,50 m de lado')
    return
  }

  const corners = rectangleFromCorners(a, b)
  const levelWalls = store.elements.filter(
    (e) => e.type === 'wall' && e.placement.levelId === store.activeLevelId,
  )
  const floorCount = store.elements.filter((e) => e.type === 'floor').length + 1
  let wallCount = levelWalls.length
  const batch: NewElement[] = [
    floorModule.create({
      name: floorModule.defaultName(floorCount),
      props: { vertices: corners },
    }),
  ]
  let shared = 0
  for (let i = 0; i < 4; i++) {
    const start = corners[i]
    const end = corners[(i + 1) % 4]
    // Adjacent rooms share walls — don't bill the same wall twice.
    if (segmentCoveredByWall(start, end, levelWalls)) {
      shared++
      continue
    }
    wallCount++
    batch.push(
      wallModule.create({ name: wallModule.defaultName(wallCount), props: { start, end } }),
    )
  }
  store.addElements(batch)
  if (shared > 0) {
    store.notify(`${shared} parede(s) já existente(s) reaproveitada(s)`)
  }
}

const builtinTools: ToolDefinition[] = [
  {
    id: 'select',
    label: 'Selecionar',
    icon: 'select',
    onPointerDown: (event) => {
      const store = useEditorStore.getState()
      if (event.elementId) store.selectOne(event.elementId)
      else store.selectOne(null)
    },
  },
  {
    id: 'room.draw',
    label: 'Cômodo',
    icon: 'room',
    onPointerDown: (event) => {
      if (!acceptDrawClick(event.snapped, 150)) return
      const store = useEditorStore.getState()
      const first = store.draftVertices[0]
      if (!first) {
        store.setDraftVertices([event.snapped])
        return
      }
      store.setDraftVertices([])
      createRoom(first, event.snapped)
    },
  },
  {
    id: 'measure',
    label: 'Medir',
    icon: 'measure',
    onPointerDown: (event) => {
      if (!acceptDrawClick(event.snapped, 200)) return
      const store = useEditorStore.getState()
      // A third click starts a new measurement.
      const prev = store.measurePoints.length >= 2 ? [] : store.measurePoints
      const pts = [...prev, event.snapped]
      if (pts.length >= 2) {
        store.setMeasurePoints([pts[0], pts[1]])
        store.setMeasureDistance(distance2(pts[0], pts[1]))
      } else {
        store.setMeasurePoints(pts)
        store.setMeasureDistance(null)
      }
    },
  },
  {
    id: 'delete',
    label: 'Apagar',
    icon: 'delete',
    onPointerDown: (event) => {
      // Only delete what was clicked — clicking empty space must never delete the selection.
      if (event.elementId) useEditorStore.getState().deleteElements([event.elementId])
    },
  },
  {
    id: 'edit',
    label: 'Editar',
    icon: 'edit',
    onPointerDown: (event) => {
      if (event.elementId) openEditor(event.elementId)
    },
  },
]

let registered = false

export function registerAllModules() {
  if (registered) return
  registry.clear()
  registry.register(floorModule)
  registry.register(wallModule)
  registry.register(ceilingModule)
  registry.register(doorModule)
  registry.register(windowModule)
  registry.register(mepPointModule)
  registry.register(pavingModule)
  registry.register(mepRunModule)
  registry.register(footingModule)
  registry.register(columnModule)
  registry.register(beamModule)
  registry.register(slabModule)
  registry.register(pileModule)
  registry.register(siteModule)
  registry.register(excavationModule)
  registry.register(facilityModule)
  registry.register(roadModule)
  registry.register(tapumeModule)
  registry.register(tapumeOpeningModule)
  registry.register(treeModule)
  registry.register(yardModule)
  registry.register(parkingSpotModule)
  registry.register(locacaoModule)
  registerBudgetRules()
  for (const tool of builtinTools) {
    registry.registerTool(tool)
  }
  registry.registerTool(copyTool)
  registry.registerTool(copyRevitTool)
  registry.registerTool(moveRevitTool)
  registry.registerTool(alignTool)
  registry.registerTool(calibrateTool)
  registry.registerTool(moveUnderlayTool)
  registered = true
}

export function tryCreateCeilingFromSelection() {
  const store = useEditorStore.getState()
  const floor = store.elements.find(
    (e) => store.selectedIds.includes(e.id) && e.type === 'floor',
  )
  if (floor) createCeilingFromFloor(floor)
}

export { builtinTools }
