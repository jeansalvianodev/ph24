const axios = require('axios');

const DEFAULT_TOKEN_URL = 'https://modauth.modfier.com/realms/modAddonPH24/protocol/openid-connect/token';
const DEFAULT_TOKEN_TTL_SECONDS = 240;
const TOKEN_EXPIRY_SAFETY_SECONDS = 30;
const tokenCache = new Map();

function resolveTokenUrl(tokenUrl) {
  const candidate = (tokenUrl || DEFAULT_TOKEN_URL).trim().replace(/^['"]|['"]$/g, '');

  if (
    candidate.includes('ph24api.modfier.com/oauth/token') ||
    candidate.endsWith('/tokenEndFragment')
  ) {
    console.warn(`TOKEN_URL desatualizada. Usando endpoint oficial da documentacao: ${DEFAULT_TOKEN_URL}`);
    return DEFAULT_TOKEN_URL;
  }

  try {
    return new URL(candidate).toString();
  } catch (error) {
    console.warn(`TOKEN_URL invalida. Usando endpoint oficial da documentacao: ${DEFAULT_TOKEN_URL}`);
    return DEFAULT_TOKEN_URL;
  }
}

function getCacheKey(clientId, clientSecret, tokenUrl) {
  return `${tokenUrl}|${clientId}|${clientSecret}`;
}

function getCachedToken(cacheKey) {
  const cached = tokenCache.get(cacheKey);

  if (!cached || cached.expiresAt <= Date.now()) {
    tokenCache.delete(cacheKey);
    return null;
  }

  return cached;
}

async function getAccessToken(clientId, clientSecret, tokenUrl) {
  const resolvedTokenUrl = resolveTokenUrl(tokenUrl);
  const cacheKey = getCacheKey(clientId, clientSecret, resolvedTokenUrl);
  const cached = getCachedToken(cacheKey);

  if (cached) {
    return {
      accessToken: cached.accessToken,
      cacheHit: true,
      expiresAt: cached.expiresAt,
    };
  }

  const params = new URLSearchParams();
  params.append('grant_type', 'client_credentials');
  params.append('client_id', clientId);
  params.append('client_secret', clientSecret);

  try {
    const response = await axios.post(resolvedTokenUrl, params, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    const expiresIn = Number(response.data.expires_in || DEFAULT_TOKEN_TTL_SECONDS);
    const ttlMs = Math.max(expiresIn - TOKEN_EXPIRY_SAFETY_SECONDS, 1) * 1000;
    const expiresAt = Date.now() + ttlMs;
    const accessToken = response.data.access_token;

    tokenCache.set(cacheKey, {
      accessToken,
      expiresAt,
    });

    return {
      accessToken,
      cacheHit: false,
      expiresAt,
    };
  } catch (error) {
    console.error('Erro ao obter token:', error.response?.data || error.message);
    throw error;
  }
}

module.exports = { getAccessToken };
