import type { ElementRecord } from '@/types'

export type HistoryCommand =
  | { type: 'setElements'; before: ElementRecord[]; after: ElementRecord[] }
  | { type: 'noop' }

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

  undo(): ElementRecord[] | null {
    const cmd = this.undoStack.pop()
    if (!cmd || cmd.type === 'noop') return null
    this.redoStack.push(cmd)
    return structuredClone(cmd.before)
  }

  redo(): ElementRecord[] | null {
    const cmd = this.redoStack.pop()
    if (!cmd || cmd.type === 'noop') return null
    this.undoStack.push(cmd)
    return structuredClone(cmd.after)
  }

  clear() {
    this.undoStack = []
    this.redoStack = []
  }
}

export const historyManager = new HistoryManager()
