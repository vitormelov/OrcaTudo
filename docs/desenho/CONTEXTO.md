# Aba Desenho: contexto para continuar o trabalho

Documento de passagem, atualizado em 27/12/2026. Serve para retomar o trabalho em
outro computador ou numa conversa nova: "leia docs/desenho/CONTEXTO.md e continue".

## Como trabalhar neste projeto

- **Responder sempre em português do Brasil.** Nada em inglês no que o usuário lê.
- **Só o OrçaTudo** (nome comercial: Orça Obra). O QuantificaBIM foi o editor
  original; já está copiado em `src/desenho` e não recebe mais trabalho.
- **Ramos:** o trabalho é feito no `desenho` e publicado no `master`, de onde a
  Vercel atualiza o site. Enviar para o `master` publica: só com o OK do usuário.
- **Cuidado: rodar no computador usa o Firebase de produção.** Tudo o que for
  gravado em `localhost` é dado real. Testes que gravam só no orçamento
  "Teste Desenho", e mudança no catálogo da empresa só com o OK do usuário.
- Senhas são digitadas só pelo usuário.

## Rodar em outro computador

Precisa do Node 24.

```
git clone https://github.com/vitormelov/OrcaTudo.git
cd OrcaTudo
git checkout desenho
npm install
npm run dev
```

O `.env` é opcional: `src/firebase/config.js` já tem os valores padrão.

| Comando | Para quê |
|---|---|
| `npm run build` | checa os tipos e gera o site |
| `npm run test:desenho` | testes da ligação desenho → EAP e do catálogo |
| `npm run mapa:desenho` | confere o de-para e refaz `mapa-composicoes.md` |

## Decisões do usuário

1. **Um site só.** O desenho é uma aba dentro de cada orçamento.
2. **O orçamento não precisa de desenho**, mas o desenho sempre gera orçamento. A
   EAP pode ser editada à vontade depois.
3. **Manual vence.** Linha editada à mão deixa de acompanhar o desenho; linha
   apagada à mão continua apagada; linha incluída à mão nunca é tocada.
4. **Com botão.** O desenho só vai para a EAP em "Aplicar na EAP", com um resumo
   para confirmar.
5. **Pendências bem sinalizadas.** O que está no desenho e não está igual na EAP
   aparece em destaque, no resumo e na própria EAP.
6. **O custo do desenho vem das composições da empresa** (SEINFRA ou próprias), com
   o preço atual dos insumos. Mexeu no insumo, o desenho acompanha.
7. **A composição de cada serviço pode ser trocada ou editada.** A troca vale para
   todos os orçamentos da empresa (escolha feita na implementação).
8. **O Firebase continua.**
9. **Barra de espaço gira o item mais 90° por toque**; quatro toques voltam ao início.

## O que está pronto

- Editor 3D na aba Desenho, com a guarita e o giro de 90°.
- "Desenho" no cabeçalho do site (`/desenho`, `src/components/Desenhos.js`): escolhe o orçamento a desenhar.
- Tela: barra de vista fixa em cima (`ViewBar.tsx`), linha de instrução embaixo (`StatusBar` em `Viewport.tsx`). Não pôr nada fixo flutuando sobre o desenho; opção nova entra em "Exibir" ou num `BarMenu`.
- Esc para qualquer ação, inclusive arrastos: todo arrasto novo usa `trackDrag` (`src/desenho/modules/drag.ts`).
- "Aplicar na EAP", com resumo, pendências e selos "Desenho" / "Desenho · editada".
- De-para de 218 serviços do desenho para a SEINFRA.
- Preço do desenho pelo catálogo da empresa.
- "Trocar" e "Editar" a composição, na aba Custo do elemento.
- Importação de composições SEINFRA, com os insumos, pelo resumo do Aplicar.

Testado no navegador: desenhar, aplicar, editar à mão, aplicar de novo e importar
da SEINFRA. **Ainda não testado gravando:** "Usar esta composição" e "Voltar ao
padrão", na janela Trocar.

- Roda de atalhos no botão do meio do mouse (segurar) e ferramentas de edição separadas das de
  desenho na barra.
- Montador de paredes (`components/wall/`): material, espessura, altura e faixas de acabamento por
  face, com separação entre elas (perfil, pastilha, filete) e prévia 3D girando. As paredes salvas
  ficam no navegador (`localStorage`, chave `orcaobra.paredes`); cada parede desenhada guarda a sua
  cópia (`props.faceBands`), então apagar uma salva não muda o desenho. As contas das faixas estão
  em `geometry/wallBands.ts`.
- Montador de piso (`components/floor/`): camadas de baixo para cima (lastro, lona, contrapiso, mantas,
  proteção mecânica, acabamento) e rodapé. Lista das camadas em `modules/floor/layers.ts`; pisos salvos em
  `orcaobra.pisos`. A moldura e o menu são os mesmos do de parede (`components/builder/`).
- Rodapé lado a lado (`geometry/skirting.ts`): por padrão só onde o piso encontra parede, sem as portas.
  O que o usuário marca fica em `skirtingSides` do piso (índice do lado → sim/não) e vence o automático.
- Editar (`components/edit/`): na roda, na barra, em E D e no painel. Abre uma tela com o objeto girando, as
  opções dele (`propertiesSchema` do módulo) e o custo; só grava em "Salvar". Parede e piso abrem o montador
  deles. Objeto novo ganha a tela sozinho ao declarar os campos.
- Barracões: paredes (fechado, meia parede ou aberto), material e piso. A regra e as medidas ficam em
  `modules/site/shed.ts`, usadas pelo 3D e pelo custo. O barracão da SEINFRA (C0369) é só estrutura, telhado e
  elétrica: paredes e piso são serviços à parte. As centrais escolhem só o piso.
- **Já existe no local** (`engine/existing.ts`): `props.existing` lista as partes que já estão lá (`base` é a peça,
  `*` é tudo) e ficam fora do orçamento, das regras e dos avisos. Aparecem em cinza. No painel: Tudo, Só o
  acabamento ou Nada, e parte por parte. "Desenhar como já existente", na barra de vista, marca o que for
  desenhado. Objeto novo com acabamento declara as partes em `parts` no módulo.
- **Altura do revestimento** (`modules/finishRange.ts`): `props.finishRange` guarda de onde até onde vai o
  acabamento, por face da parede ou no pilar inteiro. "Até o forro" lê a altura do forro que encosta na face.
- Cubo de vistas no canto do 3D (`components/viewport/ViewCube.tsx`): clicar ou arrastar gira.

## Como funciona

A composição de um serviço do desenho é escolhida nesta ordem:

1. a que a empresa escolheu em "Trocar" (campo `desenhoServicos` da composição);
2. a que tem o mesmo código do serviço do desenho;
3. a SEINFRA do de-para, se já estiver no catálogo da empresa;
4. nenhuma: custo de referência e pendência na EAP.

O custo de referência fica em `src/desenho/data/custosReferencia.ts`, gerado por
`npm run mapa:desenho` (não editar à mão). Regra do usuário: SEINFRA primeiro; sem
ela, SINAPI; sem as duas, um valor coerente. A SINAPI **não está no repositório**
(só a SEINFRA 028), então os serviços sem SEINFRA estão montados com itens dela
(`composta` no de-para) ou estimados, com a mão de obra da SEINFRA.

O editor recarrega o catálogo ao abrir e quando a aba volta a ficar visível. A EAP
não muda sozinha: linhas que já existem ficam com o custo gravado até alguém usar
"Atualizar valores" na EAP.

Campos gravados no orçamento: `desenhoVinculos`, `desenhoPendencias`,
`desenhoAssinatura` e `desenhoAplicadoEm`. As regras do Firestore não precisaram mudar.

## Onde fica cada coisa

| Arquivo | O que faz |
|---|---|
| `src/components/Desenho.js` | abre o editor; lê e grava no Firestore |
| `src/components/eap/desenhoNaEap.js` | selos e aviso de pendências na EAP |
| `src/utils/seinfraImport.js` | importação da SEINFRA (também usada em Composições) |
| `src/desenho/DesenhoPage.tsx` | entrada do editor |
| `src/desenho/sync/eapSync.ts` | regra do "manual vence" |
| `src/desenho/sync/desenhoParaEap.ts` | quantidades do desenho → linhas da EAP |
| `src/desenho/sync/catalogoEmpresa.ts` | escolha e custo da composição |
| `src/desenho/sync/mapaComposicoes.ts` | de-para desenho → SEINFRA |
| `src/desenho/sync/eapBridge.ts` | contrato entre o editor e o Orça Obra |
| `src/desenho/components/layout/AplicarNaEap.tsx` | botão e resumo |
| `src/desenho/components/budget/TrocarComposicao.tsx` | janela Trocar |
| `src/desenho/services/costCatalog.ts` | preços usados pelo editor |

No editor, `@` aponta para `src/desenho`. Ele cobre a tela com `z-[1050]`, então as
janelas dele precisam de `z-[1100]`.

## Base PDF (desenhar por cima da planta)

O PDF entra como **linhas de verdade**, não como imagem, e em **tamanho real**: 1 m no
PDF é 1 m no desenho. Tudo em `src/desenho/utils/pdf/`:

| Arquivo | O que faz |
|---|---|
| `vectors.ts` | lê o PDF: linhas, curvas, tracejados, preenchimentos, letras (contornos) e recortes de vista. Marca as hachuras, que são desenhadas mas não dão encaixe |
| `scale.ts` | descobre a escala, nesta ordem: gravada no arquivo (AutoCAD), medida pelas cotas do desenho, escrita na prancha. Sem pista, pede para clicar numa medida conhecida |
| `snap.ts` | encaixe: ponta, cruzamento, meio, centro de círculo e ao longo da linha |
| `objects.ts`, `page.ts`, `index.ts` | leitura do arquivo e da página |

- As medidas ficam em **pontos de papel** (`inPoints`), sem arredondar: escala 1:N é
  `N × 0,0254 / 72` metros por ponto.
- Prancha "ajustada ao papel" diz 1:100 e mede, por exemplo, 1:97,5: vale a medida.
- **Importar PDF** abre uma janela com a prévia (`PdfPreview.tsx`), a cor (colorido ou preto e
  branco), o pavimento e a escala. As cores da prévia e do desenho saem de `tone.ts`.
- Só fotos e logotipos continuam como imagem. PDF escaneado não tem linhas: o site avisa.
- Com o PDF selecionado (clique nele), arrastar move; pego por uma linha ou canto dele, esse
  ponto encaixa no modelo. Um fantasma mostra onde ele vai ficar; só muda ao soltar.
  O **Mover** da barra (`MV`) também leva o PDF: clique num ponto dele (quina de um pilar) e
  depois no destino. **Travar** (`locked`) prende: cliques e arrastos passam por ele.
  `Ctrl+Z` desfaz o movimento.
- As bases ficam no IndexedDB do navegador (`quantifica-underlays`), não no desenho.

## O que falta

1. **Salvar o desenho no Firebase (prioridade).** Hoje ele fica só no navegador
   (`localStorage`, chave `orcaobra.desenho.<id do orçamento>`): não abre em outro
   computador e some se os dados do navegador forem apagados. Precisa de regras
   novas, que o usuário publica.
2. **Usuário revisar `mapa-composicoes.md`**, principalmente as 102 aproximadas.
   Outras 41 não têm composição na SEINFRA: 20 têm o custo montado com itens dela e 21 são
   estimadas. Falta a tabela da SINAPI (o site da Caixa não deixa baixar automaticamente).
3. **Orçamento Galpão:** tem um aviso de pendência gravado sem querer num teste, em
   15/12/2026. Falta o usuário dizer se quer limpar.

