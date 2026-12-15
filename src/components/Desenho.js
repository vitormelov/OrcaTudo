import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useAuth } from '../contexts/AuthContext';
import { useEmpresa } from '../contexts/EmpresaContext';

// O editor 3D (three.js) só é baixado quando a aba Desenho é aberta.
const DesenhoPage = lazy(() => import('../desenho/DesenhoPage'));

/**
 * Aba Desenho do orçamento: abre o editor 3D com o desenho deste orçamento.
 * Confere o acesso como a Curva ABC: o orçamento tem de ser da empresa ativa.
 */
export default function Desenho() {
  const { id: orcamentoId } = useParams();
  const { currentUser } = useAuth();
  const { empresaId } = useEmpresa();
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
        if (!cancelado) setOrcamento({ nome: dados.nome || 'Orçamento', cliente: dados.cliente || '' });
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
      <DesenhoPage orcamentoId={orcamentoId} nome={orcamento.nome} cliente={orcamento.cliente} user={user} />
    </Suspense>
  );
}
