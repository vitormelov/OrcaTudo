import type { Composicao, Insumo } from '@/types'

/*
 * Instalações (MEP): each system has its points (one click: tomada, registro, câmera…) and
 * its runs (drawn segment by segment: eletroduto, tubo, cabo…). Prices are reference
 * values for the test catalog, like the rest of it.
 */

export interface MepPointKind {
  id: string
  label: string
  /** Material/equipment cost of one point, R$ */
  price: number
  /** Labor hours of the system's professional per point */
  hours: number
  /** Default height above the floor, m (ceiling items sit near the ceiling) */
  height: number
  /** How it looks: small box on the wall, disc on the ceiling, cabinet, tank… */
  shape: 'caixa' | 'teto' | 'armario' | 'piso' | 'tanque' | 'aparelho' | 'mastro'
}

export interface MepRunKind {
  id: string
  label: string
  /** R$ per metre */
  price: number
  /** Labor hours per metre */
  hours: number
  /** Outside diameter drawn, m */
  diameter: number
  /** Default height above the floor, m */
  height: number
  /** How it looks: corrugated conduit, rigid pipe with couplings, open tray, rectangular duct… */
  look: 'corrugado' | 'rigido' | 'tubo' | 'calha' | 'meia_cana' | 'duto' | 'isolado' | 'cabo'
  /** Market colour (yellow conduíte, brown PVC, green PPR, red fire main…) */
  color: string
}

export interface MepSystem {
  label: string
  color: string
  /** Professional (insumo code) */
  labor: string
  points: MepPointKind[]
  runs: MepRunKind[]
}

/** Market look of each run kind */
const LOOKS: Record<string, Pick<MepRunKind, 'look' | 'color'>> = {
  eletroduto_20: { look: 'corrugado', color: '#f2c218' },
  eletroduto_25: { look: 'corrugado', color: '#f08a1c' },
  eletroduto_32: { look: 'rigido', color: '#3f3f46' },
  eletrocalha: { look: 'calha', color: '#b9bec5' },
  pvc_25: { look: 'rigido', color: '#8a5a2b' },
  pvc_32: { look: 'rigido', color: '#8a5a2b' },
  pvc_50: { look: 'rigido', color: '#8a5a2b' },
  ppr_25: { look: 'rigido', color: '#3d9a50' },
  esgoto_40: { look: 'rigido', color: '#f1f1f1' },
  esgoto_50: { look: 'rigido', color: '#f1f1f1' },
  esgoto_100: { look: 'rigido', color: '#f1f1f1' },
  ventilacao_50: { look: 'rigido', color: '#f1f1f1' },
  condutor_75: { look: 'rigido', color: '#e8e8e8' },
  condutor_100: { look: 'rigido', color: '#e8e8e8' },
  calha: { look: 'meia_cana', color: '#b9bec5' },
  frigorigena: { look: 'isolado', color: '#1f1f1f' },
  dreno: { look: 'tubo', color: '#f4f4f4' },
  duto: { look: 'duto', color: '#c3c8ce' },
  cftv_utp: { look: 'rigido', color: '#9ca3af' },
  aco_65: { look: 'rigido', color: '#c41e1e' },
  aco_25: { look: 'rigido', color: '#c41e1e' },
  alarme_cabo: { look: 'rigido', color: '#d94b4b' },
  cabo_som: { look: 'rigido', color: '#9ca3af' },
  utp: { look: 'rigido', color: '#9ca3af' },
  cobre_35: { look: 'cabo', color: '#b87333' },
  cobre_50: { look: 'cabo', color: '#b87333' },
  cobre_15: { look: 'tubo', color: '#c27a3e' },
  cobre_22: { look: 'tubo', color: '#c27a3e' },
  cabo_alarme: { look: 'rigido', color: '#9ca3af' },
}

const P = (id: string, label: string, price: number, hours: number, height: number, shape: MepPointKind['shape'] = 'caixa'): MepPointKind => ({ id, label, price, hours, height, shape })
const R = (id: string, label: string, price: number, hours: number, diameter: number, height: number): MepRunKind => ({ id, label, price, hours, diameter, height, ...(LOOKS[id] ?? { look: 'tubo', color: '#9ca3af' }) })

export const MEP_SYSTEMS = {
  eletrica: {
    label: 'Elétrica',
    color: '#f59e0b',
    labor: 'MO.009',
    points: [
      P('tomada', 'Tomada baixa 2P+T 10 A', 28, 0.5, 0.3),
      P('tomada_media', 'Tomada média 2P+T 10 A (1,10 m)', 28, 0.5, 1.1),
      P('tomada_alta', 'Tomada alta 2P+T 20 A (2,20 m)', 34, 0.6, 2.2),
      P('interruptor', 'Interruptor simples', 22, 0.4, 1.1),
      P('interruptor_paralelo', 'Interruptor paralelo (three-way)', 36, 0.6, 1.1),
      P('ponto_luz', 'Ponto de luz no teto com luminária LED', 85, 0.8, 2.75, 'teto'),
      P('arandela', 'Arandela (ponto de luz na parede)', 70, 0.7, 2.0),
      P('chuveiro_eletrico', 'Ponto de chuveiro elétrico 220 V (circuito exclusivo)', 120, 1.2, 2.2),
      P('quadro', 'Quadro de distribuição 24 disjuntores', 950, 8, 1.5, 'armario'),
      P('medidor', 'Padrão de entrada com medidor (concessionária)', 1800, 12, 1.5, 'armario'),
    ],
    runs: [
      R('eletroduto_20', 'Eletroduto PVC flexível 20 mm com fiação 2,5 mm²', 6.5, 0.15, 0.025, 2.8),
      R('eletroduto_25', 'Eletroduto PVC flexível 25 mm com fiação 4 mm²', 8.5, 0.18, 0.03, 2.8),
      R('eletroduto_32', 'Eletroduto PVC rígido 32 mm com alimentador 10 mm²', 22, 0.25, 0.04, 2.8),
      R('eletrocalha', 'Eletrocalha perfurada 100 × 50 mm', 68, 0.35, 0.1, 2.9),
    ],
  },
  hidraulica: {
    label: 'Hidráulica (água fria e quente)',
    color: '#2563eb',
    labor: 'MO.010',
    points: [
      P('ponto_agua', 'Ponto de água fria (joelho, conexões e teste)', 45, 1, 0.6),
      P('ponto_agua_quente', 'Ponto de água quente em PPR', 75, 1.3, 0.6),
      P('registro', 'Registro de gaveta 3/4" com acabamento', 95, 0.8, 1.0),
      P('torneira', 'Torneira de parede', 85, 0.5, 1.1),
      P('chuveiro', 'Ponto de chuveiro com misturador', 180, 1.5, 2.1),
      P('hidrometro', 'Kit cavalete com hidrômetro', 420, 4, 0.6, 'armario'),
      P('reservatorio', "Caixa d'água de polietileno 1.000 l", 650, 4, 0, 'tanque'),
      P('aquecedor', 'Aquecedor a gás de passagem', 2200, 4, 1.6, 'aparelho'),
    ],
    runs: [
      R('pvc_25', 'Tubo PVC soldável 25 mm com conexões', 9, 0.2, 0.032, 0.6),
      R('pvc_32', 'Tubo PVC soldável 32 mm com conexões', 13, 0.22, 0.04, 0.6),
      R('pvc_50', 'Tubo PVC soldável 50 mm com conexões', 24, 0.28, 0.06, 2.8),
      R('ppr_25', 'Tubo PPR 25 mm para água quente com conexões', 22, 0.25, 0.032, 0.6),
    ],
  },
  sanitario: {
    label: 'Sanitário (esgoto)',
    color: '#92400e',
    labor: 'MO.010',
    points: [
      P('vaso', 'Bacia sanitária com caixa acoplada', 650, 3, 0, 'piso'),
      P('lavatorio', 'Lavatório com coluna, sifão e válvula', 380, 2, 0.8, 'aparelho'),
      P('pia', 'Pia de cozinha (ponto de esgoto com sifão)', 120, 1.5, 0.6),
      P('ralo', 'Ralo sifonado 100 mm com grelha', 45, 0.8, 0, 'piso'),
      P('caixa_sifonada', 'Caixa sifonada 150 × 150 mm', 75, 1, 0, 'piso'),
      P('caixa_inspecao', 'Caixa de inspeção 60 × 60 cm em alvenaria', 320, 4, 0, 'piso'),
      P('caixa_gordura', 'Caixa de gordura em alvenaria', 380, 4, 0, 'piso'),
      P('fossa', 'Fossa séptica e filtro anaeróbio (conjunto)', 4800, 24, 0, 'tanque'),
    ],
    runs: [
      R('esgoto_40', 'Tubo PVC esgoto 40 mm com conexões', 11, 0.2, 0.04, 0),
      R('esgoto_50', 'Tubo PVC esgoto 50 mm com conexões', 14, 0.22, 0.05, 0),
      R('esgoto_100', 'Tubo PVC esgoto 100 mm com conexões', 28, 0.3, 0.1, 0),
      R('ventilacao_50', 'Coluna de ventilação PVC 50 mm', 14, 0.22, 0.05, 1.5),
    ],
  },
  pluvial: {
    label: 'Águas pluviais',
    color: '#0891b2',
    labor: 'MO.010',
    points: [
      P('ralo_calha', 'Ralo hemisférico de calha 100 mm', 55, 0.6, 2.9),
      P('caixa_areia', 'Caixa de areia 60 × 60 cm com grelha', 300, 4, 0, 'piso'),
      P('cisterna', 'Cisterna de aproveitamento de chuva 5.000 l', 3600, 16, 0, 'tanque'),
    ],
    runs: [
      R('condutor_75', 'Condutor vertical PVC 75 mm', 22, 0.25, 0.075, 1.5),
      R('condutor_100', 'Tubo PVC 100 mm para águas pluviais', 30, 0.3, 0.1, 0),
      R('calha', 'Calha em chapa galvanizada corte 33 cm', 85, 0.5, 0.15, 2.9),
    ],
  },
  climatizacao: {
    label: 'Climatização',
    color: '#0d9488',
    labor: 'MO.012',
    points: [
      P('split_9', 'Ar-condicionado split 9.000 BTU/h instalado', 2300, 6, 2.2, 'aparelho'),
      P('split_12', 'Ar-condicionado split 12.000 BTU/h instalado', 2700, 6, 2.2, 'aparelho'),
      P('split_18', 'Ar-condicionado split 18.000 BTU/h instalado', 3600, 7, 2.2, 'aparelho'),
      P('split_24', 'Ar-condicionado split 24.000 BTU/h instalado', 4500, 8, 2.2, 'aparelho'),
      P('cassete', 'Ar-condicionado cassete 36.000 BTU/h instalado', 9800, 12, 2.75, 'teto'),
      P('condensadora', 'Base e suporte para condensadora', 180, 1.5, 0, 'aparelho'),
      P('exaustor', 'Exaustor de banheiro com duto', 180, 1, 2.3),
    ],
    runs: [
      R('frigorigena', 'Tubulação frigorígena de cobre 1/4" + 3/8" isolada', 95, 0.5, 0.06, 2.6),
      R('dreno', 'Dreno em PVC 20 mm', 7, 0.12, 0.025, 2.5),
      R('duto', 'Duto de ar em chapa galvanizada (seção média 30 × 20 cm)', 160, 0.8, 0.3, 2.9),
    ],
  },
  cftv: {
    label: 'CFTV (câmeras)',
    color: '#4f46e5',
    labor: 'MO.013',
    points: [
      P('camera_dome', 'Câmera dome IP 2 MP', 380, 1.5, 2.75, 'teto'),
      P('camera_bullet', 'Câmera bullet IP externa 2 MP', 450, 1.5, 2.8),
      P('nvr', 'Gravador NVR 16 canais com HD 2 TB', 1800, 3, 1.5, 'armario'),
    ],
    runs: [R('cftv_utp', 'Eletroduto 25 mm com cabo UTP cat. 6', 12, 0.15, 0.03, 2.8)],
  },
  incendio: {
    label: 'Combate a incêndio',
    color: '#dc2626',
    labor: 'MO.010',
    points: [
      P('extintor_pqs', 'Extintor PQS 4 kg com suporte e sinalização', 240, 0.5, 1.6),
      P('extintor_co2', 'Extintor CO₂ 6 kg com suporte e sinalização', 650, 0.5, 1.6),
      P('hidrante', 'Abrigo de hidrante com mangueira 30 m e esguicho', 1900, 6, 1.3, 'armario'),
      P('sprinkler', 'Chuveiro automático (sprinkler)', 85, 0.8, 2.75, 'teto'),
      P('detector', 'Detector de fumaça endereçável', 160, 0.6, 2.75, 'teto'),
      P('acionador', 'Acionador manual com sirene', 220, 0.8, 1.2),
      P('luz_emergencia', 'Luminária de emergência LED', 95, 0.5, 2.2),
      P('placa', 'Placa de sinalização fotoluminescente', 35, 0.2, 1.8),
      P('central_incendio', 'Central de alarme de incêndio', 2200, 4, 1.5, 'armario'),
      P('bomba', 'Conjunto motobomba de incêndio', 6500, 16, 0, 'aparelho'),
    ],
    runs: [
      R('aco_65', 'Tubo de aço galvanizado 2 ½" (65 mm) pintado de vermelho', 165, 0.6, 0.075, 2.8),
      R('aco_25', 'Tubo de aço galvanizado 1" (25 mm) para sprinklers', 70, 0.4, 0.033, 2.8),
      R('alarme_cabo', 'Eletroduto 20 mm com cabo de alarme de incêndio', 10, 0.12, 0.025, 2.8),
    ],
  },
  som: {
    label: 'Sonorização',
    color: '#9333ea',
    labor: 'MO.013',
    points: [
      P('caixa_teto', 'Caixa de som de embutir no teto', 320, 1, 2.75, 'teto'),
      P('caixa_parede', 'Caixa acústica de parede', 450, 1, 2.2),
      P('controle_volume', 'Controle de volume de parede', 120, 0.5, 1.1),
      P('amplificador', 'Amplificador / receiver', 1800, 2, 1.5, 'armario'),
    ],
    runs: [R('cabo_som', 'Eletroduto 20 mm com cabo paralelo 2 × 1,5 mm²', 9, 0.12, 0.025, 2.8)],
  },
  dados: {
    label: 'Telefonia e dados',
    color: '#16a34a',
    labor: 'MO.013',
    points: [
      P('ponto_rede', 'Ponto de rede RJ45 cat. 6', 95, 0.8, 0.3),
      P('ponto_tv', 'Ponto de TV (coaxial)', 70, 0.6, 0.3),
      P('wifi', 'Access point Wi-Fi no teto', 650, 1, 2.75, 'teto'),
      P('rack', 'Rack 12U com patch panel e switch', 3200, 6, 1.5, 'armario'),
    ],
    runs: [R('utp', 'Eletroduto 25 mm com cabo UTP cat. 6', 12, 0.15, 0.03, 2.8)],
  },
  spda: {
    label: 'SPDA (para-raios) e aterramento',
    color: '#57534e',
    labor: 'MO.009',
    points: [
      P('captor', 'Captor Franklin com mastro', 680, 4, 3, 'mastro'),
      P('haste', 'Haste de aterramento 5/8" × 2,4 m com caixa de inspeção', 180, 1.5, 0, 'piso'),
      P('bep', 'Barramento de equipotencialização (BEP)', 280, 2, 0.3, 'armario'),
    ],
    runs: [
      R('cobre_35', 'Cabo de cobre nu 35 mm² (descida / malha)', 38, 0.25, 0.02, 3),
      R('cobre_50', 'Cabo de cobre nu 50 mm² (malha de aterramento)', 52, 0.3, 0.02, 0),
    ],
  },
  gas: {
    label: 'Gás',
    color: '#ca8a04',
    labor: 'MO.010',
    points: [
      P('ponto_gas', 'Ponto de gás para fogão com registro', 120, 1.5, 0.6),
      P('abrigo_glp', 'Abrigo de GLP para 2 botijões P-45', 2500, 8, 0, 'armario'),
      P('medidor_gas', 'Abrigo com medidor de gás natural', 900, 4, 1.0, 'armario'),
    ],
    runs: [
      R('cobre_15', 'Tubo de cobre classe A 15 mm para gás', 48, 0.3, 0.018, 0.6),
      R('cobre_22', 'Tubo de cobre classe A 22 mm para gás', 65, 0.35, 0.025, 0.6),
    ],
  },
  seguranca: {
    label: 'Alarme, interfone e acesso',
    color: '#db2777',
    labor: 'MO.013',
    points: [
      P('sensor', 'Sensor de presença infravermelho', 110, 0.6, 2.2),
      P('central_alarme', 'Central de alarme monitorável', 900, 3, 1.5, 'armario'),
      P('interfone', 'Porteiro eletrônico / interfone', 750, 2, 1.5),
      P('acesso', 'Leitor de controle de acesso com fechadura eletroímã', 1600, 4, 1.2),
      P('cerca', 'Central de cerca elétrica', 650, 3, 1.5, 'armario'),
    ],
    runs: [R('cabo_alarme', 'Eletroduto 20 mm com cabo de alarme 4 vias', 8, 0.12, 0.025, 2.8)],
  },
} satisfies Record<string, MepSystem>

export type MepSystemId = keyof typeof MEP_SYSTEMS
export const MEP_SYSTEM_IDS = Object.keys(MEP_SYSTEMS) as MepSystemId[]

const pad = (n: number) => String(n).padStart(3, '0')
const sysNo = (s: MepSystemId) => MEP_SYSTEM_IDS.indexOf(s) + 1

/** Composition code of a point (10.SSS.0NN) or run (10.SSS.1NN) */
export function mepPointCode(s: MepSystemId, kind: string) {
  const i = MEP_SYSTEMS[s].points.findIndex((p) => p.id === kind)
  return `10.${pad(sysNo(s))}.${pad(Math.max(0, i) + 1)}`
}
export function mepRunCode(s: MepSystemId, kind: string) {
  const i = (MEP_SYSTEMS[s].runs as MepRunKind[]).findIndex((r) => r.id === kind)
  return `10.${pad(sysNo(s))}.${pad(Math.max(0, i) + 101)}`
}

const ORIGIN = 'SEINFRA (fictício)'

/** Insumos and composições of every point and run, in the catalog's format. */
export function mepCatalog(): { insumos: Insumo[]; composicoes: Composicao[] } {
  const insumos: Insumo[] = [
    { code: 'MO.012', description: 'Técnico em refrigeração', unit: 'h', type: 'mao_de_obra', price: 32.0 },
    { code: 'MO.013', description: 'Técnico em sistemas eletrônicos (CFTV, som, dados, alarme)', unit: 'h', type: 'mao_de_obra', price: 31.0 },
  ]
  const composicoes: Composicao[] = []
  for (const s of MEP_SYSTEM_IDS) {
    const sys: MepSystem = MEP_SYSTEMS[s]
    for (const p of sys.points) {
      const code = mepPointCode(s, p.id)
      const mat = `MI.${code.slice(3)}`
      insumos.push({ code: mat, description: p.label, unit: 'un', type: 'material', price: p.price })
      composicoes.push({
        code,
        description: `${p.label} — instalado`,
        origin: ORIGIN,
        unit: 'un',
        items: [
          { insumo: mat, coef: 1 },
          { insumo: sys.labor, coef: p.hours },
          { insumo: 'MO.002', coef: Math.round(p.hours * 50) / 100 },
        ],
      })
    }
    for (const r of sys.runs) {
      const code = mepRunCode(s, r.id)
      const mat = `MI.${code.slice(3)}`
      insumos.push({ code: mat, description: r.label, unit: 'm', type: 'material', price: r.price })
      composicoes.push({
        code,
        description: `${r.label} — instalado`,
        origin: ORIGIN,
        unit: 'm',
        items: [
          { insumo: mat, coef: 1.05 },
          { insumo: sys.labor, coef: r.hours },
          { insumo: 'MO.002', coef: Math.round(r.hours * 50) / 100 },
        ],
      })
    }
  }
  return { insumos, composicoes }
}

/** Tool ids: points `mep.<system>.<kind>`, runs `mep.<system>.run.<kind>` */
export const mepPointToolId = (s: MepSystemId, kind: string) => `mep.${s}.${kind}`
export const mepRunToolId = (s: MepSystemId, kind: string) => `mep.${s}.run.${kind}`
export const MEP_RUN_TOOL_IDS: string[] = MEP_SYSTEM_IDS.flatMap((s) => (MEP_SYSTEMS[s].runs as MepRunKind[]).map((r) => mepRunToolId(s, r.id)))
