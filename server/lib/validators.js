export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
];

export const onlyDigits = (s) => String(s ?? '').replace(/\D/g, '');

export function isValidCpf(value) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const calc = (len) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(cpf[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(cpf[9]) && calc(10) === Number(cpf[10]);
}

export const isValidEmail = (s) =>
  typeof s === 'string' && s.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim());

export function isValidPhone(s) {
  const d = onlyDigits(s);
  return (d.length === 10 || d.length === 11) && !/^(\d)\1+$/.test(d) && Number(d.slice(0, 2)) >= 11;
}

export const isValidCep = (s) => /^\d{8}$/.test(onlyDigits(s)) && onlyDigits(s) !== '00000000';

/** Limpa texto livre: remove caracteres de controle e limita o tamanho. */
export function cleanText(s, max = 120) {
  return String(s ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/**
 * Valida os dados do checkout. Retorna { ok, errors, data }.
 * errors é um objeto campo -> mensagem, para exibir no formulário.
 */
export function validateCheckout(body, { maxQty }) {
  const errors = {};
  const c = body?.customer ?? {};
  const a = body?.address ?? {};

  const name = cleanText(c.name, 100);
  if (name.split(' ').filter(Boolean).length < 2 || name.length < 5) errors.name = 'Informe nome e sobrenome.';
  const email = cleanText(c.email, 120).toLowerCase();
  if (!isValidEmail(email)) errors.email = 'E-mail inválido.';
  const phone = onlyDigits(c.phone);
  if (!isValidPhone(phone)) errors.phone = 'Telefone com DDD inválido.';
  const cpf = onlyDigits(c.cpf);
  if (!isValidCpf(cpf)) errors.cpf = 'CPF inválido.';

  const cep = onlyDigits(a.cep);
  if (!isValidCep(cep)) errors.cep = 'CEP inválido.';
  const street = cleanText(a.street, 120);
  if (street.length < 3) errors.street = 'Informe a rua.';
  const number = cleanText(a.number, 12);
  if (!number) errors.number = 'Informe o número (ou "S/N").';
  const complement = cleanText(a.complement, 60);
  const neighborhood = cleanText(a.neighborhood, 80);
  if (neighborhood.length < 2) errors.neighborhood = 'Informe o bairro.';
  const city = cleanText(a.city, 80);
  if (city.length < 2) errors.city = 'Informe a cidade.';
  const uf = cleanText(a.uf, 2).toUpperCase();
  if (!UFS.includes(uf)) errors.uf = 'UF inválida.';
  const reference = cleanText(a.reference, 120);

  const quantity = Number(body?.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) errors.quantity = 'Quantidade inválida.';
  else if (quantity > maxQty) errors.quantity = `Máximo de ${maxQty} unidades por pedido.`;

  return {
    ok: Object.keys(errors).length === 0,
    errors,
    data: {
      customer: { name, email, phone, cpf },
      address: { cep, street, number, complement, neighborhood, city, uf, reference },
      quantity,
    },
  };
}
