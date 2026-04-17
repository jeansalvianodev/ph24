import { useState } from 'react';
import axios from 'axios';

// Componente recursivo para formatar e mostrar JSON arbitrário
const FormattedJsonView = ({ data, level = 0 }) => {
  if (
    typeof data === 'string' ||
    typeof data === 'number' ||
    typeof data === 'boolean' ||
    data === null
  ) {
    return <span>{String(data)}</span>;
  }

  if (Array.isArray(data)) {
    if (data.length === 0) {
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
    if (entries.length === 0) {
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
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);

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
        const res = await axios.post('http://localhost:3001/upload', payload);
        setResponse(res.data);
      } catch (err) {
        setResponse({ error: true, message: 'Erro', detalhes: err.response?.data || err.message });
      } finally {
        setLoading(false);
      }
    };

    reader.readAsDataURL(file);
  };

  const renderResponse = () => {
    if (!response) return null;
    if (response.error) {
      return (
        <div className="response error">
          <h3>❌ {response.message}</h3>
          <pre>{JSON.stringify(response.detalhes, null, 2)}</pre>
        </div>
      );
    }

    return (
      <div className="response">
        <h3>{response.message || '📄 Receita'}</h3>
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
            {response.meta?.ph24Status ? (
              <p>Status PH24: {response.meta.ph24Status}</p>
            ) : null}
          </div>
        )}
        {response.ph24Response || response.data ? (
          <>
            <h4>Retorno da PH24</h4>
            <FormattedJsonView data={response.ph24Response || response.data} />
          </>
        ) : (
          <p>Sem dados disponíveis.</p>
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
      <input type="file" accept="image/*" onChange={handleFileChange} />

      <button type="submit" disabled={loading}>
        {loading ? 'Enviando...' : 'Enviar Receita'}
      </button>

      {renderResponse()}
    </form>
  );
}

export default UploadForm;
