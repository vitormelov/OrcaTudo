import type { ElementRecord, Vec2 } from '@/types'

export type HistoryCommand =
  | { type: 'setElements'; before: ElementRecord[]; after: ElementRecord[] }
  | { type: 'moveUnderlay'; id: string; before: Vec2; after: Vec2 }
  | { type: 'noop' }

/** What an undo or redo puts back */
export type HistoryStep = { elements: ElementRecord[] } | { underlayId: string; position: Vec2 }

function stepOf(cmd: Exclude<HistoryCommand, { type: 'noop' }>, side: 'before' | 'after'): HistoryStep {
  if (cmd.type === 'moveUnderlay') return { underlayId: cmd.id, position: cmd[side] }
  return { elements: structuredClone(cmd[side]) }
}

const MAX_HISTORY = 80

export class HistoryManager {
  private undoStack: HistoryCommand[] = []
  private redoStack: HistoryCommand[] = []

  push(command: HistoryCommand) {
    if (command.type === 'noop') return
    this.undoStack.push(command)
    if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift()
    this.redoStack = []
  }

  canUndo() {
    return this.undoStack.length > 0
  }

  canRedo() {
    return this.redoStack.length > 0
  }

  undo(): HistoryStep | null {
    const cmd = this.undoStack.pop()
    if (!cmd || cmd.type === 'noop') return null
    this.redoStack.push(cmd)
    return stepOf(cmd, 'before')
  }

  redo(): HistoryStep | null {
    const cmd = this.redoStack.pop()
    if (!cmd || cmd.type === 'noop') return null
    this.undoStack.push(cmd)
    return stepOf(cmd, 'after')
  }

  clear() {
    this.undoStack = []
    this.redoStack = []
  }
}

export const historyManager = new HistoryManager()
