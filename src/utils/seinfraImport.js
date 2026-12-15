import { addDoc, collection, doc, writeBatch } from 'firebase/firestore';

/*
 * Importação de composições da SEINFRA para o catálogo da empresa.
 * Usada pela tela Composições e pela aba Desenho (pendências e troca de composição).
 */

let seinfraPromise = null;

/** Base SEINFRA (public/composicoes/seinfra.json), baixada uma vez por sessão. */
export function carregarSeinfra() {
  if (!seinfraPromise) {
    seinfraPromise = fetch('/composicoes/seinfra.json')
      .then((r) => {
        if (!r.ok) throw new Error('Não foi possível carregar a base SEINFRA');
        return r.json();
      })
      .then((data) => (Array.isArray(data) ? data : []))
      .catch((err) => {
        seinfraPromise = null;
        throw err;
      });
  }
  return seinfraPromise;
}

/**
 * Garante no catálogo da empresa os insumos de uma composição SEINFRA.
 * Reaproveita insumo de mesmo código ou mesmo nome; cria os que faltam.
 */
export async function garantirInsumosSeinfra(db, { itensSeinfra, insumosAtuais, empresaId, userId }) {
  const byCodigo = new Map(
    insumosAtuais.filter((i) => i.codigo).map((i) => [String(i.codigo).toLowerCase(), i])
  );
  const byNome = new Map(
    insumosAtuais.filter((i) => i.nome).map((i) => [String(i.nome).trim().toLowerCase(), i])
  );

  const hojeStr = new Date().toISOString().split('T')[0];
  const agora = new Date();
  const criados = [];
  const faltantes = [];

  for (const item of itensSeinfra) {
    const key = String(item.codigo).toLowerCase();
    if (byCodigo.has(key)) continue;
    const nomeKey = String(item.nome || '').trim().toLowerCase();
    const existentePorNome = nomeKey ? byNome.get(nomeKey) : null;
    if (existentePorNome) {
      // Reutiliza o insumo com mesmo nome para não criar duplicata
      byCodigo.set(key, existentePorNome);
      continue;
    }
    faltantes.push(item);
  }

  // Criar insumos primeiro e preços depois.
  // As regras do Firestore usam get(pai) na subcoleção precos;
  // no mesmo batch o pai ainda não existe e a criação falha com permissions.
  const CHUNK = 400;
  for (let i = 0; i < faltantes.length; i += CHUNK) {
    const slice = faltantes.slice(i, i + CHUNK);
    const batchInsumos = writeBatch(db);
    const refs = [];

    slice.forEach((item) => {
      const insumoRef = doc(collection(db, 'insumos'));
      const data = {
        codigo: item.codigo,
        nome: item.nome,
        categoria: item.categoria || 'Material',
        unidade: item.unidade,
        precoUnitario: parseFloat(item.precoUnitario) || 0,
        data: hojeStr,
        empresa: 'SEINFRA',
        fonte: 'SEINFRA',
        userId,
        empresaId,
        createdAt: agora,
        updatedAt: agora
      };
      batchInsumos.set(insumoRef, data);
      refs.push({ id: insumoRef.id, ...data });
    });

    await batchInsumos.commit();

    const batchPrecos = writeBatch(db);
    refs.forEach((r) => {
      const precoRef = doc(collection(db, 'insumos', r.id, 'precos'));
      batchPrecos.set(precoRef, {
        preco: r.precoUnitario,
        data: hojeStr,
        empresa: 'SEINFRA',
        createdAt: agora
      });
    });
    await batchPrecos.commit();

    refs.forEach((r) => {
      byCodigo.set(String(r.codigo).toLowerCase(), r);
      if (r.nome) byNome.set(String(r.nome).trim().toLowerCase(), r);
      criados.push(r);
    });
  }

  return { byCodigo, criados };
}

/**
 * Cadastra uma composição SEINFRA (com os insumos que faltarem) no catálogo da empresa.
 * Devolve a composição criada e os insumos novos.
 */
export async function importarComposicaoSeinfra(db, { item, insumosAtuais, empresaId, userId }) {
  const { byCodigo, criados } = await garantirInsumosSeinfra(db, {
    itensSeinfra: item.insumos || [],
    insumosAtuais,
    empresaId,
    userId
  });

  const insumosComposicao = [];
  const faltou = [];
  (item.insumos || []).forEach((it) => {
    const found = byCodigo.get(String(it.codigo).toLowerCase());
    if (!found) {
      faltou.push(it.codigo);
      return;
    }
    insumosComposicao.push({ insumoId: found.id, quantidade: parseFloat(it.quantidade) || 0 });
  });
  if (faltou.length) {
    throw new Error(`Não foi possível vincular os insumos: ${faltou.join(', ')}`);
  }

  const porId = new Map([...byCodigo.values()].map((i) => [i.id, i]));
  const valorRecalc = insumosComposicao.reduce(
    (sum, it) => sum + (parseFloat(it.quantidade) || 0) * (porId.get(it.insumoId)?.precoUnitario || 0),
    0
  );

  const data = {
    codigo: item.codigo,
    nome: item.nome,
    unidade: item.unidade,
    insumos: insumosComposicao,
    insumoIds: insumosComposicao.map((i) => i.insumoId),
    valorTotal: typeof item.valorTotal === 'number' && item.valorTotal > 0 ? item.valorTotal : valorRecalc,
    empresa: 'SEINFRA',
    fonte: 'SEINFRA',
    userId,
    empresaId,
    createdAt: new Date()
  };
  const ref = await addDoc(collection(db, 'composicoes'), data);
  return { composicao: { id: ref.id, ...data }, criados };
}

/**
 * Importa várias composições SEINFRA pelo código. Pula as que a empresa já tem
 * e as que não existem na base. Os insumos criados por uma servem às seguintes.
 */
export async function importarComposicoesSeinfra(db, { codigos, insumosAtuais, composicoesAtuais, empresaId, userId }) {
  const base = await carregarSeinfra();
  const porCodigo = new Map(base.map((c) => [String(c.codigo).toUpperCase(), c]));
  const jaTem = new Set(composicoesAtuais.filter((c) => c.codigo).map((c) => String(c.codigo).toUpperCase()));

  const importadas = [];
  const jaExistiam = [];
  const naoAchadas = [];
  let insumos = [...insumosAtuais];

  for (const bruto of [...new Set(codigos.map((c) => String(c).toUpperCase()))]) {
    if (jaTem.has(bruto)) {
      jaExistiam.push(bruto);
      continue;
    }
    const item = porCodigo.get(bruto);
    if (!item) {
      naoAchadas.push(bruto);
      continue;
    }
    const { composicao, criados } = await importarComposicaoSeinfra(db, {
      item,
      insumosAtuais: insumos,
      empresaId,
      userId
    });
    insumos = [...insumos, ...criados];
    jaTem.add(bruto);
    importadas.push(composicao);
  }
  return { importadas, jaExistiam, naoAchadas };
}
