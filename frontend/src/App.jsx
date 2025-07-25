import { useState } from 'react';
import CredentialsForm from './components/CredentialsForm';
import UploadForm from './components/UploadForm';
import './styles.css';

function App() {
  const [credentials, setCredentials] = useState(null);

  return (
    <div className="container">
      <h1>Envio de Receita - PH24</h1>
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
