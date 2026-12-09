// Simulador da API ViaCEP (mesmo formato de resposta de https://viacep.com.br/ws/{cep}/json/).
import http from 'node:http';

export const CEPS = {
  '01310100': { logradouro: 'Avenida Paulista', complemento: 'de 612 a 1510 - lado par', bairro: 'Bela Vista', localidade: 'São Paulo', uf: 'SP' },
  '20040002': { logradouro: 'Rua da Assembleia', complemento: '', bairro: 'Centro', localidade: 'Rio de Janeiro', uf: 'RJ' },
  '30130010': { logradouro: 'Avenida Afonso Pena', complemento: '', bairro: 'Centro', localidade: 'Belo Horizonte', uf: 'MG' },
  '69005010': { logradouro: 'Rua Dr. Moreira', complemento: '', bairro: 'Centro', localidade: 'Manaus', uf: 'AM' },
};

export function startViaCepMock({ port = 0 } = {}) {
  let down = false;
  const server = http.createServer((req, res) => {
    const m = req.url.match(/^\/ws\/(\w+)\/json\/?$/);
    if (down) {
      res.writeHead(503);
      return res.end('indisponível');
    }
    if (!m || !/^\d{8}$/.test(m[1])) {
      res.writeHead(400, { 'Content-Type': 'text/html' });
      return res.end('<h1>Bad Request</h1>');
    }
    const data = CEPS[m[1]];
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data ? { cep: `${m[1].slice(0, 5)}-${m[1].slice(5)}`, ...data } : { erro: 'true' }));
  });
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () =>
      resolve({
        url: `http://127.0.0.1:${server.address().port}`,
        setDown: (v) => (down = v),
        close: () => new Promise((r) => server.close(r)),
      })
    )
  );
}
