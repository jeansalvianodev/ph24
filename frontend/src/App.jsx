import { useState } from 'react';
import CredentialsForm from './components/CredentialsForm';
import UploadForm from './components/UploadForm';
import './styles.css';

function App() {
  const [credentials, setCredentials] = useState(null);

  return (
    <div className="container">
      <h1>PH24 para Farmafácil</h1>
      <p className="intro">
        Envie a receita para a PH24, revise o JSON retornado e depois grave o orçamento no banco do parceiro.
      </p>
      {!credentials ? (
        <CredentialsForm onSubmit={setCredentials} />
      ) : (
        <>
          <h2>Bem-vindo, <strong>{credentials.clientId}</strong></h2>
          <UploadForm credentials={credentials} />
        </>
      )}
    </div>
  );
}

export default App;
