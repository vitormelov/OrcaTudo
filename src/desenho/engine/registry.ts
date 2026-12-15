import type { BudgetRule, ElementModule, ModelCheck, ToolDefinition } from '@/engine/types'

const modules = new Map<string, ElementModule>()
const tools = new Map<string, ToolDefinition>()
const rules = new Map<string, BudgetRule>()
const checks: ModelCheck[] = []

export const registry = {
  register(module: ElementModule) {
    if (modules.has(module.type)) {
      console.warn(`[engine] Module "${module.type}" already registered, overwriting`)
    }
    modules.set(module.type, module)
    for (const tool of module.tools ?? []) {
      tools.set(tool.id, tool)
    }
  },

  registerTool(tool: ToolDefinition) {
    tools.set(tool.id, tool)
  },

  registerRule(rule: BudgetRule) {
    rules.set(rule.id, rule)
  },

  registerCheck(check: ModelCheck) {
    checks.push(check)
  },

  get(type: string): ElementModule | undefined {
    return modules.get(type)
  },

  getOrThrow(type: string): ElementModule {
    const mod = modules.get(type)
    if (!mod) throw new Error(`[engine] Unknown element type: ${type}`)
    return mod
  },

  all(): ElementModule[] {
    return Array.from(modules.values()).filter((m) => !m.type.startsWith('__'))
  },

  getTool(id: string): ToolDefinition | undefined {
    return tools.get(id)
  },

  allTools(): ToolDefinition[] {
    return Array.from(tools.values())
  },

  rules(): BudgetRule[] {
    return Array.from(rules.values())
  },

  checks(): ModelCheck[] {
    return checks
  },

  clear() {
    modules.clear()
    tools.clear()
    rules.clear()
    checks.length = 0
  },
}
