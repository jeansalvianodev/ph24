const axios = require('axios');

const DEFAULT_API_BASE = 'https://ph24api.modfier.com';
const DEFAULT_PH24_UPLOAD_TIMEOUT_MS = 60000;

function resolveTimeoutMs() {
  const timeoutMs = Number(process.env.PH24_UPLOAD_TIMEOUT_MS || DEFAULT_PH24_UPLOAD_TIMEOUT_MS);

  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    console.warn(`PH24_UPLOAD_TIMEOUT_MS invalido. Usando ${DEFAULT_PH24_UPLOAD_TIMEOUT_MS}ms.`);
    return DEFAULT_PH24_UPLOAD_TIMEOUT_MS;
  }

  return timeoutMs;
}

function resolveApiBase() {
  const candidate = (process.env.PH24_API_BASE_URL || DEFAULT_API_BASE).trim().replace(/\/+$/, '');

  try {
    return new URL(candidate).origin;
  } catch (error) {
    console.warn(`PH24_API_BASE_URL invalida. Usando endpoint oficial da documentacao: ${DEFAULT_API_BASE}`);
    return DEFAULT_API_BASE;
  }
}

function base64ToSignedByteArray(base64File) {
  const cleanBase64 = base64File.includes(',') ? base64File.split(',').pop() : base64File;
  const fileBuffer = Buffer.from(cleanBase64, 'base64');
  const fileBytes = new Array(fileBuffer.length);

  for (let i = 0; i < fileBuffer.length; i += 1) {
    const byte = fileBuffer[i];
    fileBytes[i] = byte > 127 ? byte - 256 : byte;
  }

  return fileBytes;
}

function now() {
  return process.hrtime.bigint();
}

function elapsedMs(start) {
  return Number(process.hrtime.bigint() - start) / 1_000_000;
}

function roundMs(ms) {
  return Math.round(ms * 100) / 100;
}

function pickTraceHeaders(headers = {}) {
  const traceHeaderNames = [
    'x-request-id',
    'x-correlation-id',
    'x-amzn-trace-id',
    'cf-ray',
    'server',
    'date',
  ];

  return traceHeaderNames.reduce((acc, headerName) => {
    if (headers[headerName]) {
      acc[headerName] = headers[headerName];
    }

    return acc;
  }, {});
}

async function uploadPrescription(token, whatsapp, name, base64File, fileName = 'receita.jpg', codeCompany) {
  let fileBytes = [];
  const uploadStart = now();
  const timings = {};
  try {
    if (!base64File) {
      throw new Error('Arquivo em base64 não fornecido.');
    }

    const bytesStart = now();
    fileBytes = base64ToSignedByteArray(base64File);
    timings.bytesConversionMs = roundMs(elapsedMs(bytesStart));
    const normalizedWhatsapp = String(whatsapp || '').replace(/\D/g, '');

    if (!fileBytes.length || !normalizedWhatsapp || !fileName) {
      console.error('Dados inválidos para envio', {
        fileName,
        whatsapp: normalizedWhatsapp,
        fileBytesLength: fileBytes.length
      });
      throw new Error('Payload incompleto: faltando arquivo ou whatsapp.');
    }

    const payload = {
      bytes: fileBytes,
      fileName,
      whatsapp: normalizedWhatsapp,
      name,
    };

    const headers = {
      'Content-Type': 'application/json',
      'codeCompany': codeCompany,
      Authorization: `Bearer ${token}`,
    };

    const ph24Start = now();
    const ph24TimeoutMs = resolveTimeoutMs();
    const response = await axios.post(
      `${resolveApiBase()}/api/file/upload-bytes`,
      payload,
      {
        headers,
        timeout: ph24TimeoutMs,
      }
    );
    timings.ph24RequestMs = roundMs(elapsedMs(ph24Start));
    timings.uploadServiceTotalMs = roundMs(elapsedMs(uploadStart));

    const ph24TraceHeaders = pickTraceHeaders(response.headers);

    console.log('Tempos upload PH24:', {
      ...timings,
      fileName,
      fileBytesLength: fileBytes.length,
      ph24Status: response.status,
      ph24TraceHeaders,
    });

    return {
      data: response.data,
      timings,
      meta: {
        fileBytesLength: fileBytes.length,
        ph24Status: response.status,
        ph24TraceHeaders,
      },
    };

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
      code: error.code,
      fileName,
      fileBytesLength: fileBytes?.length,
      firstBytes: fileBytes?.slice(0, 10),
      ph24TraceHeaders: pickTraceHeaders(error.response?.headers),
    });

    if (error.code === 'ECONNABORTED') {
      throw new Error(`Timeout ao aguardar retorno da PH24 (${resolveTimeoutMs()}ms).`);
    }

    throw new Error(message);
  }
}

module.exports = { uploadPrescription };
