import React, { useState } from 'react';
import { Alert, Badge, Button, Collapse } from 'react-bootstrap';
import { FaDraftingCompass } from 'react-icons/fa';

const EPS = 1e-6;
const fmt = (n) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/**
 * Estado de uma linha da EAP em relação ao desenho:
 * null (não veio do desenho), 'ligada' (acompanha) ou 'editada' (mexida à mão).
 * A edição feita agora na EAP já conta, antes mesmo de aplicar o desenho de novo.
 */
export function estadoLinhaDesenho(comp, orcamento) {
  if (!comp?.origemDesenho) return null;
  const v = orcamento?.desenhoVinculos?.[comp.origemDesenho];
  if (comp.desenhoEditada || v?.status === 'editada') return 'editada';
  if (v && (Math.abs((Number(comp.quantidade) || 0) - v.quantidadeGerada) > EPS || comp.composicaoId !== v.composicaoId)) {
    return 'editada';
  }
  return 'ligada';
}

/** Selo ao lado do nome da linha. */
export function SeloDesenho({ comp, orcamento }) {
  const estado = estadoLinhaDesenho(comp, orcamento);
  if (!estado) return null;
  const v = orcamento?.desenhoVinculos?.[comp.origemDesenho];
  if (estado === 'editada') {
    return (
      <Badge
        bg="warning"
        text="dark"
        className="ms-2 fw-normal"
        title={`Editada à mão: não acompanha mais o desenho${v ? ` (o desenho gerou ${fmt(v.quantidadeGerada)})` : ''}`}
      >
        <FaDraftingCompass className="me-1" />Desenho · editada
      </Badge>
    );
  }
  return (
    <Badge
      bg="light"
      text="primary"
      className="ms-2 fw-normal border border-primary-subtle"
      title={comp.motivoDesenho ? `Veio do desenho: ${comp.motivoDesenho}` : 'Veio do desenho e acompanha as mudanças dele'}
    >
      <FaDraftingCompass className="me-1" />Desenho
    </Badge>
  );
}

/**
 * Pendências do desenho: o que foi gravado na última aplicação, mais as linhas
 * do desenho apagadas ou editadas na EAP desde então.
 */
export function pendenciasDoDesenho(orcamento, catalogoComposicoes) {
  const vinculos = orcamento?.desenhoVinculos || {};
  const composicoes = orcamento?.composicoes || [];
  const porChave = new Map();
  (orcamento?.desenhoPendencias || []).forEach((p) => porChave.set(p.chave, p));

  Object.entries(vinculos).forEach(([chave, v]) => {
    if (v.status !== 'ligada') return;
    const linha = composicoes.find((c) => c.origemDesenho === chave);
    const nome =
      linha?.nome ||
      catalogoComposicoes?.find((c) => c.id === v.composicaoId)?.nome ||
      chave.split('|')[0];
    if (!linha) {
      porChave.set(chave, {
        chave,
        tipo: 'removida',
        mensagem: `${nome}: o desenho tem ${fmt(v.quantidadeGerada)}, mas a linha foi apagada da EAP`
      });
    } else if (estadoLinhaDesenho(linha, orcamento) === 'editada') {
      porChave.set(chave, {
        chave,
        tipo: 'editada',
        mensagem: `${nome}: o desenho tem ${fmt(v.quantidadeGerada)} ${linha.unidade || ''}, a EAP tem ${fmt(linha.quantidade)} ${linha.unidade || ''} (editada à mão)`
      });
    }
  });
  return [...porChave.values()];
}

/** Aviso no topo da EAP com o que está no desenho e não está igual aqui. */
export function PendenciasDesenho({ orcamento, catalogoComposicoes, onAbrirDesenho }) {
  const [aberto, setAberto] = useState(false);
  const pendencias = pendenciasDoDesenho(orcamento, catalogoComposicoes);
  if (!pendencias.length) return null;
  return (
    <Alert variant="warning" className="mb-3 py-2">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
        <span>
          <FaDraftingCompass className="me-2" />
          <strong>
            {pendencias.length === 1
              ? '1 item do desenho não está na EAP como no desenho'
              : `${pendencias.length} itens do desenho não estão na EAP como no desenho`}
          </strong>
        </span>
        <span className="d-flex gap-2">
          <Button size="sm" variant="outline-dark" onClick={() => setAberto((a) => !a)}>
            {aberto ? 'Esconder' : 'Ver quais'}
          </Button>
          {onAbrirDesenho && (
            <Button size="sm" variant="outline-dark" onClick={onAbrirDesenho}>
              Abrir desenho
            </Button>
          )}
        </span>
      </div>
      <Collapse in={aberto}>
        <div>
          <ul className="mb-1 mt-2 small">
            {pendencias.map((p) => (
              <li key={p.chave}>{p.mensagem}</li>
            ))}
          </ul>
          {pendencias.some((p) => p.tipo === 'sem_composicao') && (
            <div className="small text-body-secondary">
              Para entrar, cadastre a composição em Composições com o código indicado e aplique o desenho de novo.
            </div>
          )}
        </div>
      </Collapse>
    </Alert>
  );
}
