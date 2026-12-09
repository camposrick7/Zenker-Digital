# Doce Encanto: loja de panetones

Loja virtual com **entrega em domicílio** (sem retirada), produto único (**Panetone Cacau Show**), checkout transparente do **Mercado Pago** (PIX e cartão de crédito), confirmação por **webhook** e **painel administrativo**.

- **Backend:** Node.js 22 + Express, banco SQLite embutido (`node:sqlite`). Não há outro serviço para instalar.
- **Frontend:** HTML, CSS e JavaScript puros, servidos pelo próprio backend. Não há etapa de build.
- **Identidade visual:** chocolate, dourado e laço vermelho, com o logo oficial em `public/img/logo-dark.svg`.

---

## Regras de negócio implementadas

| Regra | Como funciona |
|---|---|
| Somente entrega | O checkout exige CEP e endereço completo. A retirada não existe. |
| CEP automático | O CEP é consultado no **ViaCEP** e preenche rua, bairro, cidade e UF. O servidor confere de novo no ViaCEP se a UF bate com o CEP. Se o ViaCEP estiver fora do ar, o cliente preenche o endereço manualmente (o painel mostra "CEP não verificado"). |
| Frete | Configurado no painel: valor único ou tabela por UF, acréscimo por unidade extra, frete grátis acima de um valor e estados atendidos. Aparece **separado** do valor dos produtos. |
| Produto | Um único produto. Preço original de R$ 180,00 e promocional de R$ 59,90, os dois editáveis no painel. O cliente escolhe a quantidade e o subtotal se atualiza sozinho. |
| Estoque | O estoque é reservado quando o pedido é criado. Se o pagamento expirar, volta ao estoque automaticamente. O admin altera o estoque no painel. |
| Preço e estoque validados no backend | O navegador envia apenas a quantidade. Preço, frete e total são calculados no servidor. |
| PIX | QR Code e "copia e cola" gerados pela API do Mercado Pago, válidos por 30 min. A página atualiza sozinha quando o pagamento é confirmado. |
| Cartão | Formulário seguro do Mercado Pago (Card Payment Brick, dentro do site), com até 12x. Os dados do cartão **não passam pelo servidor da loja**. |
| Confirmação | Webhook com **assinatura HMAC validada** (`x-signature`). O status é sempre buscado na **API do Mercado Pago** e o pedido só vira "aprovado" com valor, moeda e referência conferidos. |
| Retorno à página de sucesso | Abrir `/pedido/aprovado` não aprova nada. A página consulta o servidor e redireciona para pendente ou recusado se for o caso. |
| Webhook perdido | Enquanto o cliente acompanha o pedido, e no painel com o botão "Consultar no Mercado Pago", o servidor reconsulta a API. |
| Cobrança dupla | Ao trocar de PIX para cartão, o PIX em aberto é cancelado no MP. Um segundo cartão fica bloqueado enquanto outro está em análise. |
| Páginas de status | `/pedido/aprovado`, `/pedido/pendente`, `/pedido/recusado`. A página de recusa oferece "Tentar novamente". |

## Painel administrativo (`/admin`)

- **Faturamento:** total, hoje, produtos x fretes, ticket médio, gráfico de 30 dias e vendas por forma de pagamento.
- **Pedidos:** filtros (a enviar, em rota, entregues, pendentes), busca por nome, e-mail, CPF ou telefone. No detalhe: dados do cliente, endereço, botões "Saiu para entrega" e "Entregue", observações e histórico.
- **Pagamentos:** todas as tentativas registradas no Mercado Pago, com status e motivo da recusa.
- **Produto e estoque:** preço promocional, preço "De", estoque, ativo ou inativo, descrição e imagem.
- **Frete:** toda a configuração de entrega.
- **Notificações MP:** registro dos webhooks recebidos e se a assinatura era válida.

Proteção: senha com hash scrypt, cookie de sessão assinado (HttpOnly, SameSite=Strict, Secure em HTTPS), limite de tentativas de login e verificação anti-CSRF.

---

## Rodar localmente (modo simulado, sem credenciais)

```bash
npm install
```

```bash
npm run dev:mock
```

Abra `http://localhost:3000`. Painel: `http://localhost:3000/admin` (usuário `admin`, senha `admin12345`).

Esse modo usa **simuladores** do Mercado Pago e do ViaCEP, então nenhum valor real é cobrado.
- CEPs de teste: `01310-100` (SP), `20040-002` (RJ), `30130-010` (MG), `69005-010` (AM).
- Cartão: no nome do titular, `APRO` aprova, `OTHE` recusa e `CONT` deixa em análise.
- Para aprovar um PIX no simulador, use o endereço que aparece no terminal.

## Testes automatizados

```bash
npm test
```

São 31 testes: API (pedidos, preços, estoque, frete, PIX, cartão, webhook assinado e não assinado, valor divergente, expiração, painel) e **navegador real** (Playwright/Chromium). O fluxo do navegador cobre carrinho → dados → endereço via CEP → resumo → PIX → aprovação por webhook. Cobre também cartão recusado → nova tentativa aprovada, cartão em análise e o painel completo.

---

## Colocar no ar com o Mercado Pago real

### 1. Credenciais
1. Acesse **mercadopago.com.br/developers → Suas integrações → Criar aplicação** e escolha "Pagamentos online" → "Checkout Transparente".
2. Em **Credenciais de teste**, copie a *Public Key* e o *Access Token*.
3. Gere o hash da senha do painel e um segredo de sessão:
   ```bash
   npm run hash-password -- "uma senha forte aqui"
   ```
   ```bash
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. Copie `.env.example` para `.env` e preencha os valores. O `.env` nunca vai para o Git.

### 2. Hospedagem
O app precisa de um **servidor Node contínuo com disco persistente**, porque o banco SQLite fica em `data/` e há uma rotina que expira pedidos. Funciona em Render (com *Persistent Disk*), Railway (com *Volume*), Fly.io ou uma VPS. Há um `Dockerfile` pronto, com volume em `/app/data`.
> A Vercel (usada no site da Zenker) **não serve** para este backend do jeito que está, porque não tem disco persistente.

Comando de início: `npm start`. Defina `PUBLIC_URL` com o endereço **https** final.

### 3. Webhook
Em **Suas integrações → sua aplicação → Webhooks → Configurar notificações**:
- URL: `https://SEU-DOMINIO/api/webhooks/mercadopago`
- Evento: **Pagamentos**
- Copie a **assinatura secreta** para `MP_WEBHOOK_SECRET`.
- Use o botão "Simular notificação" do Mercado Pago. Ela deve aparecer em **Painel → Notificações MP** com assinatura válida.

### 4. Teste com credenciais de teste (antes de vender)
Use os [cartões de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-api/integration-test/test-cards) e titular `APRO`, `OTHE` ou `CONT`. Para o PIX, use um usuário comprador de teste. Confira cada caso:
- [ ] PIX pago → página "Pedido aprovado" e pedido "Aprovado / A enviar" no painel
- [ ] Cartão `APRO` → aprovado; `OTHE` → página de recusa → nova tentativa
- [ ] Cartão `CONT` → página de pendente
- [ ] Webhook aparece como "válida" no painel
- [ ] Estoque baixa na compra e volta em pedido expirado

### 5. Produção
Troque `MP_ACCESS_TOKEN` e `MP_PUBLIC_KEY` pelas **credenciais de produção** (o MP exige a conta verificada) e faça uma compra real de valor baixo.

---

## Personalização
- **Foto do produto:** coloque a imagem em `public/img/` (ex.: `panetone.jpg`) e informe `/img/panetone.jpg` em *Painel → Produto e estoque*. A ilustração atual (`panetone.svg`) é provisória.
- **Logo:** `public/img/logo-dark.svg` (logo oficial, versão para fundo escuro) e `public/img/logo-emblem.svg` (emblema, usado como ícone).
- **Textos da página:** `public/index.html`.

## Estrutura
```
server/        backend (app.js, rotas, Mercado Pago, pedidos, frete, autenticação)
public/        loja, checkout, páginas de status e painel
test/          testes de API e de navegador + simuladores do MP e do ViaCEP
scripts/       dev-mock.js (modo simulado) e hash-password.js
```
