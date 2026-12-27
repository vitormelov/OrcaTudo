/**
 * De-para: serviço que o desenho gera → composição SEINFRA (028) sugerida.
 *
 * PROPOSTA PARA REVISÃO — nada aqui foi confirmado pelo orçamentista ainda.
 * A tabela legível, com descrição, unidade e preço de cada lado, fica em
 * docs/desenho/mapa-composicoes.md (gerada a partir deste arquivo).
 *
 * confianca:
 *  - 'boa'        mesma coisa, mesma unidade; pode usar direto
 *  - 'aproximada' serviço parecido (outra bitola, outro acabamento, outro
 *                 material); serve até a empresa ter a própria
 *  - 'propria'    a SEINFRA não tem; vira composição própria da empresa
 *
 * fator: quando a unidade do desenho difere da SEINFRA, a quantidade do
 * desenho é multiplicada por ele (ex.: lastro e = 5 cm em m² → m³ = × 0,05).
 */
export type Confianca = 'boa' | 'aproximada' | 'propria'

export interface MapaComposicao {
  /** código do serviço no desenho (catálogo interno do editor) */
  desenho: string
  /** código da composição SEINFRA sugerida; null quando é composição própria */
  seinfra: string | null
  confianca: Confianca
  fator?: number
  obs?: string
}

export const MAPA_COMPOSICOES: MapaComposicao[] = [
  // ── Canteiro: limpeza, tapume, placa, ligações, locação ──────────────────
  { desenho: '01.001.001', seinfra: 'C4919', confianca: 'boa' },
  { desenho: '01.001.002', seinfra: 'C2102', confianca: 'boa' },
  { desenho: '01.001.010', seinfra: 'C2204', confianca: 'aproximada', obs: 'SEINFRA não separa por diâmetro do tronco' },
  { desenho: '01.001.011', seinfra: 'C2204', confianca: 'aproximada', obs: 'SEINFRA não separa por diâmetro do tronco' },
  { desenho: '01.001.012', seinfra: 'C2204', confianca: 'aproximada', obs: 'SEINFRA não separa por diâmetro do tronco' },
  { desenho: '01.002.001', seinfra: 'C2316', confianca: 'aproximada', obs: 'compensado 6 mm na SEINFRA (desenho: 12 mm); já inclui abertura e portão' },
  { desenho: '01.002.002', seinfra: 'C3974', confianca: 'aproximada', obs: 'chapa de aço galvanizado h = 2 m (desenho: telha trapezoidal h = 2,20 m)' },
  { desenho: '01.002.010', seinfra: null, confianca: 'propria', obs: 'portão avulso não existe; o tapume C2316 já embute portão' },
  { desenho: '01.002.011', seinfra: null, confianca: 'propria' },
  { desenho: '01.002.012', seinfra: null, confianca: 'propria' },
  { desenho: '01.002.013', seinfra: null, confianca: 'propria' },
  { desenho: '01.003.001', seinfra: 'C1937', confianca: 'boa' },
  { desenho: '01.004.001', seinfra: 'C2850', confianca: 'aproximada', obs: 'SEINFRA junta luz, força, telefone e lógica' },
  { desenho: '01.004.010', seinfra: 'C2851', confianca: 'boa' },
  { desenho: '01.005.001', seinfra: 'C1630', confianca: 'boa' },

  // ── Canteiro: barracões, contêineres, vias, centrais ─────────────────────
  { desenho: '01.006.001', seinfra: 'C0369', confianca: 'aproximada', obs: 'SEINFRA só tem barracão aberto por m² (ou escritório A1–A5 por unidade)' },
  { desenho: '01.006.010', seinfra: 'C1622', confianca: 'aproximada', obs: 'ligação provisória de água e sanitário; não inclui as louças' },
  { desenho: '01.007.001', seinfra: 'C4997', confianca: 'aproximada', obs: 'contêiner escritório já com banheiro' },
  { desenho: '01.007.002', seinfra: null, confianca: 'propria', obs: 'SEINFRA só tem o de 6 m (20 pés)' },
  { desenho: '01.007.003', seinfra: 'C4995', confianca: 'boa', obs: '6,00 × 2,35 m: 2 vasos, 1 lavatório, 4 chuveiros' },
  { desenho: '01.007.004', seinfra: 'C4996', confianca: 'aproximada', obs: '4 vasos, 2 lavatórios, mictório; tamanho não informado' },
  { desenho: '01.007.005', seinfra: 'C4994', confianca: 'boa' },
  { desenho: '01.007.006', seinfra: null, confianca: 'propria', obs: 'SEINFRA só tem o de 6 m (20 pés)' },
  { desenho: '01.007.007', seinfra: null, confianca: 'propria' },
  { desenho: '01.007.008', seinfra: null, confianca: 'propria' },
  { desenho: '01.007.020', seinfra: null, confianca: 'propria', obs: 'SEINFRA cobra mobilização por km (C4990/C4991), não por viagem' },
  { desenho: '01.008.001', seinfra: null, confianca: 'propria', obs: 'não há arruamento em brita por m²' },
  { desenho: '01.008.010', seinfra: 'C1847', confianca: 'aproximada', obs: 'piso de concreto fck 13,5 e = 7 cm (desenho: e = 8 cm)' },
  { desenho: '01.009.001', seinfra: null, confianca: 'propria' },
  { desenho: '01.009.010', seinfra: 'C0369', confianca: 'aproximada', obs: 'barracão aberto por m²' },
  { desenho: '01.009.020', seinfra: null, confianca: 'propria', obs: 'locação de equipamento' },
  { desenho: '01.009.030', seinfra: null, confianca: 'propria', obs: 'locação de equipamento' },
  { desenho: '01.009.031', seinfra: null, confianca: 'propria' },
  { desenho: '01.009.040', seinfra: null, confianca: 'propria', obs: 'locação de equipamento' },
  { desenho: '01.009.050', seinfra: 'C3746', confianca: 'aproximada', obs: 'estacionamento coberto com telha de fibrocimento (desenho: telha metálica)' },

  // ── Fundação profunda ────────────────────────────────────────────────────
  { desenho: '02.001.030', seinfra: 'C5221', confianca: 'boa' },
  { desenho: '02.001.040', seinfra: 'C5222', confianca: 'boa' },
  { desenho: '02.001.050', seinfra: 'C5223', confianca: 'boa' },
  { desenho: '02.001.060', seinfra: null, confianca: 'propria', obs: 'SEINFRA pula do Ø50 para o Ø70' },
  { desenho: '02.003.001', seinfra: null, confianca: 'propria' },
  { desenho: '02.004.001', seinfra: null, confianca: 'propria', obs: 'SEINFRA cobra mobilização por km' },
  { desenho: '02.005.001', seinfra: 'C0850', confianca: 'boa', obs: 'concreto pré-misturado fck 25' },
  { desenho: '02.005.010', seinfra: 'C0461', confianca: 'boa' },
  { desenho: '02.006.001', seinfra: null, confianca: 'propria' },

  // ── Movimento de terra e base ────────────────────────────────────────────
  { desenho: '03.001.001', seinfra: 'C1256', confianca: 'boa', obs: 'escavação manual em terra até 2 m' },
  { desenho: '03.001.002', seinfra: 'C1256', confianca: 'boa' },
  { desenho: '03.001.010', seinfra: 'C2921', confianca: 'boa' },
  { desenho: '03.001.020', seinfra: 'C2533', confianca: 'aproximada', obs: 'só o transporte até 5 km; carga e espalhamento à parte' },
  { desenho: '03.001.030', seinfra: 'C4899', confianca: 'boa' },
  { desenho: '03.002.001', seinfra: 'C0837', confianca: 'aproximada', fator: 0.05, obs: 'SEINFRA em m³: área × 0,05' },
  { desenho: '03.003.001', seinfra: 'C0821', confianca: 'aproximada', obs: 'compactação com sapo (descrita para calçamento)' },
  { desenho: '03.003.010', seinfra: 'C1605', confianca: 'aproximada', fator: 0.05, obs: 'SEINFRA em m³: área × 0,05' },
  { desenho: '03.003.020', seinfra: 'C5225', confianca: 'boa' },

  // ── Paredes e revestimentos ──────────────────────────────────────────────
  { desenho: '04.010.001', seinfra: 'C0047', confianca: 'aproximada', obs: 'bloco 9×19×39 (desenho: 9×19×19)' },
  { desenho: '04.010.010', seinfra: 'C3744', confianca: 'boa' },
  { desenho: '04.010.020', seinfra: 'C3614', confianca: 'aproximada', obs: 'tijolo maciço aparente, e = 11 cm' },
  { desenho: '04.010.030', seinfra: 'C4496', confianca: 'aproximada', obs: 'divisória de gesso acartonado 70 mm, sem revestimento' },
  { desenho: '04.010.031', seinfra: 'C4496', confianca: 'aproximada', obs: 'SEINFRA não tem a chapa RU' },
  { desenho: '04.010.040', seinfra: 'C4507', confianca: 'boa' },
  { desenho: '04.020.001', seinfra: 'C0776', confianca: 'boa' },
  { desenho: '04.020.010', seinfra: 'C1213', confianca: 'aproximada', obs: 'emboço misto 1:2:9 e = 20 mm (desenho: 1:2:8)' },
  { desenho: '04.020.020', seinfra: 'C4510', confianca: 'boa', obs: 'o desenho usa este código para gesso na alvenaria E no concreto' },
  { desenho: '04.030.001', seinfra: 'C4446', confianca: 'aproximada', obs: 'porcelanato polido em parede, argamassa pré-fabricada' },
  { desenho: '04.030.002', seinfra: 'C4445', confianca: 'boa', obs: 'cerâmica acima de 30×30 em parede, argamassa pré-fabricada' },
  { desenho: '04.050.001', seinfra: 'C1877', confianca: 'aproximada', obs: 'perfil de alumínio L, T ou U por metro' },
  { desenho: '04.050.002', seinfra: 'C1856', confianca: 'boa', obs: 'faixa de pastilha de 5 a 14 cm' },
  { desenho: '04.050.003', seinfra: 'C1869', confianca: 'aproximada', obs: 'peitoril de granito L = 15 cm (desenho: filete de 5 cm)' },
  { desenho: '04.040.001', seinfra: 'C2666', confianca: 'aproximada', fator: 0.01, obs: 'verga moldada em m³: comprimento × 0,10 × 0,10' },

  // ── Estrutura ────────────────────────────────────────────────────────────
  { desenho: '05.001.001', seinfra: 'C0850', confianca: 'aproximada', obs: 'só o concreto; lançamento e adensamento à parte' },
  { desenho: '05.002.001', seinfra: 'C2827', confianca: 'aproximada', obs: 'compensado resinado 10 mm, 3 usos' },
  { desenho: '05.002.010', seinfra: 'C2827', confianca: 'aproximada' },
  { desenho: '05.002.020', seinfra: 'C2827', confianca: 'aproximada' },
  { desenho: '05.002.030', seinfra: null, confianca: 'propria', obs: 'SEINFRA só tem estrutubo Ø 1,20 m, por metro' },
  { desenho: '05.003.001', seinfra: 'C4151', confianca: 'boa' },
  { desenho: '05.004.001', seinfra: null, confianca: 'propria', obs: 'SEINFRA mede escoramento em m³ ou m²×mês' },
  { desenho: '05.005.001', seinfra: 'C4451', confianca: 'aproximada', obs: 'treliçada para piso, vão 1,81 a 2,80 m' },
  { desenho: '05.006.001', seinfra: 'C4759', confianca: 'aproximada', obs: 'montagem e desmontagem; a locação das cubetas (C4766) é m²×mês' },
  { desenho: '05.006.010', seinfra: 'C4401', confianca: 'aproximada', fator: 1.48, obs: 'SEINFRA em kg: Q-92 ≈ 1,48 kg/m²' },
  { desenho: '05.006.020', seinfra: null, confianca: 'propria' },

  // ── Esquadrias ───────────────────────────────────────────────────────────
  { desenho: '07.001.001', seinfra: 'C1987', confianca: 'aproximada', obs: 'porta interna de cedro lisa 0,80 × 2,10' },
  { desenho: '07.001.010', seinfra: 'C4523', confianca: 'aproximada', obs: 'alumínio anodizado de abrir, sem veneziana' },
  { desenho: '07.010.001', seinfra: 'C4513', confianca: 'aproximada', obs: 'SEM vidro — o vidro entra à parte' },
  { desenho: '07.010.010', seinfra: 'C1518', confianca: 'aproximada', obs: 'maxim-ar em ferro; não há em alumínio' },
  { desenho: '07.020.001', seinfra: 'C1869', confianca: 'boa' },

  // ── Pisos, forros, rodapés ───────────────────────────────────────────────
  { desenho: '08.001.001', seinfra: 'C3001', confianca: 'aproximada', obs: 'cerâmica retificada acima de 30×30, argamassa pré-fabricada' },
  { desenho: '08.001.010', seinfra: 'C3002', confianca: 'boa' },
  { desenho: '08.001.020', seinfra: 'C3450', confianca: 'aproximada', obs: 'cimentado e = 1,5 cm com junta plástica (desenho: 3 cm)' },
  { desenho: '08.002.010', seinfra: 'C2179', confianca: 'boa' },
  { desenho: '08.001.030', seinfra: 'C4504', confianca: 'boa' },
  { desenho: '08.001.040', seinfra: null, confianca: 'propria', obs: 'SEINFRA não tem piso laminado' },
  { desenho: '08.001.050', seinfra: 'C2297', confianca: 'boa' },
  { desenho: '08.001.060', seinfra: 'C4065', confianca: 'aproximada', obs: 'granito cinza e = 2 cm; o preço muda com a cor' },
  { desenho: '08.001.070', seinfra: 'C2234', confianca: 'boa' },
  { desenho: '08.002.020', seinfra: 'C2188', confianca: 'boa', obs: 'regularização 1:3 e = 6 cm, para receber impermeabilização' },
  { desenho: '08.003.001', seinfra: 'C5017', confianca: 'boa', obs: 'manta classe B tipo II' },
  { desenho: '08.003.002', seinfra: 'C5020', confianca: 'boa', obs: 'manta classe B tipo III' },
  { desenho: '08.003.010', seinfra: 'C4722', confianca: 'boa' },
  { desenho: '08.003.020', seinfra: 'C1472', confianca: 'boa' },
  { desenho: '08.003.030', seinfra: 'C5025', confianca: 'boa' },
  { desenho: '08.003.040', seinfra: 'C2829', confianca: 'boa' },
  { desenho: '08.003.050', seinfra: null, confianca: 'propria', obs: 'SEINFRA não tem manta acústica de piso' },
  { desenho: '08.020.030', seinfra: 'C2242', confianca: 'aproximada', obs: 'rodapé de peroba 7 × 1,5 cm' },
  { desenho: '08.020.040', seinfra: 'C4505', confianca: 'boa' },
  { desenho: '08.020.050', seinfra: 'C4001', confianca: 'boa' },
  { desenho: '08.020.060', seinfra: 'C2246', confianca: 'boa' },
  { desenho: '08.010.001', seinfra: 'C4294', confianca: 'boa' },
  { desenho: '08.010.010', seinfra: 'C4468', confianca: 'boa' },
  { desenho: '08.020.001', seinfra: null, confianca: 'propria' },
  { desenho: '08.020.010', seinfra: null, confianca: 'propria' },
  { desenho: '08.020.020', seinfra: 'C2245', confianca: 'aproximada', obs: 'rodapé industrial monolítico h = 7 cm' },

  // ── Pintura ──────────────────────────────────────────────────────────────
  { desenho: '09.001.001', seinfra: 'C1615', confianca: 'boa' },
  { desenho: '09.001.010', seinfra: 'C1615', confianca: 'aproximada', obs: 'SEINFRA descreve parede; não há látex para teto' },
  { desenho: '09.001.020', seinfra: 'C4167', confianca: 'aproximada', obs: 'látex acrílico, três demãos' },
  { desenho: '09.002.001', seinfra: 'C1208', confianca: 'boa' },
  { desenho: '09.002.010', seinfra: null, confianca: 'propria', obs: 'na SEINFRA o lixamento vem dentro do emassamento' },
  { desenho: '09.003.001', seinfra: null, confianca: 'propria' },
  { desenho: '09.004.001', seinfra: 'C2462', confianca: 'aproximada', obs: 'textura acrílica, uma demão' },

  // ── Instalações elétricas ────────────────────────────────────────────────
  { desenho: '10.001.001', seinfra: 'C2493', confianca: 'aproximada', obs: 'só a tomada; o ponto (eletroduto e fio) é medido à parte' },
  { desenho: '10.001.002', seinfra: 'C2493', confianca: 'aproximada', obs: 'só a tomada' },
  { desenho: '10.001.003', seinfra: 'C2493', confianca: 'aproximada', obs: 'só a tomada; SEINFRA é 10 A' },
  { desenho: '10.001.004', seinfra: 'C1494', confianca: 'aproximada', obs: 'só o interruptor' },
  { desenho: '10.001.005', seinfra: 'C1495', confianca: 'aproximada', obs: 'só o interruptor' },
  { desenho: '10.001.006', seinfra: 'C4798', confianca: 'aproximada', obs: 'luminária de sobrepor; não especifica LED' },
  { desenho: '10.001.007', seinfra: 'C4948', confianca: 'aproximada' },
  { desenho: '10.001.008', seinfra: null, confianca: 'propria' },
  { desenho: '10.001.009', seinfra: 'C2068', confianca: 'boa' },
  { desenho: '10.001.010', seinfra: null, confianca: 'propria', obs: 'padrão da concessionária' },
  { desenho: '10.001.101', seinfra: null, confianca: 'propria', obs: 'SEINFRA não tem eletroduto flexível com fiação' },
  { desenho: '10.001.102', seinfra: null, confianca: 'propria' },
  { desenho: '10.001.103', seinfra: null, confianca: 'propria' },
  { desenho: '10.001.104', seinfra: 'C1160', confianca: 'boa' },

  // ── Água fria e quente ───────────────────────────────────────────────────
  { desenho: '10.002.001', seinfra: null, confianca: 'propria' },
  { desenho: '10.002.002', seinfra: null, confianca: 'propria', obs: 'SEINFRA não tem PPR' },
  { desenho: '10.002.003', seinfra: 'C2157', confianca: 'aproximada', obs: 'registro de gaveta bruto 3/4" (sem acabamento)' },
  { desenho: '10.002.004', seinfra: 'C4820', confianca: 'aproximada' },
  { desenho: '10.002.005', seinfra: null, confianca: 'propria' },
  { desenho: '10.002.006', seinfra: null, confianca: 'propria' },
  { desenho: '10.002.007', seinfra: 'C3442', confianca: 'aproximada', obs: 'fibra de vidro 1.000 l (desenho: polietileno)' },
  { desenho: '10.002.008', seinfra: 'C0100', confianca: 'aproximada' },
  { desenho: '10.002.101', seinfra: 'C2616', confianca: 'aproximada', obs: 'só o tubo; conexões à parte' },
  { desenho: '10.002.102', seinfra: 'C2617', confianca: 'aproximada', obs: 'só o tubo' },
  { desenho: '10.002.103', seinfra: 'C2619', confianca: 'aproximada', obs: 'só o tubo' },
  { desenho: '10.002.104', seinfra: null, confianca: 'propria', obs: 'SEINFRA não tem PPR' },

  // ── Esgoto e águas pluviais ──────────────────────────────────────────────
  { desenho: '10.003.001', seinfra: 'C0348', confianca: 'boa' },
  { desenho: '10.003.002', seinfra: 'C3004', confianca: 'aproximada', obs: 'lavatório sem coluna' },
  { desenho: '10.003.003', seinfra: 'C4602', confianca: 'aproximada', obs: 'ponto de esgoto de tanque/lavatório' },
  { desenho: '10.003.004', seinfra: null, confianca: 'propria', obs: 'SEINFRA só tem ralo seco' },
  { desenho: '10.003.005', seinfra: 'C4926', confianca: 'boa' },
  { desenho: '10.003.006', seinfra: 'C0632', confianca: 'aproximada', obs: 'caixa em alvenaria 60×60×60 com tampa' },
  { desenho: '10.003.007', seinfra: 'C0601', confianca: 'boa' },
  { desenho: '10.003.008', seinfra: 'C2832', confianca: 'aproximada', obs: 'fossa e sumidouro (desenho: fossa e filtro)' },
  { desenho: '10.003.101', seinfra: 'C2595', confianca: 'aproximada', obs: 'só o tubo' },
  { desenho: '10.003.102', seinfra: 'C2596', confianca: 'aproximada', obs: 'só o tubo' },
  { desenho: '10.003.103', seinfra: 'C2593', confianca: 'aproximada', obs: 'só o tubo' },
  { desenho: '10.003.104', seinfra: 'C2596', confianca: 'aproximada', obs: 'tubo de esgoto 50 mm' },
  { desenho: '10.004.001', seinfra: null, confianca: 'propria' },
  { desenho: '10.004.002', seinfra: null, confianca: 'propria' },
  { desenho: '10.004.003', seinfra: null, confianca: 'propria' },
  { desenho: '10.004.101', seinfra: 'C2599', confianca: 'aproximada', obs: 'tubo PVC 75 mm (série de esgoto)' },
  { desenho: '10.004.102', seinfra: 'C2593', confianca: 'aproximada', obs: 'tubo PVC 100 mm (série de esgoto)' },
  { desenho: '10.004.103', seinfra: null, confianca: 'propria', obs: 'SEINFRA mede calha em m² de chapa' },

  // ── Climatização ─────────────────────────────────────────────────────────
  { desenho: '10.005.001', seinfra: 'C3860', confianca: 'aproximada', obs: 'menor split da SEINFRA é 1 TR (12.000 BTU/h)' },
  { desenho: '10.005.002', seinfra: 'C3860', confianca: 'boa', obs: '1 TR' },
  { desenho: '10.005.003', seinfra: 'C3861', confianca: 'boa', obs: '1,5 TR' },
  { desenho: '10.005.004', seinfra: 'C3862', confianca: 'boa', obs: '2 TR' },
  { desenho: '10.005.005', seinfra: 'C3864', confianca: 'aproximada', obs: 'split hi-wall 3 TR; não há cassete' },
  { desenho: '10.005.006', seinfra: null, confianca: 'propria' },
  { desenho: '10.005.007', seinfra: 'C1477', confianca: 'aproximada', obs: 'só a instalação do exaustor' },
  { desenho: '10.005.101', seinfra: null, confianca: 'propria', obs: 'SEINFRA tem rede frigorígena a partir de 1/2"' },
  { desenho: '10.005.102', seinfra: null, confianca: 'propria' },
  { desenho: '10.005.103', seinfra: null, confianca: 'propria', obs: 'SEINFRA mede duto em kg' },

  // ── CFTV ─────────────────────────────────────────────────────────────────
  { desenho: '10.006.001', seinfra: null, confianca: 'propria' },
  { desenho: '10.006.002', seinfra: null, confianca: 'propria' },
  { desenho: '10.006.003', seinfra: null, confianca: 'propria' },
  { desenho: '10.006.101', seinfra: null, confianca: 'propria' },

  // ── Incêndio ─────────────────────────────────────────────────────────────
  { desenho: '10.007.001', seinfra: 'C1359', confianca: 'boa' },
  { desenho: '10.007.002', seinfra: 'C1359', confianca: 'boa' },
  { desenho: '10.007.003', seinfra: 'C0001', confianca: 'boa' },
  { desenho: '10.007.004', seinfra: 'C2291', confianca: 'boa' },
  { desenho: '10.007.005', seinfra: 'C4177', confianca: 'aproximada', obs: 'detector termovelocimétrico (desenho: de fumaça)' },
  { desenho: '10.007.006', seinfra: 'C4042', confianca: 'boa', obs: 'sirene com acionador manual' },
  { desenho: '10.007.007', seinfra: 'C4394', confianca: 'boa' },
  { desenho: '10.007.008', seinfra: null, confianca: 'propria' },
  { desenho: '10.007.009', seinfra: 'C0732', confianca: 'aproximada', obs: 'central para 6 laços' },
  { desenho: '10.007.010', seinfra: 'C0448', confianca: 'aproximada', obs: 'bomba de pressurização 10 CV' },
  { desenho: '10.007.101', seinfra: null, confianca: 'propria' },
  { desenho: '10.007.102', seinfra: null, confianca: 'propria' },
  { desenho: '10.007.103', seinfra: null, confianca: 'propria' },

  // ── Som ──────────────────────────────────────────────────────────────────
  { desenho: '10.008.001', seinfra: 'C3679', confianca: 'aproximada', obs: 'ponto para sistema de som (unidade PT)' },
  { desenho: '10.008.002', seinfra: 'C3679', confianca: 'aproximada', obs: 'ponto para sistema de som (unidade PT)' },
  { desenho: '10.008.003', seinfra: null, confianca: 'propria' },
  { desenho: '10.008.004', seinfra: null, confianca: 'propria' },
  { desenho: '10.008.101', seinfra: null, confianca: 'propria' },

  // ── Rede e TV ────────────────────────────────────────────────────────────
  { desenho: '10.009.001', seinfra: 'C4921', confianca: 'aproximada', obs: 'tomada RJ45 cat. 5e' },
  { desenho: '10.009.002', seinfra: null, confianca: 'propria' },
  { desenho: '10.009.003', seinfra: null, confianca: 'propria' },
  { desenho: '10.009.004', seinfra: 'C3764', confianca: 'aproximada', obs: 'rack fechado 24U, sem patch panel e switch' },
  { desenho: '10.009.101', seinfra: 'C4533', confianca: 'aproximada', obs: 'só o cabo cat. 6' },

  // ── SPDA e aterramento ───────────────────────────────────────────────────
  { desenho: '10.010.001', seinfra: 'C2060', confianca: 'aproximada', obs: 'para-raios Franklin; mastro à parte (C1790)' },
  { desenho: '10.010.002', seinfra: 'C4765', confianca: 'boa' },
  { desenho: '10.010.003', seinfra: 'C4853', confianca: 'boa' },
  { desenho: '10.010.101', seinfra: 'C0520', confianca: 'boa' },
  { desenho: '10.010.102', seinfra: 'C0521', confianca: 'boa' },

  // ── Gás ──────────────────────────────────────────────────────────────────
  { desenho: '10.011.001', seinfra: null, confianca: 'propria' },
  { desenho: '10.011.002', seinfra: null, confianca: 'propria' },
  { desenho: '10.011.003', seinfra: null, confianca: 'propria' },
  { desenho: '10.011.101', seinfra: 'C2565', confianca: 'aproximada', obs: 'cobre classe E (desenho: classe A)' },
  { desenho: '10.011.102', seinfra: 'C2566', confianca: 'aproximada', obs: 'cobre classe E (desenho: classe A)' },

  // ── Segurança eletrônica ─────────────────────────────────────────────────
  { desenho: '10.012.001', seinfra: 'C4044', confianca: 'aproximada', obs: 'sensor de intrusão multifeixe' },
  { desenho: '10.012.002', seinfra: null, confianca: 'propria' },
  { desenho: '10.012.003', seinfra: null, confianca: 'propria' },
  { desenho: '10.012.004', seinfra: null, confianca: 'propria' },
  { desenho: '10.012.005', seinfra: null, confianca: 'propria' },
  { desenho: '10.012.101', seinfra: null, confianca: 'propria' },
]

const POR_CODIGO = new Map(MAPA_COMPOSICOES.map((m) => [m.desenho, m]))

/** A sugestão para um serviço do desenho, ou undefined se o código não está no mapa. */
export function mapaDe(codigoDesenho: string): MapaComposicao | undefined {
  return POR_CODIGO.get(codigoDesenho)
}
