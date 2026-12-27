/*
 * Onde o desenho de cada orçamento fica guardado neste navegador. Separado de projects.ts
 * para o resto do site poder consultar sem baixar o editor.
 */
export const drawingKey = (orcamentoId: string) => `orcaobra.desenho.${orcamentoId}`

/** Quantos objetos o desenho deste orçamento tem e quando foi salvo; null = nada desenhado. */
export function drawingSummary(orcamentoId: string): { objetos: number; salvoEm: number } | null {
  try {
    const project = JSON.parse(localStorage.getItem(drawingKey(orcamentoId)) ?? 'null')
    const objetos = project?.document?.elements?.length ?? 0
    return objetos > 0 ? { objetos, salvoEm: Number(project.meta?.updatedAt) || 0 } : null
  } catch {
    return null
  }
}
