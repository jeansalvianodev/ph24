const { Client } = require('pg');
const crypto = require('crypto');

const PARTNER_DB_USER_B64 = 'c2lzdGVtYQ==';
const PARTNER_DB_PASSWORD_B64 = 'c2lzdGVtYWZhcm1hZmFjaWwxMjM=';
const DEFAULT_SCHEMA = 'data';
const ORIGEM_WHATSAPP = 2;
const STATUS_PROCESSANDO = '2';

function decodeSecret(value) {
  return Buffer.from(value, 'base64').toString('utf8');
}

function getPartnerDbCredentials() {
  return {
    user: decodeSecret(PARTNER_DB_USER_B64),
    password: decodeSecret(PARTNER_DB_PASSWORD_B64),
  };
}

function sanitizeSchema(schemaName) {
  const candidate = String(schemaName || DEFAULT_SCHEMA).trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(candidate)) {
    throw new Error('Schema do banco invalido.');
  }
  return candidate;
}

function normalizeText(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const text = String(value).trim();
  if (!text || text.toLowerCase().includes('nao localizado') || text.toLowerCase().includes('não localizado')) {
    return null;
  }

  return text.normalize('NFC');
}

function normalizeDigits(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const digits = String(value).replace(/\D/g, '');
  if (!digits) {
    return null;
  }

  const parsed = Number(digits);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function normalizePhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  return digits || null;
}

function normalizeNumber(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  const sanitized = String(value).trim().replace(/[^0-9,.-]/g, '');
  if (!sanitized || !/\d/.test(sanitized)) {
    return null;
  }

  const hasDot = sanitized.includes('.');
  const hasComma = sanitized.includes(',');

  if (hasDot && hasComma) {
    const lastDot = sanitized.lastIndexOf('.');
    const lastComma = sanitized.lastIndexOf(',');
    const decimalSeparator = lastDot > lastComma ? '.' : ',';
    const thousandsSeparator = decimalSeparator === '.' ? ',' : '.';
    const normalized = sanitized.replaceAll(thousandsSeparator, '').replace(decimalSeparator, '.');
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : null;
  }

  if (hasComma && !hasDot) {
    const parsed = Number(sanitized.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }

  const parsed = Number(sanitized);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeInteger(value) {
  const parsed = normalizeNumber(value);
  return parsed === null ? null : Math.round(parsed);
}

function extractUnitFromDose(dose) {
  const text = normalizeText(dose);
  if (!text) {
    return null;
  }
  return text.split(' ')[1]?.substring(0, 9) || text.substring(0, 9).replace(/\d+/g, '').toLowerCase() || null;
}

function extractPayloadRoot(payload) {
  if (Array.isArray(payload)) {
    return payload[0] || null;
  }
  if (payload && Array.isArray(payload.data)) {
    return payload.data[0] || null;
  }
  return payload || null;
}

function base64ToBuffer(base64Value) {
  if (!base64Value) {
    return null;
  }
  const cleanBase64 = String(base64Value).includes(',') ? String(base64Value).split(',').pop() : String(base64Value);
  return Buffer.from(cleanBase64, 'base64');
}

function isPdfFile(fileName, explicitContentType) {
  const lowerFileName = String(fileName || '').toLowerCase();
  const lowerType = String(explicitContentType || '').toLowerCase();
  return lowerFileName.endsWith('.pdf') || lowerType.includes('pdf');
}

function mapReceitaHeader(root, receita, orcamentoId, integrationId, sequence) {
  return {
    codigoforma: normalizeInteger(receita?.codPharmFormErp),
    codigogrupocapsula: normalizeDigits(receita?.SourceCapsuleId?.split('-')?.[0]),
    codigomedico: normalizeDigits(root?.codigo_profissional),
    codigoposologia: normalizeDigits(receita?.posologyId),
    codigoprodutocapsula: normalizeDigits(receita?.insumos?.[0]?.SourceCapsuleId?.split('-')?.[1]),
    crmmedico: normalizeText(root?.crm) || '',
    descricaoforma: normalizeInteger(receita?.formaFarmaceutica),
    idpaciente: normalizeDigits(root?.personErpId),
    integracaoid: crypto.randomUUID(),
    lido: Boolean(normalizeNumber(receita?.qtQuant) > 0),
    nomemedico: normalizeText(root?.medico) || '',
    numerob2borcamento: orcamentoId,
    posologia: normalizeText(receita?.posologia),
    quantidade: normalizeNumber(receita?.qtQuant),
    sequencia: sequence,
    siglaunidade: normalizeText(receita?.quantUnit?.substring?.(0, 9)),
    siglaestadocrmmedico: normalizeText(root?.uf_especialidade) || '',
    orcamentoIntegracaoId: integrationId,
  };
}

async function posologiaExists(client, schema, codigoposologia) {
  if (!codigoposologia) {
    return false;
  }

  const query = `
    SELECT 1
    FROM ${schema}.posologia
    WHERE codigoposologia = $1
    LIMIT 1
  `;
  const result = await client.query(query, [codigoposologia]);
  return Boolean(result.rows.length);
}

function mapReceitaItem(item, receitaRow, itemSequence) {
  const possibleSourceId = item?.possibleMatches?.[0]?.sourceId || '';
  const synonymId = item?.productSynonymId || '';
  const synonymParts = String(synonymId).split('-');
  const doseUnit = extractUnitFromDose(item?.dose);

  return {
    item_receita_id: crypto.randomUUID(),
    receitaph24ff_id: receitaRow.id,
    sequenciaitem: itemSequence,
    codigogrupo: normalizeDigits(possibleSourceId.split('-')?.[0]),
    codigoproduto: normalizeDigits(possibleSourceId.split('-')?.[1]),
    codigosinonimo: normalizeDigits(synonymParts[1] ?? synonymParts[0]),
    descricaoproduto: normalizeText(item?.nome),
    quantidade: normalizeInteger(item?.qtDose),
    siglaunidade: normalizeText(doseUnit),
    quantidadedose: normalizeInteger(item?.qtDose),
    siglaunidadedose: normalizeText(doseUnit),
    lido: receitaRow.lido,
    numerob2borcamento: receitaRow.numerob2borcamento,
    descricaosinonimo: normalizeText(item?.nameSynonym),
    codigogruposinonimo: normalizeDigits(synonymParts[0]),
    codigoprodutosinonimo: normalizeDigits(synonymParts[1] ?? synonymParts[0]),
    integracaoid: receitaRow.integracaoid,
    qsp: Boolean(item?.qsp),
  };
}

async function getNextBudgetId(client, schema) {
  const query = `
    SELECT COALESCE(MAX(CAST(numerob2borcamento AS int4)), 0) + 1 AS next_id
    FROM ${schema}.b2borcamento
  `;
  const result = await client.query(query);
  return String(result.rows[0]?.next_id || 1);
}

async function getBudgetById(client, schema, orcamentoId) {
  const query = `
    SELECT numerob2borcamento, integracaoid, numerovenda
    FROM ${schema}.b2borcamento
    WHERE numerob2borcamento = $1
    LIMIT 1
  `;
  const result = await client.query(query, [String(orcamentoId)]);
  return result.rows[0] || null;
}

async function getNextReceitaId(client, schema) {
  const result = await client.query(`SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM ${schema}.receitaph24ff`);
  return Number(result.rows[0]?.next_id || 1);
}

async function getNextSequenceValue(client, sequenceName) {
  const result = await client.query(`SELECT NEXTVAL($1) AS next_id`, [sequenceName]);
  return Number(result.rows[0]?.next_id);
}

async function findClienteByWhatsapp(client, schema, whatsapp) {
  if (!whatsapp) {
    return null;
  }

  const query = `
    SELECT codigocliente
    FROM ${schema}.cliente
    WHERE celularcliente_completo = $1
    LIMIT 1
  `;
  const result = await client.query(query, [whatsapp]);
  return result.rows[0]?.codigocliente ? Number(result.rows[0].codigocliente) : null;
}

async function createCliente(client, schema, patientName, whatsapp) {
  const clienteId = await getNextSequenceValue(client, `${schema}.proximo_cliente`);
  const insertQuery = `
    INSERT INTO ${schema}.cliente (
      codigocliente,
      ie_ativo,
      nomecliente,
      celularcliente_completo,
      datacadastro,
      tipo_pessoa
    ) VALUES ($1, $2, $3, $4, NOW(), $5)
  `;

  await client.query(insertQuery, [clienteId, 'A', patientName, whatsapp, 'F']);
  return clienteId;
}

async function resolveClienteId(client, schema, patientName, whatsapp) {
  const existingClienteId = await findClienteByWhatsapp(client, schema, whatsapp);
  if (existingClienteId) {
    return existingClienteId;
  }
  return createCliente(client, schema, patientName, whatsapp);
}

async function resolveFilialId(client, schema) {
  try {
    const result = await client.query(`SELECT integracaomatrizfilial FROM ${schema}.parametro LIMIT 1`);
    return Number(result.rows[0]?.integracaomatrizfilial) === 3 ? 1 : null;
  } catch {
    return null;
  }
}

async function resolveVendedorId(client, schema) {
  try {
    const query = `
      SELECT codigovendedor
      FROM ${schema}.vendedor
      ORDER BY codigovendedor
      LIMIT 1
    `;
    const result = await client.query(query);
    return result.rows[0]?.codigovendedor ? Number(result.rows[0].codigovendedor) : null;
  } catch {
    return null;
  }
}

async function createVenda(client, schema, clienteId, vendedorId, filialId, comentario) {
  const vendaId = await getNextSequenceValue(client, `${schema}.proxima_venda`);
  const insertQuery = `
    INSERT INTO ${schema}.venda (
      numerovenda,
      codigovendedor,
      dataemissaovenda,
      orcamentovenda,
      percentualdescontovenda,
      percentualacrescimovenda,
      valordescontovenda,
      valoracrescimovenda,
      valortotalvenda,
      valorliquidovenda,
      codigocliente,
      valorentradavenda,
      recebidavenda,
      recebidaentrada,
      statusorcamentovenda,
      origem,
      observacaovenda,
      taxaentregavenda,
      codigofilial,
      statusvenda,
      enderecoentrega,
      complementoentrega,
      cepentrega,
      proximidadeentrega,
      horaemissaovenda,
      valorbrutovenda,
      exportavenda,
      exportadavenda,
      importadavenda,
      valorespecialpreautorizado
    ) VALUES (
      $1, $2, NOW(), 1, 0, 0, 0, 0, 0, 0, $3, 0, 0, 0, 1, $4, $5, 0, $6, 1, '', '', '', '', TO_CHAR(NOW(), 'HH24:MI'), 0, 0, 0, 0, 0
    )
  `;

  await client.query(insertQuery, [vendaId, vendedorId, clienteId, ORIGEM_WHATSAPP, comentario || '', filialId]);
  return vendaId;
}

async function createOrcamentoSync(client, schema, payload) {
  const insertQuery = `
    INSERT INTO ${schema}.b2borcamento (
      numerob2borcamento,
      statuscodorcamento,
      nomecliente,
      telefonecliente,
      comentarioorcamento,
      origemorcamento,
      emissaoorcamento,
      numerovenda,
      codigovendedor,
      codigofilial,
      integracaoid,
      integrado
    ) VALUES (
      $1, $2, $3, $4, $5, $6, NOW(), $7, $8, $9, $10, $11
    )
  `;

  await client.query(insertQuery, [
    payload.orcamentoId,
    STATUS_PROCESSANDO,
    payload.patientName,
    payload.whatsapp,
    payload.comment || '',
    ORIGEM_WHATSAPP,
    payload.vendaId,
    payload.vendedorId,
    payload.filialId,
    payload.integracaoId,
    false,
  ]);
}

async function createImagemReceita(client, schema, payload) {
  if (!payload.fileBuffer?.length) {
    return null;
  }

  const imagemId = await getNextSequenceValue(client, `${schema}.proxima_imagem`);
  const insertQuery = `
    INSERT INTO ${schema}.imagemreceita (
      idimagem,
      imagem,
      sequenciaimagem,
      numerovenda,
      codigofilial,
      idimagem_whats,
      numerob2borcamento,
      ispdf
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
  `;

  await client.query(insertQuery, [
    imagemId,
    payload.fileBuffer,
    1,
    payload.vendaId,
    payload.filialId,
    1,
    payload.orcamentoId,
    payload.isPdf,
  ]);

  return imagemId;
}

async function insertReceita(client, schema, receitaRow) {
  const insertQuery = `
    INSERT INTO ${schema}.receitaph24ff (
      id,
      codigoforma,
      codigogrupocapsula,
      codigomedico,
      codigoposologia,
      codigoprodutocapsula,
      crmmedico,
      descricaoforma,
      idpaciente,
      integracaoid,
      lido,
      nomemedico,
      numerob2borcamento,
      posologia,
      quantidade,
      sequencia,
      siglaunidade,
      siglaestadocrmmedico
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
    )
  `;

  await client.query(insertQuery, [
    receitaRow.id,
    receitaRow.codigoforma,
    receitaRow.codigogrupocapsula,
    receitaRow.codigomedico,
    receitaRow.codigoposologia,
    receitaRow.codigoprodutocapsula,
    receitaRow.crmmedico,
    receitaRow.descricaoforma,
    receitaRow.idpaciente,
    receitaRow.integracaoid,
    receitaRow.lido,
    receitaRow.nomemedico,
    receitaRow.orcamentoIntegracaoId,
    receitaRow.posologia,
    receitaRow.quantidade === null ? null : String(receitaRow.quantidade),
    receitaRow.sequencia,
    receitaRow.siglaunidade,
    receitaRow.siglaestadocrmmedico,
  ]);
}

async function insertReceitaItem(client, schema, itemRow) {
  const insertQuery = `
    INSERT INTO ${schema}.itemreceitaph24ff (
      item_receita_id,
      receitaph24ff_id,
      sequenciaitem,
      codigogrupo,
      codigoproduto,
      codigosinonimo,
      descricaoproduto,
      quantidade,
      siglaunidade,
      quantidadedose,
      siglaunidadedose,
      lido,
      numerob2borcamento,
      descricaosinonimo,
      codigogruposinonimo,
      codigoprodutosinonimo,
      integracaoid,
      qsp
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
    )
  `;

  await client.query(insertQuery, [
    itemRow.item_receita_id,
    itemRow.receitaph24ff_id,
    itemRow.sequenciaitem,
    itemRow.codigogrupo,
    itemRow.codigoproduto,
    itemRow.codigosinonimo,
    itemRow.descricaoproduto,
    itemRow.quantidade,
    itemRow.siglaunidade,
    itemRow.quantidadedose,
    itemRow.siglaunidadedose,
    itemRow.lido,
    itemRow.numerob2borcamento,
    itemRow.descricaosinonimo,
    itemRow.codigogruposinonimo,
    itemRow.codigoprodutosinonimo,
    itemRow.integracaoid,
    itemRow.qsp,
  ]);
}

async function fillPh24Tables(client, schema, root, receitas, orcamentoId, integracaoId) {
  let nextReceitaId = await getNextReceitaId(client, schema);
  let insertedItems = 0;
  const posologiaExistsCache = new Map();

  for (let receitaIndex = 0; receitaIndex < receitas.length; receitaIndex += 1) {
    const receitaRow = mapReceitaHeader(root, receitas[receitaIndex], orcamentoId, integracaoId, receitaIndex + 1);
    if (receitaRow.codigoposologia) {
      const cacheKey = String(receitaRow.codigoposologia);
      let alreadyExists = posologiaExistsCache.get(cacheKey);

      if (alreadyExists === undefined) {
        alreadyExists = await posologiaExists(client, schema, receitaRow.codigoposologia);
        posologiaExistsCache.set(cacheKey, alreadyExists);
      }

      // Quando a posologia ja existe no ERP, evitamos reenviar o mesmo codigo para nao disparar
      // uma tentativa de recriacao com a mesma chave primaria. Mantemos o texto para que o ERP
      // ainda consiga consumir a descricao editada no JSON.
      if (alreadyExists) {
        receitaRow.codigoposologia = null;
      }
    }

    receitaRow.id = nextReceitaId;
    await insertReceita(client, schema, receitaRow);

    const insumos = Array.isArray(receitas[receitaIndex]?.insumos) ? receitas[receitaIndex].insumos : [];
    for (let itemIndex = 0; itemIndex < insumos.length; itemIndex += 1) {
      const itemRow = mapReceitaItem(insumos[itemIndex], receitaRow, itemIndex + 1);
      await insertReceitaItem(client, schema, itemRow);
      insertedItems += 1;
    }

    nextReceitaId += 1;
  }

  return {
    receitasInseridas: receitas.length,
    itensInseridos: insertedItems,
  };
}

async function clearPh24TablesForBudget(client, schema, integracaoId) {
  await client.query(`DELETE FROM ${schema}.itemreceitaph24ff WHERE numerob2borcamento = $1`, [integracaoId]);
  await client.query(`DELETE FROM ${schema}.receitaph24ff WHERE numerob2borcamento = $1`, [integracaoId]);
}

async function createPartnerBudget({
  connection,
  payload,
  schema = DEFAULT_SCHEMA,
  patientName,
  whatsapp,
  comment,
  fileBase64,
  fileName,
  existingBudgetId,
}) {
  const normalizedSchema = sanitizeSchema(schema);
  const root = extractPayloadRoot(payload);
  const receitas = Array.isArray(root?.receita) ? root.receita : [];
  const safePatientName = normalizeText(patientName) || normalizeText(root?.paciente) || 'Cliente PH24';
  const safeWhatsapp = normalizePhone(whatsapp);
  const fileBuffer = base64ToBuffer(fileBase64);

  if (!root || !receitas.length) {
    throw new Error('O JSON informado nao possui a estrutura esperada de receita da PH24.');
  }

  if (!safeWhatsapp) {
    throw new Error('O telefone do cliente e obrigatorio para criar o orcamento.');
  }

  const { user, password } = getPartnerDbCredentials();
  const client = new Client({
    host: String(connection?.host || '').trim(),
    port: Number(connection?.port || 5432),
    database: String(connection?.database || '').trim(),
    user,
    password,
  });

  if (!client.connectionParameters.host || !client.connectionParameters.database) {
    throw new Error('IP, porta e nome do banco do parceiro sao obrigatorios.');
  }

  await client.connect();

  try {
    await client.query('BEGIN');

    if (existingBudgetId) {
      const existingBudget = await getBudgetById(client, normalizedSchema, existingBudgetId);

      if (!existingBudget) {
        throw new Error(`Orcamento ${existingBudgetId} nao encontrado para atualizacao.`);
      }

      await clearPh24TablesForBudget(client, normalizedSchema, existingBudget.integracaoid);
      const fillResult = await fillPh24Tables(
        client,
        normalizedSchema,
        root,
        receitas,
        String(existingBudget.numerob2borcamento),
        String(existingBudget.integracaoid),
      );

      await client.query('COMMIT');

      return {
        success: true,
        updated: true,
        orcamentoId: String(existingBudget.numerob2borcamento),
        integracaoId: String(existingBudget.integracaoid),
        vendaId: existingBudget.numerovenda ? Number(existingBudget.numerovenda) : null,
        imagemId: null,
        ...fillResult,
        schema: normalizedSchema,
        database: client.connectionParameters.database,
        host: client.connectionParameters.host,
        port: client.connectionParameters.port,
      };
    }

    const clienteId = await resolveClienteId(client, normalizedSchema, safePatientName, safeWhatsapp);
    const filialId = await resolveFilialId(client, normalizedSchema);
    const vendedorId = await resolveVendedorId(client, normalizedSchema);
    const vendaId = await createVenda(client, normalizedSchema, clienteId, vendedorId, filialId, normalizeText(comment) || '');
    const orcamentoId = await getNextBudgetId(client, normalizedSchema);
    const integracaoId = crypto.randomUUID();

    await createOrcamentoSync(client, normalizedSchema, {
      orcamentoId,
      patientName: safePatientName,
      whatsapp: safeWhatsapp,
      comment: normalizeText(comment) || '',
      vendaId,
      vendedorId,
      filialId,
      integracaoId,
    });

    const imagemId = await createImagemReceita(client, normalizedSchema, {
      fileBuffer,
      vendaId,
      filialId,
      orcamentoId,
      isPdf: isPdfFile(fileName),
    });

    const fillResult = await fillPh24Tables(client, normalizedSchema, root, receitas, orcamentoId, integracaoId);

    await client.query('COMMIT');

    return {
      success: true,
      orcamentoId,
      integracaoId,
      clienteId,
      vendaId,
      imagemId,
      ...fillResult,
      schema: normalizedSchema,
      database: client.connectionParameters.database,
      host: client.connectionParameters.host,
      port: client.connectionParameters.port,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

module.exports = {
  createPartnerBudget,
};
