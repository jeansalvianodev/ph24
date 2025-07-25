require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const axios = require('axios');
const { getAccessToken } = require('./services/authService');
const { uploadPrescription } = require('./services/uploadService');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' }));

app.get('/', (req, res) => {
  res.send('PH24 API está online!');
});

async function sendToDiscord(result, clientId) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) {
    console.warn('Webhook do Discord não configurado.');
    return;
  }

  const jsonString = JSON.stringify(result, null, 2);

  if (jsonString.length + clientId.length + 50 < 1900) {
    const content = `**Receita transcrita com sucesso!**
 **Credenciais do cliente:** \`${clientId}\`

\`\`\`json
${jsonString}
\`\`\``;

    try {
      await axios.post(webhookUrl, { content });
      console.log('Receita enviada ao Discord com sucesso (única mensagem).');
    } catch (err) {
      console.error('Erro ao enviar para o Discord:', err.message);
    }
  } else {
    const chunkSize = 1000;

    function chunkString(str, size) {
      const numChunks = Math.ceil(str.length / size);
      const chunks = new Array(numChunks);
      for (let i = 0, o = 0; i < numChunks; ++i, o += size) {
        chunks[i] = str.substr(o, size);
      }
      return chunks;
    }

    const chunks = chunkString(jsonString, chunkSize);

    const embeds = chunks.map((chunk, idx) => ({
      title: idx === 0 ? 'Receita transcrita com sucesso!' : null,
      description: `${idx === 0 ? `**Credenciais do cliente:** \`${clientId}\`\n` : ''}\`\`\`json\n${chunk}\n\`\`\``,
      color: 0x00ff00,
    }));

    const MAX_EMBEDS_PER_REQUEST = 10;

    try {
      for (let i = 0; i < embeds.length; i += MAX_EMBEDS_PER_REQUEST) {
        const embedsSlice = embeds.slice(i, i + MAX_EMBEDS_PER_REQUEST);
        await axios.post(webhookUrl, { embeds: embedsSlice });
      }
      console.log('Receita enviada ao Discord com sucesso (embeds divididos).');
    } catch (err) {
      console.error('Erro ao enviar para o Discord:', err.message);
    }
  }
}

app.post('/upload', async (req, res) => {
  const { clientId, clientSecret, codeCompany, whatsapp, name, fileBase64, fileName } = req.body;

  if (!clientId || !clientSecret || !codeCompany || !whatsapp || !name || !fileBase64) {
    return res.status(400).json({ message: 'Campos obrigatórios ausentes.' });
  }

  try {
    const token = await getAccessToken(clientId, clientSecret, process.env.TOKEN_URL);
    console.log('Token gerado com sucesso');

    const result = await uploadPrescription(token, whatsapp, name, fileBase64, fileName || 'receita.jpg', codeCompany);

    if (!result) {
      return res.status(200).json({
        message: 'Receita já enviada. Aguarde alguns minutos antes de tentar novamente.',
      });
    }

    await sendToDiscord(result, clientId);

    res.status(200).json({
      message: 'Receita transcrita com sucesso!',
      data: result,
    });
  } catch (error) {
    const status = error?.response?.status || 500;
    const message = error?.response?.data || error.message;
    res.status(status).json({
      message: 'Erro ao processar receita.',
      detalhes: message,
    });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
