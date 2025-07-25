
# 🧠 PH24 Receita Test Tool

Aplicação fullstack criada para realizar testes com a API da IA PH24, que interpreta receitas médicas em imagem e retorna os dados estruturados (insumos, posologia, paciente, etc). O objetivo é validar os retornos por cliente e facilitar a análise técnica durante a integração com o Omnichannel.

## 📦 Estrutura do Projeto

- **Backend**: Node.js + Express
- **Frontend**: React
- **Integração externa**: API PH24 e Webhook do Discord
- **Entrada**: Imagem da receita + dados do cliente
- **Saída**: JSON estruturado exibido no front e enviado para o Discord

---

## 🚀 Funcionalidades

- Autenticação OAuth dinâmica (token gerado com clientId/clientSecret fornecidos);
- Upload da imagem da receita codificada em base64;
- Conversão segura da imagem para `byte array`;
- Retorno da IA exibido no frontend com visualização formatada do JSON;
- Envio automático do resultado para um canal Discord via Webhook;
- Tratamento de exceções, logs detalhados e chunking do JSON no Discord.

---

## 📁 Estrutura de Pastas

```
.
├── backend
│   ├── index.js                  # Servidor Express
│   ├── services/
│   │   ├── authService.js        # Geração de token OAuth2
│   │   ├── uploadService.js      # Envio da receita para PH24
│   └── utils/
│       └── imageToByteArray.js   # Conversão de imagem em array de bytes
│
├── frontend
│   ├── App.jsx                   # Container principal
│   ├── components/
│   │   ├── CredentialsForm.jsx   # Formulário para credenciais
│   │   └── UploadForm.jsx        # Upload da imagem e visualização do JSON
│   ├── main.jsx
│   └── styles.css
│
├── prescriptionData.json        # Exemplo de payload de entrada
├── .env                         # Variáveis de ambiente (ex: webhook do Discord)
```

---

## ⚙️ Instalação

### 1. Clone o repositório

```bash
git clone https://github.com/seu-usuario/ph24-test-tool.git
cd ph24-test-tool
```

### 2. Backend (Node.js)

```bash
cd backend
npm install
```

Crie um arquivo `.env` com a URL do webhook do Discord e URL do token:

```env
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
TOKEN_URL=https://ph24api.modfier.com/oauth/token
```

Inicie o servidor:

```bash
node index.js
```

### 3. Frontend (React)

```bash
cd frontend
npm install
npm run dev
```

---

## 🧪 Como usar

1. Preencha os campos com `Client ID`, `Client Secret` e `Code Company`.
2. Após continuar, preencha os dados da receita (nome, WhatsApp, arquivo da imagem).
3. Clique em **"Enviar Receita"**.
4. A IA retorna um JSON com a transcrição, exibido na tela.
5. O JSON também é enviado automaticamente para o Discord.

---

## 📌 Observações

- Cada cliente possui sua própria base de treinamento, o que pode afetar os resultados.
- Campos muito extensos podem causar estouro em colunas `varying(255)` no banco de dados do ERP — este ponto foi validado nos testes.
- O webhook do Discord usa chunking automático para mensagens longas (com *embeds* múltiplos).
- A aplicação é voltada para testes internos, e não para produção.

---

## 🛠️ Tecnologias

- Node.js + Express
- React.js
- Axios
- OAuth 2.0 (Client Credentials)
- Discord Webhooks
- Base64 / Byte Array conversion

---

## 📬 Contato

Desenvolvido por [Seu Nome ou @GitHubHandle]  
Caso queira trocar ideias, testar junto ou contribuir, fique à vontade para chamar!
