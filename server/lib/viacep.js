// Consulta de CEP pela API pública ViaCEP (https://viacep.com.br), com cache em memória.

const cache = new Map();
const TTL = 24 * 60 * 60 * 1000;

export class CepNotFoundError extends Error {}
export class CepServiceError extends Error {}

export async function lookupCep(base, cep, { timeoutMs = 5000 } = {}) {
  const hit = cache.get(cep);
  if (hit && hit.until > Date.now()) return hit.value;

  let res;
  try {
    res = await fetch(`${base}/ws/${cep}/json/`, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) {
    throw new CepServiceError(`ViaCEP indisponível: ${e.message}`);
  }
  if (res.status === 400) throw new CepNotFoundError('CEP inválido');
  if (!res.ok) throw new CepServiceError(`ViaCEP respondeu ${res.status}`);
  const j = await res.json().catch(() => null);
  if (!j) throw new CepServiceError('Resposta inválida do ViaCEP');
  if (j.erro) throw new CepNotFoundError('CEP não encontrado');

  const value = {
    cep,
    street: j.logradouro || '',
    complement: j.complemento || '',
    neighborhood: j.bairro || '',
    city: j.localidade || '',
    uf: (j.uf || '').toUpperCase(),
  };
  cache.set(cep, { value, until: Date.now() + TTL });
  return value;
}

export function clearCepCache() {
  cache.clear();
}
