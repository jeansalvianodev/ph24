const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();

function resolveApiBaseUrl() {
  if (configuredBaseUrl) {
    return configuredBaseUrl.replace(/\/+$/, '');
  }

  const { protocol, hostname } = window.location;
  return `${protocol}//${hostname}:3001`;
}

export const API_BASE_URL = resolveApiBaseUrl();
