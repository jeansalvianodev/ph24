const axios = require('axios');
const API_BASE = 'https://ph24api.modfier.com';

async function uploadPrescription(token, whatsapp, name, base64File, fileName = 'receita.jpg', codeCompany) {
  let fileBytes = [];
  try {
    if (!base64File) {
      throw new Error('Arquivo em base64 não fornecido.');
    }

    const fileBuffer = Buffer.from(base64File, 'base64');
    fileBytes = Array.from(fileBuffer).filter((_, i, arr) => i < arr.length);

    if (!fileBytes.length || !whatsapp || !fileName) {
      console.error('Dados inválidos para envio', {
        fileName,
        whatsapp,
        fileBytesLength: fileBytes.length
      });
      throw new Error('Payload incompleto: faltando arquivo ou whatsapp.');
    }

    const payload = {
      bytes: fileBytes,
      fileName,
      whatsapp,
      name,
    };

    const headers = {
      'Content-Type': 'application/json',
      'codeCompany': codeCompany,
      Authorization: `Bearer ${token}`,
    };

    const response = await axios.post(
      `${API_BASE}/api/file/upload-bytes`,
      payload,
      { headers }
    );

    return response.data;

  } catch (error) {
    const status = error.response?.status || 0;
    const responseData = error.response?.data || {};
    let message;

    if (typeof responseData === 'string') {
      message = responseData;
    } else if (responseData.message) {
      message = responseData.message;
    } else {
      message = error.message;
    }

    console.error('Erro no upload da receita:', {
      status,
      message,
      detalhes: responseData,
      fileName,
      fileBytesLength: fileBytes?.length,
      firstBytes: fileBytes?.slice(0, 10),
    });

    throw new Error(message);
  }
}

module.exports = { uploadPrescription };
