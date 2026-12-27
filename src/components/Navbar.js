import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Navbar, Nav, Container, Dropdown } from 'react-bootstrap';
import { useAuth } from '../contexts/AuthContext';
import { useEmpresa } from '../contexts/EmpresaContext';
import {
  FaHome, FaBoxes, FaLayerGroup, FaFileInvoiceDollar,
  FaBalanceScale, FaUser, FaSignOutAlt, FaBuilding, FaUsersCog, FaBookOpen,
  FaClipboardCheck, FaDraftingCompass
} from 'react-icons/fa';
import Logo from './Logo';
import { diasTrialRestantes, isContaTrial, isTrialExpirado } from '../utils/trial';

function NavigationBar() {
  const { currentUser, logout, isAdmin, perfil } = useAuth();
  const { empresaNome, limparEmpresa, empresaId } = useEmpresa();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  async function handleLogout() {
    try {
      setError('');
      limparEmpresa();
      await logout();
      navigate('/login');
    } catch {
      setError('Falha ao sair da conta');
    }
  }

  const rotasPublicas = ['/', '/login', '/assinar', '/assinar/sucesso'];
  if (!currentUser || rotasPublicas.includes(location.pathname)) {
    return null;
  }

  const naSelecao = location.pathname === '/empresas' || !empresaId;
  const diasTrial = diasTrialRestantes(perfil);
  const mostrarTrial = isContaTrial(perfil) && !isTrialExpirado(perfil) && diasTrial != null;

  return (
    <Navbar expand="xl" className="mb-3 app-navbar" variant="dark">
      <Container>
        <Navbar.Brand as={Link} to={naSelecao ? '/empresas' : '/app'} className="d-flex align-items-center">
          <Logo height={44} />
        </Navbar.Brand>

        <Navbar.Toggle aria-controls="basic-navbar-nav" />
        <Navbar.Collapse id="basic-navbar-nav">
          {!naSelecao && (
            <Nav className="me-auto">
              <Nav.Link as={Link} to="/app" className="d-flex align-items-center">
                <FaHome className="me-1" />
                Dashboard
              </Nav.Link>
              <Nav.Link as={Link} to="/insumos" className="d-flex align-items-center">
                <FaBoxes className="me-1" />
                Insumos
              </Nav.Link>
              <Nav.Link as={Link} to="/composicoes" className="d-flex align-items-center">
                <FaLayerGroup className="me-1" />
                Composições
              </Nav.Link>
              <Nav.Link as={Link} to="/orcamentos" className="d-flex align-items-center">
                <FaFileInvoiceDollar className="me-1" />
                Orçamentos
              </Nav.Link>
              <Nav.Link as={Link} to="/desenho" className="d-flex align-items-center">
                <FaDraftingCompass className="me-1" />
                Desenho
              </Nav.Link>
              <Nav.Link as={Link} to="/comparativo" className="d-flex align-items-center">
                <FaBalanceScale className="me-1" />
                Comparativo
              </Nav.Link>
              <Nav.Link as={Link} to="/gestao" className="d-flex align-items-center">
                <FaClipboardCheck className="me-1" />
                Gestão
              </Nav.Link>
            </Nav>
          )}
          {naSelecao && <Nav className="me-auto" />}

          <Nav>
            {mostrarTrial && (
              <Navbar.Text className="text-warning me-3 d-none d-md-inline small">
                Trial: {diasTrial} {diasTrial === 1 ? 'dia' : 'dias'} restantes
              </Navbar.Text>
            )}
            {empresaNome && !naSelecao && (
              <Navbar.Text className="text-white me-3 d-none d-md-inline d-xl-none d-xxl-inline">
                <FaBuilding className="me-1" />
                {empresaNome}
              </Navbar.Text>
            )}
            <Dropdown>
              <Dropdown.Toggle variant="outline-light" id="dropdown-basic">
                <FaUser className="me-1" />
                {currentUser.displayName || currentUser.email}
              </Dropdown.Toggle>
              <Dropdown.Menu>
                <Dropdown.Item as={Link} to="/tutoriais">
                  <FaBookOpen className="me-2" />
                  Tutoriais
                </Dropdown.Item>
                <Dropdown.Item onClick={() => { limparEmpresa(); navigate('/empresas'); }}>
                  <FaBuilding className="me-2" />
                  Trocar empresa
                </Dropdown.Item>
                {isAdmin && (
                  <Dropdown.Item as={Link} to="/admin">
                    <FaUsersCog className="me-2" />
                    Administração
                  </Dropdown.Item>
                )}
                <Dropdown.Divider />
                <Dropdown.Item onClick={handleLogout}>
                  <FaSignOutAlt className="me-2" />
                  Sair
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </Nav>
        </Navbar.Collapse>
      </Container>

      {error && (
        <div className="alert alert-danger m-2" role="alert">
          {error}
        </div>
      )}
    </Navbar>
  );
}

export default NavigationBar;
