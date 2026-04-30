import { useState } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../api';

const FormattedJsonView = ({ data, level = 0 }) => {
  if (typeof data === 'string' || typeof data === 'number' || typeof data === 'boolean' || data === null) {
    return <span>{String(data)}</span>;
  }

  if (Array.isArray(data)) {
    if (!data.length) {
      return <span>[]</span>;
    }

    return (
      <ul style={{ paddingLeft: 20, margin: 0 }}>
        {data.map((item, idx) => (
          <li key={idx} style={{ listStyleType: 'none', marginBottom: 4 }}>
            <strong>[{idx}]</strong>: <FormattedJsonView data={item} level={level + 1} />
          </li>
        ))}
      </ul>
    );
  }

  if (typeof data === 'object') {
    const entries = Object.entries(data);
    if (!entries.length) {
      return <span>{'{}'}</span>;
    }

    return (
      <div style={{ paddingLeft: level * 15, borderLeft: '1px solid #ddd', marginLeft: 8 }}>
        {entries.map(([key, value]) => (
          <div key={key} style={{ marginBottom: 6 }}>
            <strong>{key}:</strong> <FormattedJsonView data={value} level={level + 1} />
          </div>
        ))}
      </div>
    );
  }

  return null;
};

function UploadForm({ credentials }) {
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [file, setFile] = useState(null);
  const [lastFileBase64, setLastFileBase64] = useState('');
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dbHost, setDbHost] = useState('');
  const [dbPort, setDbPort] = useState('5432');
  const [dbName, setDbName] = useState('');
  const [jsonEditorValue, setJsonEditorValue] = useState('');
  const [creatingBudget, setCreatingBudget] = useState(false);
  const [budgetResult, setBudgetResult] = useState(null);
  const [createdBudgetId, setCreatedBudgetId] = useState(null);

  const formatMs = (value) => `${Number(value || 0).toLocaleString('pt-BR')} ms`;

  const handleFileChange = (e) => {
    setFile(e.target.files[0]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!file || !name || !whatsapp) {
      alert('Preencha todos os campos e selecione o arquivo');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64 = reader.result.split(',')[1];
      const payload = {
        ...credentials,
        whatsapp,
        name,
        fileBase64: base64,
        fileName: file.name,
      };

      try {
        setLoading(true);
        setBudgetResult(null);
        setLastFileBase64(base64);
        const res = await axios.post(`${API_BASE_URL}/upload`, payload);
        const ph24Payload = res.data.ph24Response || res.data.data || {};
        setResponse(res.data);
        setJsonEditorValue(JSON.stringify(ph24Payload, null, 2));
      } catch (err) {
        setResponse({ error: true, message: 'Erro', detalhes: err.response?.data || err.message });
        setJsonEditorValue('');
        setLastFileBase64('');
      } finally {
        setLoading(false);
      }
    };

    reader.readAsDataURL(file);
  };

  const handleCreateBudget = async () => {
    if (!jsonEditorValue.trim()) {
      alert('Nao ha JSON para enviar ao banco do parceiro.');
      return;
    }

    if (!dbHost || !dbPort || !dbName) {
      alert('Preencha IP, porta e banco do parceiro.');
      return;
    }

    if (!lastFileBase64 || !file) {
      alert('Envie a receita para a PH24 antes de criar o orcamento.');
      return;
    }

    let parsedJson;
    try {
      parsedJson = JSON.parse(jsonEditorValue);
    } catch {
      alert('O JSON editado esta invalido.');
      return;
    }

    try {
      setCreatingBudget(true);
      setBudgetResult(null);
      const res = await axios.post(`${API_BASE_URL}/partner-budget`, {
        connection: {
          host: dbHost,
          port: dbPort,
          database: dbName,
        },
        schema: 'data',
        ph24Json: parsedJson,
        patientName: name,
        whatsapp,
        comment: '',
        fileBase64: lastFileBase64,
        fileName: file.name,
        existingBudgetId: createdBudgetId,
      });
      setCreatedBudgetId(res.data?.data?.orcamentoId || null);
      setBudgetResult({ error: false, ...res.data });
    } catch (err) {
      setBudgetResult({
        error: true,
        message: err.response?.data?.message || 'Erro ao criar orcamento',
        detalhes: err.response?.data?.detalhes || err.message,
      });
    } finally {
      setCreatingBudget(false);
    }
  };

  const renderResponse = () => {
    if (!response) return null;

    if (response.error) {
      return (
        <div className="response error">
          <h3>{response.message}</h3>
          <pre>{JSON.stringify(response.detalhes, null, 2)}</pre>
        </div>
      );
    }

    return (
      <div className="response">
        <h3>{response.message || 'Receita processada'}</h3>
        {response.timings && (
          <div style={{ marginBottom: 16 }}>
            <h4>Tempos</h4>
            <p>
              Token: {formatMs(response.timings.tokenMs)}
              {response.timings.tokenCacheHit ? ' (cache)' : ''}
            </p>
            <p>Transformar em bytes: {formatMs(response.timings.bytesConversionMs)}</p>
            <p>PH24: {formatMs(response.timings.ph24RequestMs)}</p>
            <p>Total ate o retorno: {formatMs(response.timings.totalUntilResponseMs)}</p>
            {response.meta?.fileBytesLength ? (
              <p>Tamanho em bytes: {response.meta.fileBytesLength.toLocaleString('pt-BR')}</p>
            ) : null}
            {response.meta?.ph24Status ? <p>Status PH24: {response.meta.ph24Status}</p> : null}
          </div>
        )}
        {response.ph24Response || response.data ? (
          <>
            <h4>Retorno da PH24</h4>
            <FormattedJsonView data={response.ph24Response || response.data} />

            <div className="editor-block">
              <h4>Editar JSON antes de enviar</h4>
              <textarea
                className="json-editor"
                value={jsonEditorValue}
                onChange={(e) => setJsonEditorValue(e.target.value)}
                spellCheck={false}
              />
            </div>

            <div className="partner-db-grid">
              <div>
                <label>IP do banco parceiro:</label>
                <input type="text" value={dbHost} onChange={(e) => setDbHost(e.target.value)} placeholder="127.0.0.1" />
              </div>
              <div>
                <label>Porta:</label>
                <input type="text" value={dbPort} onChange={(e) => setDbPort(e.target.value)} placeholder="5432" />
              </div>
              <div>
                <label>Nome do banco:</label>
                <input type="text" value={dbName} onChange={(e) => setDbName(e.target.value)} placeholder="erp_partner" />
              </div>
            </div>

            <button type="button" onClick={handleCreateBudget} disabled={creatingBudget}>
              {creatingBudget ? 'Salvando...' : createdBudgetId ? 'Atualizar orçamento' : 'Criar orçamento'}
            </button>

            {budgetResult ? (
              <div className={`response ${budgetResult.error ? 'error' : 'success'}`}>
                <h4>{budgetResult.message || 'Resultado da gravacao'}</h4>
                <pre>{JSON.stringify(budgetResult.error ? budgetResult.detalhes : budgetResult.data, null, 2)}</pre>
              </div>
            ) : null}
          </>
        ) : (
          <p>Sem dados disponiveis.</p>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="form">
      <label>Nome do Paciente:</label>
      <input type="text" value={name} onChange={(e) => setName(e.target.value)} />

      <label>WhatsApp:</label>
      <input type="text" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />

      <label>Arquivo da Receita:</label>
      <input type="file" accept="image/*,application/pdf" onChange={handleFileChange} />

      <button type="submit" disabled={loading}>
        {loading ? 'Enviando...' : 'Enviar Receita'}
      </button>

      {renderResponse()}
    </form>
  );
}

export default UploadForm;
