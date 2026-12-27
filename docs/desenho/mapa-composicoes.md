# De-para: serviços do desenho → composições SEINFRA

Proposta para revisão. Gerada por `npm run mapa:desenho` a partir de
`src/desenho/sync/mapaComposicoes.ts` — para mudar uma linha, edite o arquivo
`.ts` e rode o comando de novo.

- **Boa** — mesmo serviço e mesma unidade.
- **Aproximada** — serviço parecido (outra bitola, outro acabamento, só o
  material sem o ponto…). Serve até a empresa ter a própria.
- **Própria** — a SEINFRA não tem; precisa virar composição da empresa.

Preços: SEINFRA 028, como estão em `public/composicoes/seinfra.json`.

| | Quantidade |
|---|---:|
| Boa | 62 |
| Aproximada | 84 |
| Própria | 68 |
| **Total** | **214** |

| Código desenho | Serviço no desenho | Un. | Sugestão | SEINFRA | Composição SEINFRA | Un. | Preço | Observação |
|---|---|---|---|---|---|---|---:|---|
| 01.001.001 | Limpeza mecanizada do terreno com remoção de vegetação | m² | Boa | C4919 | LIMPEZA MECANIZADA DE TERRENO COM REMOCAO DE CAMADA VEGETAL, UTILIZANDO TRATOR DE ESTEIRAS | M2 | R$ 0,23 |  |
| 01.001.002 | Raspagem e limpeza manual do terreno | m² | Boa | C2102 | RASPAGEM E LIMPEZA DO TERRENO | M2 | R$ 5,07 |  |
| 01.001.010 | Corte, destocamento e remoção de árvore com tronco até 15 cm | un | Aproximada | C2204 | RETIRADA DE ÁRVORES | UN | R$ 486,24 | SEINFRA não separa por diâmetro do tronco |
| 01.001.011 | Corte, destocamento e remoção de árvore com tronco de 15 a 30 cm | un | Aproximada | C2204 | RETIRADA DE ÁRVORES | UN | R$ 486,24 | SEINFRA não separa por diâmetro do tronco |
| 01.001.012 | Corte, destocamento e remoção de árvore com tronco acima de 30 cm | un | Aproximada | C2204 | RETIRADA DE ÁRVORES | UN | R$ 486,24 | SEINFRA não separa por diâmetro do tronco |
| 01.002.001 | Tapume em chapa compensada 12mm h=2,20m, inclusive estrutura de madeira | m² | Aproximada | C2316 | TAPUME DE CHAPA DE MADEIRA COMPENSADA E= 6mm C/ABERTURA E PORTÃO | M2 | R$ 119,81 | compensado 6 mm na SEINFRA (desenho: 12 mm); já inclui abertura e portão |
| 01.002.002 | Tapume em telha metálica trapezoidal h=2,20m, inclusive estrutura de madeira | m² | Aproximada | C3974 | TAPUME DE ESTRUTURA DE MADEIRA C/ FECHAMENTO EM CHAPA DE AÇO GALVANIZADO DE 0,3 mm e ALTURA DE 2 M | M2 | R$ 189,91 | chapa de aço galvanizado h = 2 m (desenho: telha trapezoidal h = 2,20 m) |
| 01.002.010 | Portão de tapume para acesso de pessoas e veículos | un | **Própria** | — |  |  | — | portão avulso não existe; o tapume C2316 já embute portão |
| 01.002.011 | Porta de tapume para acesso de pedestres | un | **Própria** | — |  |  | — |  |
| 01.002.012 | Portão de tapume metálico (quadro de aço e telha trapezoidal) para pessoas e veículos | un | **Própria** | — |  |  | — |  |
| 01.002.013 | Porta de tapume metálica para acesso de pedestres | un | **Própria** | — |  |  | — |  |
| 01.003.001 | Placa de obra em chapa galvanizada, instalada | m² | Boa | C1937 | PLACAS PADRÃO DE OBRA | M2 | R$ 187,01 |  |
| 01.004.001 | Ligação provisória de energia elétrica para a obra | un | Aproximada | C2850 | INSTALAÇÕES PROVISÓRIAS DE LUZ , FORÇA,TELEFONE E LÓGICA | UN | R$ 1.676,69 | SEINFRA junta luz, força, telefone e lógica |
| 01.004.010 | Ligação provisória de água para a obra | un | Boa | C2851 | INSTALAÇÕES PROVISÓRIAS DE ÁGUA | UN | R$ 1.381,57 |  |
| 01.005.001 | Locação da obra com gabarito de madeira | m² | Boa | C1630 | LOCAÇÃO DA OBRA - EXECUÇÃO DE GABARITO | M2 | R$ 7,74 |  |
| 01.006.001 | Barracão provisório de obra em chapa compensada e pontaletes, cobertura em telha de fibrocimento, piso cimentado | m² | Aproximada | C0369 | BARRACÃO ABERTO | M2 | R$ 151,62 | SEINFRA só tem barracão aberto por m² (ou escritório A1–A5 por unidade) |
| 01.006.010 | Instalações sanitárias provisórias (bacia, lavatório, chuveiro e ligações) | un | Aproximada | C1622 | LIGAÇÃO PROVISÓRIA DE ÁGUA E SANITÁRIO | UN | R$ 3.600,03 | ligação provisória de água e sanitário; não inclui as louças |
| 01.007.001 | Locação de container 20 pés para escritório | mês | Aproximada | C4997 | LOCAÇÃO DE CONTÊINER ESCRITÓRIO COM BANHEIRO (01 VASO SANITÁRIO, 01 LAVATÓRIO E 01 CHUVEIRO), JANELA EM VIDRO, PORTAS, LUMINÁRIAS, TOMADAS, FORRO EM PVC, AR CONDICIONADO E ISOLAMENTO TERMO-ACÚSTICO EM ISOPOR - 6,00 X 2,35M | MÊS | R$ 1.097,99 | contêiner escritório já com banheiro |
| 01.007.002 | Locação de container 40 pés para escritório | mês | **Própria** | — |  |  | — | SEINFRA só tem o de 6 m (20 pés) |
| 01.007.003 | Locação de container 20 pés para sanitário (com bacias, lavatórios e chuveiros) | mês | Boa | C4995 | LOCAÇÃO DE CONTÊINER BANHEIRO COM 02 VASOS SANITÁRIOS, 01 LAVATÓRIO E 04 CHUVEIROS - 6,00 X 2,35M | MÊS | R$ 1.163,86 | 6,00 × 2,35 m: 2 vasos, 1 lavatório, 4 chuveiros |
| 01.007.004 | Locação de container 40 pés para sanitário (com bacias, lavatórios e chuveiros) | mês | Aproximada | C4996 | LOCAÇÃO DE CONTÊINER BANHEIRO COM 04 VASOS SANITÁRIOS, 02 LAVATÓRIOS, 01 MICTÓRIO CALHA E 04 CHUVEIROS - 6,00 X 2,35M | MÊS | R$ 1.280,98 | 4 vasos, 2 lavatórios, mictório; tamanho não informado |
| 01.007.005 | Locação de container 20 pés para almoxarifado | mês | Boa | C4994 | LOCAÇÃO DE CONTÊINER ALMOXARIFADO COM PISO NAVAL - 6,00M X 2,35M | MÊS | R$ 800,60 |  |
| 01.007.006 | Locação de container 40 pés para almoxarifado | mês | **Própria** | — |  |  | — | SEINFRA só tem o de 6 m (20 pés) |
| 01.007.007 | Locação de container 20 pés para refeitório (com bancadas) | mês | **Própria** | — |  |  | — |  |
| 01.007.008 | Locação de container 40 pés para refeitório (com bancadas) | mês | **Própria** | — |  |  | — |  |
| 01.007.020 | Transporte de container com caminhão munck (entrega e retirada) | un | **Própria** | — |  |  | — | SEINFRA cobra mobilização por km (C4990/C4991), não por viagem |
| 01.008.001 | Arruamento provisório em brita compactada e = 10cm, com regularização do solo | m² | **Própria** | — |  |  | — | não há arruamento em brita por m² |
| 01.008.010 | Arruamento provisório em concreto e = 8cm sobre solo compactado | m² | Aproximada | C1847 | PISO DE CONCRETO FCK=13,5MPa ESP=7 cm, INCL. PREPARO DE CAIXA | M2 | R$ 97,57 | piso de concreto fck 13,5 e = 7 cm (desenho: e = 8 cm) |
| 01.009.001 | Baia para recebimento de agregados em tábuas e pontaletes h = 1,0 m, piso em concreto magro | m² | **Própria** | — |  |  | — |  |
| 01.009.010 | Telheiro aberto em pontaletes e telha de fibrocimento, piso cimentado (centrais de concreto, formas e armação) | m² | Aproximada | C0369 | BARRACÃO ABERTO | M2 | R$ 151,62 | barracão aberto por m² |
| 01.009.020 | Locação de betoneira 400 l para a central de concreto | mês | **Própria** | — |  |  | — | locação de equipamento |
| 01.009.030 | Locação de serra circular de bancada para a central de formas | mês | **Própria** | — |  |  | — | locação de equipamento |
| 01.009.031 | Bancada de madeira para carpintaria ou armação | un | **Própria** | — |  |  | — |  |
| 01.009.040 | Locação de policorte e dobradeira de vergalhões para a central de armação | mês | **Própria** | — |  |  | — | locação de equipamento |
| 01.009.050 | Cobertura de estacionamento em estrutura de madeira e telha metálica | m² | Aproximada | C3746 | ESTACIONAMENTO COBERTO C/ TELHA DE FIBROCIMENTO - VAGA (4,50x2,75) | M2 | R$ 181,06 | estacionamento coberto com telha de fibrocimento (desenho: telha metálica) |
| 02.001.030 | Execução de estaca hélice contínua Ø30cm — perfuração mecanizada (serviço da empresa) | m | Boa | C5221 | ESTACA HÉLICE CONTÍNUA, DIÂMETRO DE 30 CM (EXCLUSIVE MOBILIZAÇÃO, DESMOBILIZAÇÃO, ARMADURA, CONCRETO E BOMBEAMENTO) | M | R$ 42,71 |  |
| 02.001.040 | Execução de estaca hélice contínua Ø40cm — perfuração mecanizada (serviço da empresa) | m | Boa | C5222 | ESTACA HÉLICE CONTÍNUA, DIÂMETRO DE 40 CM (EXCLUSIVE MOBILIZAÇÃO, DESMOBILIZAÇÃO, ARMADURA, CONCRETO E BOMBEAMENTO) | M | R$ 47,50 |  |
| 02.001.050 | Execução de estaca hélice contínua Ø50cm — perfuração mecanizada (serviço da empresa) | m | Boa | C5223 | ESTACA HÉLICE CONTÍNUA, DIÂMETRO DE 50 CM (EXCLUSIVE MOBILIZAÇÃO, DESMOBILIZAÇÃO, ARMADURA, CONCRETO E BOMBEAMENTO) | M | R$ 52,25 |  |
| 02.001.060 | Execução de estaca hélice contínua Ø60cm — perfuração mecanizada (serviço da empresa) | m | **Própria** | — |  |  | — | SEINFRA pula do Ø50 para o Ø70 |
| 02.003.001 | Arrasamento da cabeça de estaca (corte e limpeza da armadura) | un | **Própria** | — |  |  | — |  |
| 02.004.001 | Mobilização e desmobilização de equipamento de hélice contínua | un | **Própria** | — |  |  | — | SEINFRA cobra mobilização por km |
| 02.005.001 | Concreto usinado fck 25 MPa para estaca (slump para bombeamento) | m³ | Boa | C0850 | CONCRETO PRE-MISTURADO FCK 25 MPa | M3 | R$ 402,79 | concreto pré-misturado fck 25 |
| 02.005.010 | Bombeamento de concreto pela haste da hélice | m³ | Boa | C0461 | BOMBEAMENTO DE CONCRETO | M3 | R$ 48,32 |  |
| 02.006.001 | Espaçador circular (rolete) para armadura de estaca, colocado | un | **Própria** | — |  |  | — |  |
| 03.001.001 | Escavação manual de cava para fundação | m³ | Boa | C1256 | ESCAVAÇÃO MANUAL CAMPO ABERTO EM TERRA ATÉ 2M | M3 | R$ 59,36 | escavação manual em terra até 2 m |
| 03.001.002 | Escavação manual em campo aberto, até 1,5 m de profundidade | m³ | Boa | C1256 | ESCAVAÇÃO MANUAL CAMPO ABERTO EM TERRA ATÉ 2M | M3 | R$ 59,36 |  |
| 03.001.010 | Reaterro manual compactado em camadas | m³ | Boa | C2921 | REATERRO C/COMPACTAÇÃO MANUAL S/CONTROLE, MATERIAL DA VALA | M3 | R$ 34,44 |  |
| 03.001.020 | Carga, transporte e descarte de material escavado (bota-fora, até 5 km) | m³ | Aproximada | C2533 | TRANSPORTE DE MATERIAL, EXCETO ROCHA EM CAMINHÃO ATÉ 5 KM | M3 | R$ 32,72 | só o transporte até 5 km; carga e espalhamento à parte |
| 03.001.030 | Escavação mecanizada em campo aberto com retroescavadeira | m³ | Boa | C4899 | ESCAVAÇÃO MECANIZADA CAMPO ABERTO EM TERRA EXCETO ROCHA ATÉ 10M | M3 | R$ 5,88 |  |
| 03.002.001 | Lastro de concreto magro e = 5cm | m² | Aproximada | C0837 | CONCRETO NÃO-ESTRUTURAL S/BETONEIRA P/LASTRO | M3 | R$ 503,58 | fator × 0,05 — SEINFRA em m³: área × 0,05 |
| 03.003.001 | Compactação de solo com compactador tipo sapo | m² | Aproximada | C0821 | COMPACTAÇÃO MECÂNICA DE CALÇAMENTO C/COMPACTADOR TIPO SAPO | M2 | R$ 2,19 | compactação com sapo (descrita para calçamento) |
| 03.003.010 | Lastro de brita e = 5cm | m² | Aproximada | C1605 | LASTRO DE BRITA APILOADO MANUALMENTE | M3 | R$ 171,25 | fator × 0,05 — SEINFRA em m³: área × 0,05 |
| 03.003.020 | Lona plástica sob laje de piso | m² | Boa | C5225 | LONA PLÁSTICA PRETA APLICADA EM PISOS | M2 | R$ 1,46 |  |
| 04.010.001 | Alvenaria de vedação com bloco cerâmico 9x19x19cm, inclusive argamassa | m² | Aproximada | C0047 | ALVENARIA DE BLOCO CERÂMICO FURADO (9x19x39)cm C/ARGAMASSA MISTA DE CAL HIDRATADA, ESP=9 cm | M2 | R$ 38,43 | bloco 9×19×39 (desenho: 9×19×19) |
| 04.010.010 | Alvenaria de vedação com bloco de concreto 14x19x39cm, inclusive argamassa | m² | Boa | C3744 | ALVENARIA DE BLOCO DE CONCRETO (14x19x39)cm C/ARGAMASSA MISTA DE CAL HIDRATADA ESP=14 cm | M2 | R$ 80,56 |  |
| 04.010.020 | Alvenaria de tijolo maciço comum e = 10cm, inclusive argamassa | m² | Aproximada | C3614 | ALVENARIA DE TIJOLO MACIÇO APARENTE (23x11x5)cm C/ARGAMASSA MISTA DE CAL HIDRATADA, ESP=11 cm | M2 | R$ 203,06 | tijolo maciço aparente, e = 11 cm |
| 04.010.030 | Parede de drywall padrão (ST), estrutura 70mm e uma chapa 12,5mm em cada face, juntas tratadas | m² | Aproximada | C4496 | DIVISÓRIA DE GESSO ACARTONADO e=70mm, S/ REVESTIMENTO - FORNECIMENTO E MONTAGEM | M2 | R$ 123,50 | divisória de gesso acartonado 70 mm, sem revestimento |
| 04.010.031 | Parede de drywall hidrofugante (RU), estrutura 70mm e uma chapa 12,5mm em cada face, juntas tratadas | m² | Aproximada | C4496 | DIVISÓRIA DE GESSO ACARTONADO e=70mm, S/ REVESTIMENTO - FORNECIMENTO E MONTAGEM | M2 | R$ 123,50 | SEINFRA não tem a chapa RU |
| 04.010.040 | Parede de bloco de gesso maciço 7cm, assentado com cola de gesso | m² | Boa | C4507 | PAREDE DE BLOCO DE GESSO STAND, INCLUSIVE EMASSAMENTO - FORNECIMENTO E EXECUÇÃO | M2 | R$ 70,17 |  |
| 04.020.001 | Chapisco em argamassa traço 1:3 | m² | Boa | C0776 | CHAPISCO C/ ARGAMASSA DE CIMENTO E AREIA S/PENEIRAR TRAÇO 1:3 ESP.= 5mm P/ PAREDE | M2 | R$ 7,96 |  |
| 04.020.010 | Reboco em argamassa traço 1:2:8 e = 2cm | m² | Aproximada | C1213 | EMBOÇO C/ ARGAMASSA MISTA DE CIMENTO, CAL HIDRATADA E AREIA S/PENEIRAR TRAÇO 1:2:9 ESP.= 20mm P/ PAREDE | M2 | R$ 39,77 | emboço misto 1:2:9 e = 20 mm (desenho: 1:2:8) |
| 04.020.020 | Revestimento em gesso liso desempenado sobre alvenaria | m² | Boa | C4510 | REBOCO DE GESSO SOBRE BLOCO DE CONCRETO E/OU TIJOLO CERÂMICO - FORNECIMENTO E EXECUÇÃO | M2 | R$ 21,69 | o desenho usa este código para gesso na alvenaria E no concreto |
| 04.030.001 | Revestimento em porcelanato 60x60cm em pilar, com argamassa AC-III (dupla colagem) e rejunte | m² | Aproximada | C4446 | PORCELANATO RETIFICADO POLIDO C/ ARG. PRÉ-FABRICADA - P/ PAREDE | M2 | R$ 130,84 | porcelanato polido em parede, argamassa pré-fabricada |
| 04.030.002 | Revestimento cerâmico esmaltado em parede, com argamassa colante e rejunte | m² | Boa | C4445 | CERÂMICA ESMALTADA RETIFICADA C/ ARG. PRÉ-FABRICADA ACIMA DE 30x30cm (900cm²) - PEI-5/PEI-4 - P/ PAREDE | M2 | R$ 111,48 | cerâmica acima de 30×30 em parede, argamassa pré-fabricada |
| 04.050.001 | Perfil de alumínio no encontro de revestimentos de parede | m | Aproximada | C1877 | PERFIL DE ALUMÍNIO TIPO ( L- T- U ) | M | R$ 32,61 | perfil de alumínio L, T ou U por metro |
| 04.050.002 | Faixa de pastilha de porcelana h=10cm em parede | m | Boa | C1856 | PASTILHAS DE PORCELANA EM FAIXAS DE 5 A 14cm, C/ARGAMASSA MISTA DE CIMENTO, CAL HIDRATADA E AREIA | M | R$ 49,41 | faixa de pastilha de 5 a 14 cm |
| 04.050.003 | Filete de granito l=5cm em parede, assentado | m | Aproximada | C1869 | PEITORIL DE GRANITO L= 15 cm | M | R$ 97,10 | peitoril de granito L = 15 cm (desenho: filete de 5 cm) |
| 04.040.001 | Verga/contraverga pré-moldada de concreto 10x10cm, assentada | m | Aproximada | C2666 | VERGA RETA DE CONCRETO ARMADO | M3 | R$ 1.894,94 | fator × 0,01 — verga moldada em m³: comprimento × 0,10 × 0,10 |
| 05.001.001 | Concreto usinado fck 25 MPa, lançamento e adensamento | m³ | Aproximada | C0850 | CONCRETO PRE-MISTURADO FCK 25 MPa | M3 | R$ 402,79 | só o concreto; lançamento e adensamento à parte |
| 05.002.001 | Forma de madeira para fundações, 2 reaproveitamentos | m² | Aproximada | C2827 | FORMA PLANA CHAPA COMPENSADA RESINADA, ESP.= 10mm UTIL. 3X | M2 | R$ 146,38 | compensado resinado 10 mm, 3 usos |
| 05.002.010 | Forma de compensado para pilares e vigas, 3 reaproveitamentos | m² | Aproximada | C2827 | FORMA PLANA CHAPA COMPENSADA RESINADA, ESP.= 10mm UTIL. 3X | M2 | R$ 146,38 |  |
| 05.002.020 | Forma de compensado para laje maciça, 3 reaproveitamentos | m² | Aproximada | C2827 | FORMA PLANA CHAPA COMPENSADA RESINADA, ESP.= 10mm UTIL. 3X | M2 | R$ 146,38 |  |
| 05.002.030 | Forma tubular de papelão para pilar circular, inclusive escoramento | m² | **Própria** | — |  |  | — | SEINFRA só tem estrutubo Ø 1,20 m, por metro |
| 05.003.001 | Armação em aço CA-50, corte, dobra e montagem | kg | Boa | C4151 | ARMADURA DE AÇO CA 50/60 | KG | R$ 13,27 |  |
| 05.004.001 | Escoramento metálico de laje, montagem e desmontagem | m² | **Própria** | — |  |  | — | SEINFRA mede escoramento em m³ ou m²×mês |
| 05.005.001 | Laje pré-moldada treliçada h=12cm (vigotas + lajotas), exceto capa | m² | Aproximada | C4451 | LAJE PRÉ-FABRICADA TRELIÇADA P/ PISO - VÃO DE 1,81 A 2,80 m | M2 | R$ 144,21 | treliçada para piso, vão 1,81 a 2,80 m |
| 05.006.001 | Fôrma de laje nervurada com cubetas plásticas (locação, montagem e desmontagem) | m² | Aproximada | C4759 | MONTAGEM E DESMONTAGEM DAS FORMAS/ESCORAMENTOS ESPECIAIS P/ LAJE NERVURADA INCLUSIVE DESMOLDANTE | M2 | R$ 27,70 | montagem e desmontagem; a locação das cubetas (C4766) é m²×mês |
| 05.006.010 | Tela soldada Q-92 posicionada na capa da laje | m² | Aproximada | C4401 | TELA DE AÇO ELETROSOLDADA COM FIOS DE 5,0mm C/ 15 cm (INSTALADO) | KG | R$ 7,68 | fator × 1,48 — SEINFRA em kg: Q-92 ≈ 1,48 kg/m² |
| 05.006.020 | Tablado de compensado para apoio das cubetas | m² | **Própria** | — |  |  | — |  |
| 07.001.001 | Porta de madeira interna 0,80x2,10m completa, instalada | un | Aproximada | C1987 | PORTA INTERNA DE CEDRO LISA COMPLETA UMA FOLHA (0.80X 2.10)m | UN | R$ 1.026,74 | porta interna de cedro lisa 0,80 × 2,10 |
| 07.001.010 | Porta de alumínio de abrir com veneziana, instalada | m² | Aproximada | C4523 | PORTA EM ALUMÍNIO ANODIZADO PRETO, DE ABRIR, SEM BANDEIROLA E/OU PEITORIL, SEM VIDRO - FORNECIMENTO E MONTAGEM | M2 | R$ 451,93 | alumínio anodizado de abrir, sem veneziana |
| 07.010.001 | Janela de alumínio de correr com vidro, instalada | m² | Aproximada | C4513 | JANELA EM ALUMÍNIO ANODIZADO NATURAL/FOSCO, DE CORRER, SEM BANDEIROLA E/OU PEITORIL, SEM VIDRO - FORNECIMENTO E MONTAGEM | M2 | R$ 311,95 | SEM vidro — o vidro entra à parte |
| 07.010.010 | Janela de alumínio maxim-ar com vidro, instalada | m² | Aproximada | C1518 | JANELA DE FERRO TIPO CAIXILHO DE CORRER OU MAXIMAR | M2 | R$ 432,68 | maxim-ar em ferro; não há em alumínio |
| 07.020.001 | Peitoril em granito l=15cm, assentado | m | Boa | C1869 | PEITORIL DE GRANITO L= 15 cm | M | R$ 97,10 |  |
| 08.001.001 | Piso cerâmico esmaltado 45x45cm inclusive argamassa e rejunte | m² | Aproximada | C3001 | CERÂMICA ESMALTADA RETIFICADA C/ ARG. PRÉ-FABRICADA ACIMA DE 30x30 cm (900 cm²) - PEI-5/PEI-4 - P/ PISO | M2 | R$ 105,82 | cerâmica retificada acima de 30×30, argamassa pré-fabricada |
| 08.001.010 | Piso porcelanato polido 60x60cm inclusive argamassa e rejunte | m² | Boa | C3002 | PORCELANATO RETIFICADO POLIDO C/ ARG. PRÉ-FABRICADA - P/ PISO | M2 | R$ 125,18 |  |
| 08.001.020 | Piso em cimento queimado e = 3cm com junta plástica | m² | Aproximada | C3450 | PISO CIMENTADO ESP.=1,50cm C/ JUNTA PLÁSTICA ( 27x3 )mm EM MÓDULOS ( 1,00x1,00 )m | M2 | R$ 63,46 | cimentado e = 1,5 cm com junta plástica (desenho: 3 cm) |
| 08.002.010 | Contrapiso em argamassa traço 1:4 e = 3cm | m² | Boa | C2179 | REGULARIZAÇÃO DE BASE C/ ARGAMASSA CIMENTO E AREIA S/ PENEIRAR, TRAÇO 1:4 - ESP= 3cm | M2 | R$ 28,68 |  |
| 08.001.030 | Piso vinílico em placas e = 2 mm, colado | m² | Boa | C4504 | PISO VINÍLICO TIPO "PAVIFLEX", e=2,0mm - FORNECIMENTO E COLOCAÇÃO | M2 | R$ 111,54 |  |
| 08.001.040 | Piso laminado de madeira e = 8 mm, encaixado | m² | **Própria** | — |  |  | — | SEINFRA não tem piso laminado |
| 08.001.050 | Piso em taco de madeira colado | m² | Boa | C2297 | TACOS DE MADEIRA C/COLA À BASE DE PVA | M2 | R$ 199,56 |  |
| 08.001.060 | Piso em granito polido e = 2 cm, assentado com argamassa | m² | Aproximada | C4065 | GRANITO POLIDO E=2cm, CINZA, ARGAMASSA DE CIMENTO E AREIA 1:4, C/ REJUNTAMENTO | M2 | R$ 378,59 | granito cinza e = 2 cm; o preço muda com a cor |
| 08.001.070 | Piso em granilite polido, moldado no local | m² | Boa | C2234 | REVESTIMENTOS DE PISOS C/GRANILITE | M2 | R$ 150,47 |  |
| 08.002.020 | Contrapiso em argamassa traço 1:3 e = 6cm | m² | Boa | C2188 | REGULARIZAÇÃO DE SUPERFÍCIES HORIZONTAIS E VERTICAIS C/ ARGAMASSA DE CIMENTO E AREIA S/ PENEIRAMENTO, TRAÇO 1:3, ESP.= 6cm P/ APLICAÇÃO DE IMPERMEABILIZAÇÃO | M2 | R$ 67,93 | regularização 1:3 e = 6 cm, para receber impermeabilização |
| 08.003.001 | Impermeabilização com manta asfáltica e = 3 mm | m² | Boa | C5017 | IMPERMEABILIZAÇÃO COM MANTA ASFÁLTICA, CLASSE B, ESTRUTURADA COM POLIESTER NÃO TECIDO, FACES EM POLIETILENO, TIPO II, E=3MM | M2 | R$ 62,70 | manta classe B tipo II |
| 08.003.002 | Impermeabilização com manta asfáltica e = 4 mm | m² | Boa | C5020 | IMPERMEABILIZAÇÃO COM MANTA ASFÁLTICA, CLASSE B, ESTRUTURADA COM POLIESTER NÃO TECIDO, FACES EM POLIETILENO, TIPO III, E=4MM | M2 | R$ 75,87 | manta classe B tipo III |
| 08.003.010 | Impermeabilização com argamassa polimérica e tela de poliéster | m² | Boa | C4722 | IMPERMEABILIZAÇÃO À BASE DE ARGAMASSA POLIMÉRICA, RESINA TERMOPLÁSTICA E TELA DE POLIESTER MALHA 2X2MM (SUPERFÍCIE EM CONTATO DIRETO COM A ÁGUA) | M2 | R$ 43,42 |  |
| 08.003.020 | Impermeabilização de rebaixo de banheiro e cozinha com tinta asfáltica | m² | Boa | C1472 | IMPERMEABILIZAÇÃO P/ REBAIXO BANHEIRO E COZINHA C/TINTA ASFÁLTICA | M2 | R$ 19,72 |  |
| 08.003.030 | Proteção mecânica em argamassa traço 1:4 e = 2cm | m² | Boa | C5025 | PROTEÇÃO MECÂNICA, COM ARGAMASSA DE CIMENTO E AREIA TRAÇO 1:4, E=2CM | M2 | R$ 34,83 |  |
| 08.003.040 | Isolamento térmico em placa de isopor e = 2 cm | m² | Boa | C2829 | FORNECIMENTO E COLOCAÇÃO DE ISOPOR 20MM (PLACA DE 1,20 X 0,60M) | M2 | R$ 23,97 |  |
| 08.003.050 | Manta acústica em polietileno e = 3 mm sob o piso | m² | **Própria** | — |  |  | — | SEINFRA não tem manta acústica de piso |
| 08.020.030 | Rodapé de madeira h=7cm | m | Aproximada | C2242 | RODAPÉ DE PEROBA (7X1.5)cm | M | R$ 35,37 | rodapé de peroba 7 × 1,5 cm |
| 08.020.040 | Rodapé vinílico h=5cm | m | Boa | C4505 | RODAPÉ VINÍLICO, H=5cm - FORNECIMENTO E COLOCAÇÃO | M | R$ 27,12 |  |
| 08.020.050 | Rodapé de granito h=10cm | m | Boa | C4001 | RODAPÉ DE GRANITO H=10 cm | M | R$ 49,69 |  |
| 08.020.060 | Rodapé de granilite h=10cm | m | Boa | C2246 | RODAPÉ PRE-MOLDADO DE GRANILITE H= 10cm | M | R$ 67,12 |  |
| 08.010.001 | Forro de gesso acartonado liso incluindo estrutura | m² | Boa | C4294 | FORRO DE GESSO ACARTONADO ESTRUTURADO - FORNECIMENTO E MONTAGEM | M2 | R$ 71,94 |  |
| 08.010.010 | Forro de PVC em réguas 200mm incluindo estrutura | m² | Boa | C4468 | FORRO PVC - LAMBRI (100x6000 OU 200x6000)mm - FORNECIMENTO E MONTAGEM | M2 | R$ 69,54 |  |
| 08.020.001 | Rodapé cerâmico h=7cm inclusive assentamento | m | **Própria** | — |  |  | — |  |
| 08.020.010 | Rodapé porcelanato h=10cm inclusive assentamento | m | **Própria** | — |  |  | — |  |
| 08.020.020 | Rodapé cimentado h=7cm | m | Aproximada | C2245 | RODAPÉ INDUSTRIAL MONOLÍTICO H= 7cm | M | R$ 15,81 | rodapé industrial monolítico h = 7 cm |
| 09.001.001 | Pintura látex PVA duas demãos em paredes | m² | Boa | C1615 | LATEX DUAS DEMÃOS EM PAREDES INTERNAS S/MASSA | M2 | R$ 22,85 |  |
| 09.001.010 | Pintura látex PVA duas demãos em forro | m² | Aproximada | C1615 | LATEX DUAS DEMÃOS EM PAREDES INTERNAS S/MASSA | M2 | R$ 22,85 | SEINFRA descreve parede; não há látex para teto |
| 09.001.020 | Pintura acrílica duas demãos direto no concreto, com selador | m² | Aproximada | C4167 | LATEX ACRÍLICO TRÊS DEMÃOS EM PAREDES INTERNAS S/ MASSA | M2 | R$ 28,82 | látex acrílico, três demãos |
| 09.002.001 | Massa corrida PVA com selador, duas demãos | m² | Boa | C1208 | EMASSAMENTO DE PAREDES INTERNAS 2 DEMÃOS C/MASSA DE PVA | M2 | R$ 14,04 |  |
| 09.002.010 | Lixamento de massa corrida antes da pintura | m² | **Própria** | — |  |  | — | na SEINFRA o lixamento vem dentro do emassamento |
| 09.003.001 | Limpeza e aplicação de hidrofugante em alvenaria aparente | m² | **Própria** | — |  |  | — |  |
| 09.004.001 | Textura acrílica aplicada com rolo/desempenadeira, com selador | m² | Aproximada | C2462 | TEXTURA ACRÍLICA 1 DEMÃO EM PAREDES INTERNAS | M2 | R$ 15,91 | textura acrílica, uma demão |
| 10.001.001 | Tomada baixa 2P+T 10 A — instalado | un | Aproximada | C2493 | TOMADA UNIVERSAL 10A 250V | UN | R$ 19,42 | só a tomada; o ponto (eletroduto e fio) é medido à parte |
| 10.001.002 | Tomada média 2P+T 10 A (1,10 m) — instalado | un | Aproximada | C2493 | TOMADA UNIVERSAL 10A 250V | UN | R$ 19,42 | só a tomada |
| 10.001.003 | Tomada alta 2P+T 20 A (2,20 m) — instalado | un | Aproximada | C2493 | TOMADA UNIVERSAL 10A 250V | UN | R$ 19,42 | só a tomada; SEINFRA é 10 A |
| 10.001.004 | Interruptor simples — instalado | un | Aproximada | C1494 | INTERRUPTOR UMA TECLA SIMPLES 10A 250V | UN | R$ 18,51 | só o interruptor |
| 10.001.005 | Interruptor paralelo (three-way) — instalado | un | Aproximada | C1495 | INTERRUPTOR UMA TECLA SIMPLES DUAS PARALELO 10A 250V | UN | R$ 60,96 | só o interruptor |
| 10.001.006 | Ponto de luz no teto com luminária LED — instalado | un | Aproximada | C4798 | LUMINÁRIA DE SOBREPOR COM CORPO EM CHAPA DE AÇO TRATADA E PINTADA NA COR BRANCA, REFLETOR C/ ACABAMENTO ESPECULAR DE ALTO BRILHO, P/ DUAS LÃMPADAS FLUORESCENTES TUBULARES T8 DE 16W, REATOR ELETRÔNICO P/2X16W, FP DO CJ. 33W E FATOR DE POTÊNCIA 0,98, COMPLETA | UN | R$ 150,21 | luminária de sobrepor; não especifica LED |
| 10.001.007 | Arandela (ponto de luz na parede) — instalado | un | Aproximada | C4948 | ARANDELA DE SOBREPOR CORPO EM ALUMINIO, SOQUETE E-27, DIFUSOR EM VIDRO TEMPERADO FOSCO, COM UMA LAMPADA ELETRÔNICA COMPACTA DE 20W COMPLETA | UN | R$ 95,18 |  |
| 10.001.008 | Ponto de chuveiro elétrico 220 V (circuito exclusivo) — instalado | un | **Própria** | — |  |  | — |  |
| 10.001.009 | Quadro de distribuição 24 disjuntores — instalado | un | Boa | C2068 | QUADRO DE DISTRIBUIÇÃO DE LUZ EMBUTIR ATÉ 24 DIVISÕES 332X332X95mm, C/BARRAMENTO | UN | R$ 396,26 |  |
| 10.001.010 | Padrão de entrada com medidor (concessionária) — instalado | un | **Própria** | — |  |  | — | padrão da concessionária |
| 10.001.101 | Eletroduto PVC flexível 20 mm com fiação 2,5 mm² — instalado | m | **Própria** | — |  |  | — | SEINFRA não tem eletroduto flexível com fiação |
| 10.001.102 | Eletroduto PVC flexível 25 mm com fiação 4 mm² — instalado | m | **Própria** | — |  |  | — |  |
| 10.001.103 | Eletroduto PVC rígido 32 mm com alimentador 10 mm² — instalado | m | **Própria** | — |  |  | — |  |
| 10.001.104 | Eletrocalha perfurada 100 × 50 mm — instalado | m | Boa | C1160 | DUTO PERFURADO - ELETROCALHA DE CHAPA DE AÇO (50X100)mm | M | R$ 76,36 |  |
| 10.002.001 | Ponto de água fria (joelho, conexões e teste) — instalado | un | **Própria** | — |  |  | — |  |
| 10.002.002 | Ponto de água quente em PPR — instalado | un | **Própria** | — |  |  | — | SEINFRA não tem PPR |
| 10.002.003 | Registro de gaveta 3/4" com acabamento — instalado | un | Aproximada | C2157 | REGISTRO DE GAVETA BRUTO D= 20mm (3/4") | UN | R$ 60,30 | registro de gaveta bruto 3/4" (sem acabamento) |
| 10.002.004 | Torneira de parede — instalado | un | Aproximada | C4820 | TORNEIRA DE PAREDE P/ PIA, ACABAMENTO CROMADO, C/ BICA MÓVEL E AREJADOR, 1/2 " OU 3/4 " | UN | R$ 128,30 |  |
| 10.002.005 | Ponto de chuveiro com misturador — instalado | un | **Própria** | — |  |  | — |  |
| 10.002.006 | Kit cavalete com hidrômetro — instalado | un | **Própria** | — |  |  | — |  |
| 10.002.007 | Caixa d'água de polietileno 1.000 l — instalado | un | Aproximada | C3442 | CAIXA D´ÁGUA EM FYBERGLASS - CAP. 1000L | UN | R$ 546,99 | fibra de vidro 1.000 l (desenho: polietileno) |
| 10.002.008 | Aquecedor a gás de passagem — instalado | un | Aproximada | C0100 | AQUECEDOR À GÁS EM CAIXA DE FERRO ESMALTADO | UN | R$ 3.822,60 |  |
| 10.002.101 | Tubo PVC soldável 25 mm com conexões — instalado | m | Aproximada | C2616 | TUBO PVC SOLD. MARROM D= 25mm (3/4") | M | R$ 10,09 | só o tubo; conexões à parte |
| 10.002.102 | Tubo PVC soldável 32 mm com conexões — instalado | m | Aproximada | C2617 | TUBO PVC SOLD. MARROM D= 32mm (1") | M | R$ 14,85 | só o tubo |
| 10.002.103 | Tubo PVC soldável 50 mm com conexões — instalado | m | Aproximada | C2619 | TUBO PVC SOLD. MARROM D= 50mm (1 1/2") | M | R$ 25,88 | só o tubo |
| 10.002.104 | Tubo PPR 25 mm para água quente com conexões — instalado | m | **Própria** | — |  |  | — | SEINFRA não tem PPR |
| 10.003.001 | Bacia sanitária com caixa acoplada — instalado | un | Boa | C0348 | BACIA DE LOUÇA BRANCA C/CAIXA ACOPLADA | UN | R$ 670,95 |  |
| 10.003.002 | Lavatório com coluna, sifão e válvula — instalado | un | Aproximada | C3004 | LAVATÓRIO DE LOUÇA BRANCA S/COLUNA C/TORNEIRA DE METAL E ACESSÓRIOS - PADRÃO POPULAR | UN | R$ 314,26 | lavatório sem coluna |
| 10.003.003 | Pia de cozinha (ponto de esgoto com sifão) — instalado | un | Aproximada | C4602 | PONTO DE ESGOTO EM PVC P/ TANQUE E LAVATÓRIO MSD FUNASA TIPO 10 (MATERIAL E EXECUÇÃO) | PT | R$ 272,83 | ponto de esgoto de tanque/lavatório |
| 10.003.004 | Ralo sifonado 100 mm com grelha — instalado | un | **Própria** | — |  |  | — | SEINFRA só tem ralo seco |
| 10.003.005 | Caixa sifonada 150 × 150 mm — instalado | un | Boa | C4926 | CAIXA SIFONADA PVC 150 X 150 X 50MM, ACABAMENTO BRANCO (GRELHA OU TAMPA CEGA) | UN | R$ 61,91 |  |
| 10.003.006 | Caixa de inspeção 60 × 60 cm em alvenaria — instalado | un | Aproximada | C0632 | CAIXA EM ALVENARIA (60X60X60cm) DE 1/2 TIJOLO COMUM, LASTRO DE BRITA E TAMPA DE CONCRETO | UN | R$ 466,03 | caixa em alvenaria 60×60×60 com tampa |
| 10.003.007 | Caixa de gordura em alvenaria — instalado | un | Boa | C0601 | CAIXA DE GORDURA/SABÃO EM ALVENARIA | UN | R$ 356,53 |  |
| 10.003.008 | Fossa séptica e filtro anaeróbio (conjunto) — instalado | un | Aproximada | C2832 | FOSSA SÉPTICA E SUMIDOURO EM ALVENARIA | UN | R$ 4.777,43 | fossa e sumidouro (desenho: fossa e filtro) |
| 10.003.101 | Tubo PVC esgoto 40 mm com conexões — instalado | m | Aproximada | C2595 | TUBO PVC BRANCO P/ESGOTO D=40mm (1 1/2") | M | R$ 19,10 | só o tubo |
| 10.003.102 | Tubo PVC esgoto 50 mm com conexões — instalado | m | Aproximada | C2596 | TUBO PVC BRANCO P/ESGOTO D=50mm (2") | M | R$ 26,19 | só o tubo |
| 10.003.103 | Tubo PVC esgoto 100 mm com conexões — instalado | m | Aproximada | C2593 | TUBO PVC BRANCO P/ESGOTO D=100MM (4') | M | R$ 44,59 | só o tubo |
| 10.003.104 | Coluna de ventilação PVC 50 mm — instalado | m | Aproximada | C2596 | TUBO PVC BRANCO P/ESGOTO D=50mm (2") | M | R$ 26,19 | tubo de esgoto 50 mm |
| 10.004.001 | Ralo hemisférico de calha 100 mm — instalado | un | **Própria** | — |  |  | — |  |
| 10.004.002 | Caixa de areia 60 × 60 cm com grelha — instalado | un | **Própria** | — |  |  | — |  |
| 10.004.003 | Cisterna de aproveitamento de chuva 5.000 l — instalado | un | **Própria** | — |  |  | — |  |
| 10.004.101 | Condutor vertical PVC 75 mm — instalado | m | Aproximada | C2599 | TUBO PVC BRANCO P/ESGOTO D=75mm (3") - JUNTA C/ANÉIS | M | R$ 39,33 | tubo PVC 75 mm (série de esgoto) |
| 10.004.102 | Tubo PVC 100 mm para águas pluviais — instalado | m | Aproximada | C2593 | TUBO PVC BRANCO P/ESGOTO D=100MM (4') | M | R$ 44,59 | tubo PVC 100 mm (série de esgoto) |
| 10.004.103 | Calha em chapa galvanizada corte 33 cm — instalado | m | **Própria** | — |  |  | — | SEINFRA mede calha em m² de chapa |
| 10.005.001 | Ar-condicionado split 9.000 BTU/h instalado — instalado | un | Aproximada | C3860 | SPLIT SYSTEM COMPLETO C/ CONTROLE REMOTO - CAP. 1,00 TR (FORNECIMENTO E MONTAGEM) | UN | R$ 2.735,44 | menor split da SEINFRA é 1 TR (12.000 BTU/h) |
| 10.005.002 | Ar-condicionado split 12.000 BTU/h instalado — instalado | un | Boa | C3860 | SPLIT SYSTEM COMPLETO C/ CONTROLE REMOTO - CAP. 1,00 TR (FORNECIMENTO E MONTAGEM) | UN | R$ 2.735,44 | 1 TR |
| 10.005.003 | Ar-condicionado split 18.000 BTU/h instalado — instalado | un | Boa | C3861 | SPLIT SYSTEM COMPLETO C/ CONTROLE REMOTO - CAP. 1,50 TR (FORNECIMENTO E MONTAGEM) | UN | R$ 4.135,99 | 1,5 TR |
| 10.005.004 | Ar-condicionado split 24.000 BTU/h instalado — instalado | un | Boa | C3862 | SPLIT SYSTEM COMPLETO C/ CONTROLE REMOTO - CAP. 2,00 TR (FORNECIMENTO E MONTAGEM) | UN | R$ 5.116,67 | 2 TR |
| 10.005.005 | Ar-condicionado cassete 36.000 BTU/h instalado — instalado | un | Aproximada | C3864 | SPLIT SYSTEM COMPLETO C/ CONTROLE REMOTO - CAP. 3,00 TR (FORNECIMENTO E MONTAGEM) | UN | R$ 7.806,47 | split hi-wall 3 TR; não há cassete |
| 10.005.006 | Base e suporte para condensadora — instalado | un | **Própria** | — |  |  | — |  |
| 10.005.007 | Exaustor de banheiro com duto — instalado | un | Aproximada | C1477 | INSTALAÇÃO DE EXAUSTOR ELÉTRICO TIPO DOMICILIAR | UN | R$ 260,82 | só a instalação do exaustor |
| 10.005.101 | Tubulação frigorígena de cobre 1/4" + 3/8" isolada — instalado | m | **Própria** | — |  |  | — | SEINFRA tem rede frigorígena a partir de 1/2" |
| 10.005.102 | Dreno em PVC 20 mm — instalado | m | **Própria** | — |  |  | — |  |
| 10.005.103 | Duto de ar em chapa galvanizada (seção média 30 × 20 cm) — instalado | m | **Própria** | — |  |  | — | SEINFRA mede duto em kg |
| 10.006.001 | Câmera dome IP 2 MP — instalado | un | **Própria** | — |  |  | — |  |
| 10.006.002 | Câmera bullet IP externa 2 MP — instalado | un | **Própria** | — |  |  | — |  |
| 10.006.003 | Gravador NVR 16 canais com HD 2 TB — instalado | un | **Própria** | — |  |  | — |  |
| 10.006.101 | Eletroduto 25 mm com cabo UTP cat. 6 — instalado | m | **Própria** | — |  |  | — |  |
| 10.007.001 | Extintor PQS 4 kg com suporte e sinalização — instalado | un | Boa | C1359 | EXTINTOR DE GÁS CARBÔNICO OU PÓ QUÍMICO DE 4 OU 6KG | UN | R$ 860,71 |  |
| 10.007.002 | Extintor CO₂ 6 kg com suporte e sinalização — instalado | un | Boa | C1359 | EXTINTOR DE GÁS CARBÔNICO OU PÓ QUÍMICO DE 4 OU 6KG | UN | R$ 860,71 |  |
| 10.007.003 | Abrigo de hidrante com mangueira 30 m e esguicho — instalado | un | Boa | C0001 | ABRIGO P/ HIDRANTE C/MANGUEIRA E ESGUICHO DE LATÃO | UN | R$ 2.551,18 |  |
| 10.007.004 | Chuveiro automático (sprinkler) — instalado | un | Boa | C2291 | SPRINKLERS CROMADO (INSTALADO) | UN | R$ 72,54 |  |
| 10.007.005 | Detector de fumaça endereçável — instalado | un | Aproximada | C4177 | DETECTOR TERMO-VELOCIMÉTRICO, MONTAGEM DE TETO, C/ BASE ALIMENTAÇÃO 220 VAC, OPERAÇÃO EM REDE - INSTALADO | UN | R$ 357,06 | detector termovelocimétrico (desenho: de fumaça) |
| 10.007.006 | Acionador manual com sirene — instalado | un | Boa | C4042 | ALARME SONORO/VISUAL, SIRENE 120 dB, COM ACIONADOR MANUAL, ALIMENTAÇÃO 220 VAC - INSTALADO | UN | R$ 224,40 | sirene com acionador manual |
| 10.007.007 | Luminária de emergência LED — instalado | un | Boa | C4394 | LUMINÁRIA DE EMERGÊNCIA | UN | R$ 263,26 |  |
| 10.007.008 | Placa de sinalização fotoluminescente — instalado | un | **Própria** | — |  |  | — |  |
| 10.007.009 | Central de alarme de incêndio — instalado | un | Aproximada | C0732 | CENTRAL ALARME P/6 LAÇOS SUPERV., MOD. FIRE-LITE/SIMILAR | UN | R$ 7.727,61 | central para 6 laços |
| 10.007.010 | Conjunto motobomba de incêndio — instalado | un | Aproximada | C0448 | BOMBA CENTRÍFUGA P/ PRESSURIZAÇÃO/HIDRANTE 10 CV | UN | R$ 3.568,72 | bomba de pressurização 10 CV |
| 10.007.101 | Tubo de aço galvanizado 2 ½" (65 mm) pintado de vermelho — instalado | m | **Própria** | — |  |  | — |  |
| 10.007.102 | Tubo de aço galvanizado 1" (25 mm) para sprinklers — instalado | m | **Própria** | — |  |  | — |  |
| 10.007.103 | Eletroduto 20 mm com cabo de alarme de incêndio — instalado | m | **Própria** | — |  |  | — |  |
| 10.008.001 | Caixa de som de embutir no teto — instalado | un | Aproximada | C3679 | PONTO PARA SISTEMA DE SOM, MATERIAL E EXECUÇÃO | PT | R$ 447,37 | ponto para sistema de som (unidade PT) |
| 10.008.002 | Caixa acústica de parede — instalado | un | Aproximada | C3679 | PONTO PARA SISTEMA DE SOM, MATERIAL E EXECUÇÃO | PT | R$ 447,37 | ponto para sistema de som (unidade PT) |
| 10.008.003 | Controle de volume de parede — instalado | un | **Própria** | — |  |  | — |  |
| 10.008.004 | Amplificador / receiver — instalado | un | **Própria** | — |  |  | — |  |
| 10.008.101 | Eletroduto 20 mm com cabo paralelo 2 × 1,5 mm² — instalado | m | **Própria** | — |  |  | — |  |
| 10.009.001 | Ponto de rede RJ45 cat. 6 — instalado | un | Aproximada | C4921 | TOMADA PARA LÓGICA, COM 1 CONECTOR RJ45, 8 FIOS, CAT-5E, COMPLETA PARA CAIXA 4"x2" (NÃO INCLUSA) | UN | R$ 46,63 | tomada RJ45 cat. 5e |
| 10.009.002 | Ponto de TV (coaxial) — instalado | un | **Própria** | — |  |  | — |  |
| 10.009.003 | Access point Wi-Fi no teto — instalado | un | **Própria** | — |  |  | — |  |
| 10.009.004 | Rack 12U com patch panel e switch — instalado | un | Aproximada | C3764 | RACK FECHADO 24 U'S, 670mm, PROFUNDIDADE PADRÃO 19" | UN | R$ 2.431,44 | rack fechado 24U, sem patch panel e switch |
| 10.009.101 | Eletroduto 25 mm com cabo UTP cat. 6 — instalado | m | Aproximada | C4533 | CABO LÓGICO 4 PARES, CATEGORIA 6 - UTP | M | R$ 15,04 | só o cabo cat. 6 |
| 10.010.001 | Captor Franklin com mastro — instalado | un | Aproximada | C2060 | PARA-RAIOS TIPO FRANKLIN | UN | R$ 164,36 | para-raios Franklin; mastro à parte (C1790) |
| 10.010.002 | Haste de aterramento 5/8" × 2,4 m com caixa de inspeção — instalado | un | Boa | C4765 | ATERRAMENTO COMPLETO C/ HASTE COPPERWELD 5/8"X 2.40M | UN | R$ 340,84 |  |
| 10.010.003 | Barramento de equipotencialização (BEP) — instalado | un | Boa | C4853 | CAIXA DE EQUIPOTENCIALIZAÇÃO DE TERRA | UN | R$ 502,98 |  |
| 10.010.101 | Cabo de cobre nu 35 mm² (descida / malha) — instalado | m | Boa | C0520 | CABO COBRE NU 35MM2 | M | R$ 45,68 |  |
| 10.010.102 | Cabo de cobre nu 50 mm² (malha de aterramento) — instalado | m | Boa | C0521 | CABO COBRE NU 50MM2 | M | R$ 65,60 |  |
| 10.011.001 | Ponto de gás para fogão com registro — instalado | un | **Própria** | — |  |  | — |  |
| 10.011.002 | Abrigo de GLP para 2 botijões P-45 — instalado | un | **Própria** | — |  |  | — |  |
| 10.011.003 | Abrigo com medidor de gás natural — instalado | un | **Própria** | — |  |  | — |  |
| 10.011.101 | Tubo de cobre classe A 15 mm para gás — instalado | m | Aproximada | C2565 | TUBO COBRE D= 15mm(1/2") CLASSE E | M | R$ 33,34 | cobre classe E (desenho: classe A) |
| 10.011.102 | Tubo de cobre classe A 22 mm para gás — instalado | m | Aproximada | C2566 | TUBO COBRE D= 22mm (3/4") CLASSE E | M | R$ 55,84 | cobre classe E (desenho: classe A) |
| 10.012.001 | Sensor de presença infravermelho — instalado | un | Aproximada | C4044 | SENSOR DE INTRUSÃO MICRO-PROCESSADOR, TIPO MULTIFEIXES, MONTAGEM DE PAREDE, ALIMENTAÇÃO 220 VAC, UMA - INSTALADO | UN | R$ 145,38 | sensor de intrusão multifeixe |
| 10.012.002 | Central de alarme monitorável — instalado | un | **Própria** | — |  |  | — |  |
| 10.012.003 | Porteiro eletrônico / interfone — instalado | un | **Própria** | — |  |  | — |  |
| 10.012.004 | Leitor de controle de acesso com fechadura eletroímã — instalado | un | **Própria** | — |  |  | — |  |
| 10.012.005 | Central de cerca elétrica — instalado | un | **Própria** | — |  |  | — |  |
| 10.012.101 | Eletroduto 20 mm com cabo de alarme 4 vias — instalado | m | **Própria** | — |  |  | — |  |
