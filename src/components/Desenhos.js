import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Badge, Button, Card, Form, InputGroup, Spinner, Table } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { FaDraftingCompass, FaSearch } from 'react-icons/fa';
import { db } from '../firebase/config';
import { useEmpresa } from '../contexts/EmpresaContext';
import { formatRevisao, getRevisao } from '../utils/eapCopy';
import { drawingSummary } from '../desenho/services/drawingKey.ts';

function criadoEm(o) {
  return o.createdAt?.seconds ? o.createdAt.seconds * 1000 : new Date(o.createdAt || 0).getTime() || 0;
}

/**
 * Entrada do Desenho pelo cabeçalho. Cada desenho é de um orçamento, então aqui se
 * escolhe qual abrir: primeiro os já desenhados, do mais recente ao mais antigo.
 */
export default function Desenhos() {
  const { empresaId } = useEmpresa();
  const [orcamentos, setOrcamentos] = useState(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');

  useEffect(() => {
    if (!empresaId) return;
    let cancelado = false;
    setOrcamentos(null);
    setErro('');
    getDocs(query(collection(db, 'orcamentos'), where('empresaId', '==', empresaId)))
      .then((snap) => {
        if (cancelado) return;
        setOrcamentos(
          snap.docs
            .map((d) => ({ id: d.id, ...d.data(), desenho: drawingSummary(d.id) }))
            // Revisão travada só aparece se tiver desenho para consultar.
            .filter((o) => !o.revisaoTravada || o.desenho || o.desenhoAplicadoEm)
            .sort((a, b) => (b.desenho?.salvoEm || 0) - (a.desenho?.salvoEm || 0) || criadoEm(b) - criadoEm(a))
        );
      })
      .catch((e) => {
        console.error(e);
        if (!cancelado) setErro('Não foi possível carregar os orçamentos. Tente de novo.');
      });
    return () => {
      cancelado = true;
    };
  }, [empresaId]);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (orcamentos || []).filter((o) => `${o.nome || ''} ${o.cliente || ''}`.toLowerCase().includes(t));
  }, [orcamentos, busca]);

  return (
    <div>
      <h1 className="mb-2">
        <FaDraftingCompass className="me-2" />
        Desenho
      </h1>
      <p className="text-muted">Escolha o orçamento que você quer desenhar.</p>

      {erro && <Alert variant="danger">{erro}</Alert>}
      {!orcamentos && !erro && (
        <div className="text-center py-5">
          <Spinner animation="border" />
        </div>
      )}

      {orcamentos?.length === 0 && (
        <Alert variant="light" className="border">
          Nenhum orçamento ainda. <Link to="/orcamentos">Crie um orçamento</Link> para começar a desenhar.
        </Alert>
      )}

      {orcamentos?.length > 0 && (
        <Card>
          <Card.Body>
            <InputGroup className="mb-3">
              <InputGroup.Text>
                <FaSearch />
              </InputGroup.Text>
              <Form.Control
                placeholder="Buscar por orçamento ou cliente"
                aria-label="Buscar por orçamento ou cliente"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </InputGroup>
            <Table responsive hover className="align-middle mb-0">
              <thead>
                <tr>
                  <th>Orçamento</th>
                  <th>Cliente</th>
                  <th>Desenho</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {visiveis.map((o) => (
                  <tr key={o.id}>
                    <td>
                      {o.nome || 'Orçamento'} <span className="text-muted small">Rev. {formatRevisao(getRevisao(o))}</span>
                      {o.revisaoTravada && (
                        <Badge bg="secondary" className="ms-2">
                          Travada
                        </Badge>
                      )}
                    </td>
                    <td>{o.cliente || '—'}</td>
                    <td className="small">
                      {o.desenho ? (
                        <>
                          {o.desenho.objetos} {o.desenho.objetos === 1 ? 'objeto' : 'objetos'}
                          {o.desenho.salvoEm > 0 && (
                            <span className="text-muted"> · {new Date(o.desenho.salvoEm).toLocaleDateString('pt-BR')}</span>
                          )}
                        </>
                      ) : o.desenhoAplicadoEm ? (
                        <span className="text-warning-emphasis">Já foi para a EAP, mas o desenho não está neste navegador</span>
                      ) : (
                        <span className="text-muted">Ainda sem desenho</span>
                      )}
                    </td>
                    <td className="text-end">
                      <Button as={Link} to={`/orcamentos/${o.id}/desenho`} size="sm" variant={o.desenho ? 'primary' : 'outline-primary'}>
                        {o.desenho ? 'Abrir desenho' : 'Desenhar'}
                      </Button>
                    </td>
                  </tr>
                ))}
                {visiveis.length === 0 && (
                  <tr>
                    <td colSpan={4} className="text-center text-muted py-4">
                      Nenhum orçamento encontrado com essa busca.
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </Card.Body>
        </Card>
      )}
    </div>
  );
}
