import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { collection, doc, getDoc, getDocs, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { useEmpresa } from '../contexts/EmpresaContext';
import { calcularValorTotal, migrarEapAntigo, stripUidsForSave } from '../utils/eapTree';
import { carregarSeinfra, importarComposicoesSeinfra } from '../utils/seinfraImport';

// O editor 3D (three.js) só é baixado quando a aba Desenho é aberta.
const DesenhoPage = lazy(() => import('../desenho/DesenhoPage'));

/**
 * Aba Desenho do orçamento: abre o editor 3D com o desenho deste orçamento.
 * Confere o acesso como a Curva ABC: o orçamento tem de ser da empresa ativa.
 */
export default function Desenho() {
  const { id: orcamentoId } = useParams();
  const { currentUser } = useAuth();
  const { empresaId, podeEditar } = useEmpresa();
  const [orcamento, setOrcamento] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!orcamentoId || !currentUser || !empresaId) return;
    let cancelado = false;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'orcamentos', orcamentoId));
        if (!snap.exists()) throw new Error('Orçamento não encontrado');
        const dados = snap.data();
        const dono = dados.empresaId ? dados.empresaId === empresaId : dados.userId === currentUser.uid;
        if (!dono) throw new Error('Acesso negado a este orçamento');
        if (!cancelado) {
          setOrcamento({
            nome: dados.nome || 'Orçamento',
            cliente: dados.cliente || '',
            assinaturaDesenho: dados.desenhoAssinatura || ''
          });
        }
      } catch (e) {
        if (!cancelado) setErro(e.message || 'Não foi possível abrir o orçamento');
      }
    })();
    return () => {
      cancelado = true;
    };
  }, [orcamentoId, currentUser, empresaId]);

  const user = useMemo(
    () => (currentUser ? { uid: currentUser.uid, email: currentUser.email } : null),
    [currentUser]
  );

  // O editor monta a proposta; aqui só se lê e grava a EAP e o catálogo no Firestore.
  const eap = useMemo(() => {
    if (!orcamento || !empresaId || !currentUser) return null;
    const ref = doc(db, 'orcamentos', orcamentoId);
    const daEmpresa = (colecao) => query(collection(db, colecao), where('empresaId', '==', empresaId));
    const lerCatalogo = async () => {
      const [comps, insumos] = await Promise.all([getDocs(daEmpresa('composicoes')), getDocs(daEmpresa('insumos'))]);
      return {
        composicoes: comps.docs.map((d) => ({ id: d.id, ...d.data() })),
        insumos: insumos.docs.map((d) => ({ id: d.id, ...d.data() }))
      };
    };
    const semPermissao = () => {
      if (!podeEditar) throw new Error('Você não tem permissão para mexer no catálogo da empresa.');
    };

    return {
      assinaturaAplicada: orcamento.assinaturaDesenho,
      podeEditar: !!podeEditar,
      catalogoEmpresa: lerCatalogo,
      async carregar() {
        const [snap, catalogo] = await Promise.all([getDoc(ref), lerCatalogo()]);
        if (!snap.exists()) throw new Error('Orçamento não encontrado');
        const dados = { id: snap.id, ...snap.data() };
        let bloqueio = '';
        if (!podeEditar) bloqueio = 'Você não tem permissão para editar este orçamento.';
        else if (dados.revisaoTravada) bloqueio = 'Esta revisão está travada. Crie uma nova revisão na EAP para aplicar o desenho.';
        return { orcamento: migrarEapAntigo(dados), catalogo, bloqueio };
      },
      async gravar({ orcamento: novo, pendencias, assinatura }) {
        const { pacotes, composicoes } = stripUidsForSave(novo);
        // O Firestore não aceita campos undefined: o JSON tira esses campos.
        const limpo = (v) => JSON.parse(JSON.stringify(v));
        await updateDoc(ref, {
          pacotes: limpo(pacotes),
          composicoes: limpo(composicoes),
          valorTotal: calcularValorTotal(composicoes),
          desenhoVinculos: limpo(novo.desenhoVinculos || {}),
          desenhoPendencias: limpo(pendencias.map((p) => ({ tipo: p.tipo, mensagem: p.mensagem, chave: p.chave }))),
          desenhoAssinatura: assinatura,
          desenhoAplicadoEm: new Date().toISOString(),
          ultimaAtualizacaoEAP: new Date().toISOString()
        });
      },
      async escolherComposicao(servico, composicaoId, fator) {
        semPermissao();
        const { trocarEscolha } = await import('../desenho/sync/catalogoEmpresa.ts');
        const comps = (await getDocs(daEmpresa('composicoes'))).docs.map((d) => ({ id: d.id, ...d.data() }));
        const mudancas = trocarEscolha(comps, servico, composicaoId, fator);
        if (!mudancas.length) return;
        const batch = writeBatch(db);
        mudancas.forEach((m) => batch.update(doc(db, 'composicoes', m.id), { desenhoServicos: m.desenhoServicos }));
        await batch.commit();
      },
      async importarSeinfra(codigos) {
        semPermissao();
        const { composicoes, insumos } = await lerCatalogo();
        const r = await importarComposicoesSeinfra(db, {
          codigos,
          insumosAtuais: insumos,
          composicoesAtuais: composicoes,
          empresaId,
          userId: currentUser.uid
        });
        return { importadas: r.importadas.map((c) => c.codigo), jaExistiam: r.jaExistiam, naoAchadas: r.naoAchadas };
      },
      async buscarSeinfra(termo) {
        const t = String(termo || '').trim().toLowerCase();
        if (!t) return [];
        const base = await carregarSeinfra();
        const out = [];
        for (const c of base) {
          if (String(c.codigo).toLowerCase().includes(t) || String(c.nome).toLowerCase().includes(t)) {
            out.push({ codigo: c.codigo, nome: c.nome, unidade: c.unidade, valorTotal: c.valorTotal });
            if (out.length >= 50) break;
          }
        }
        return out;
      },
      linkComposicao: (codigo) => `/composicoes?busca=${encodeURIComponent(codigo || '')}`
    };
  }, [orcamento, empresaId, podeEditar, orcamentoId, currentUser]);

  if (erro) {
    return (
      <div className="container mt-4">
        <p className="text-danger">{erro}</p>
        <Link to="/orcamentos">Voltar aos orçamentos</Link>
      </div>
    );
  }
  if (!orcamento || !user) {
    return <div className="container mt-4 text-muted">Abrindo o orçamento…</div>;
  }
  return (
    <Suspense fallback={<div className="container mt-4 text-muted">Carregando o editor de desenho…</div>}>
      <DesenhoPage
        orcamentoId={orcamentoId}
        nome={orcamento.nome}
        cliente={orcamento.cliente}
        user={user}
        eap={eap}
      />
    </Suspense>
  );
}
