type SaveFn = () => Promise<void> | void

export class PersistenceBridge {
  private timer: ReturnType<typeof setTimeout> | null = null
  private pending = false
  private saving = false
  private debounceMs: number
  private saveFn: SaveFn | null = null
  private onStatus: ((status: 'idle' | 'saving' | 'saved' | 'error') => void) | null = null

  constructor(debounceMs = 400) {
    this.debounceMs = debounceMs
  }

  configure(saveFn: SaveFn, onStatus?: (status: 'idle' | 'saving' | 'saved' | 'error') => void) {
    this.saveFn = saveFn
    this.onStatus = onStatus ?? null
  }

  schedule() {
    this.pending = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = setTimeout(() => void this.flush(), this.debounceMs)
  }

  async flush() {
    if (!this.saveFn || this.saving) return
    if (!this.pending) return
    this.pending = false
    this.saving = true
    this.onStatus?.('saving')
    try {
      await this.saveFn()
      this.onStatus?.('saved')
    } catch (err) {
      console.error('[persistence]', err)
      this.onStatus?.('error')
    } finally {
      this.saving = false
      if (this.pending) this.schedule()
    }
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer)
    this.saveFn = null
  }
}

export const persistenceBridge = new PersistenceBridge(400)
