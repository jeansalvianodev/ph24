import { useState } from 'react';

function CredentialsForm({ onSubmit }) {
  const [formData, setFormData] = useState({
    clientId: '',
    clientSecret: '',
    codeCompany: '',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value.trimStart() });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmedData = {
      clientId: formData.clientId.trim(),
      clientSecret: formData.clientSecret.trim(),
      codeCompany: formData.codeCompany.trim(),
    };

    if (trimmedData.clientId && trimmedData.clientSecret && trimmedData.codeCompany) {
      onSubmit(trimmedData);
    } else {
      alert('Preencha todos os campos');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="form">
      <label>Client ID:</label>
      <input type="text" name="clientId" value={formData.clientId} onChange={handleChange} />

      <label>Client Secret:</label>
      <input type="password" name="clientSecret" value={formData.clientSecret} onChange={handleChange} />

      <label>Code Company:</label>
      <input type="text" name="codeCompany" value={formData.codeCompany} onChange={handleChange} />

      <button type="submit">Continuar</button>
    </form>
  );
}

export default CredentialsForm;
