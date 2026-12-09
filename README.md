# Zenker Digital Studio — Website oficial

Site institucional e comercial da **Zenker Digital Studio**, feito em **React + Vite**, com CSS moderno (sem framework), ícones **Lucide** e fontes **Sora** (títulos) e **Inter** (textos) hospedadas junto com o site.

---

## Contatos e configurações

Tudo fica em **`src/data/site.js`**:

| Campo | O que colocar | Exemplo |
|---|---|---|
| `whatsapp` | Número com DDI + DDD, **só dígitos** | `'557488624385'` |
| `instagram` | Usuário do Instagram, **sem @** | `'zenker.digital'` |
| `email` | E-mail de contato (deixe `''` para ocultar) | `'contato@zenker.com.br'` |

> Já configurado: WhatsApp **+55 (74) 8862-4385** (`557488624385`) e Instagram **@zenker.digital**.

Depois, em **`.env`**, defina a URL final do site (usada no Open Graph, no canonical e nos dados estruturados):

```
VITE_SITE_URL=https://seu-dominio.com.br
```

---

## Instalação e uso local

Requisitos: **Node.js 18+** (recomendado 20 ou 22).

```bash
npm install
```

```bash
npm run dev
```

Abra o endereço exibido no terminal (normalmente `http://localhost:5173`).

Para gerar a versão de produção e conferir:

```bash
npm run build
```

```bash
npm run preview
```

---

## Publicação na Vercel

### Opção A — pelo GitHub (recomendada)

1. Crie um repositório no GitHub e envie esta pasta (o `.gitignore` já ignora `node_modules`, `dist` e `.env.local`).
2. Acesse **vercel.com → Add New → Project** e importe o repositório.
3. A Vercel detecta o Vite sozinha. Confira:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Em **Environment Variables**, adicione:
   - `VITE_SITE_URL` = URL final do site (ex.: `https://zenker-digital-studio.vercel.app` ou seu domínio)
   - `VITE_FORM_ENDPOINT` = (opcional, veja abaixo)
5. Clique em **Deploy**. Cada novo push na branch principal publica uma nova versão automaticamente.

### Opção B — pela linha de comando

```bash
npm i -g vercel
```

```bash
vercel
```

```bash
vercel --prod
```

### Domínio próprio

Na Vercel: **Project → Settings → Domains → Add**. Depois de apontar o DNS, atualize `VITE_SITE_URL` e faça um novo deploy.

---

## Formulário de contato — como funciona

O formulário tem validação completa (nome, WhatsApp com máscara, serviço e mensagem) e **envio real**, em um de dois modos:

1. **Padrão (sem configuração):** ao enviar, o WhatsApp da Zenker abre com uma mensagem já formatada contendo todos os campos. O visitante só confirma o envio. Funciona assim que o número estiver em `site.js`.
2. **Com endpoint de formulário (opcional):** para receber os contatos por e-mail, crie um formulário gratuito no [Formspree](https://formspree.io) (ou serviço equivalente que aceite JSON), copie a URL (ex.: `https://formspree.io/f/abcdwxyz`) e defina:
   ```
   VITE_FORM_ENDPOINT=https://formspree.io/f/abcdwxyz
   ```
   O botão passa a se chamar "Enviar mensagem", os dados são enviados por POST e, se der erro, o visitante recebe um link para enviar pelo WhatsApp. Há um campo anti-spam invisível (`_gotcha`).

---

## Estrutura de pastas

```
zenker-digital-studio/
├── index.html                # SEO, Open Graph, Twitter Card, JSON-LD, favicons
├── public/                   # favicon.svg/png, og-image.jpg, manifest, robots.txt
├── brand-source/             # arquivos originais da marca (não vão para o site)
├── src/
│   ├── main.jsx              # entrada da aplicação + fontes
│   ├── App.jsx               # ordem das seções
│   ├── assets/               # imagens otimizadas (logo em WebP)
│   ├── data/                 # CONTEÚDO EDITÁVEL
│   │   ├── site.js           # contatos, slogan, menu
│   │   ├── services.js       # serviços
│   │   ├── projects.js       # portfólio
│   │   └── content.js        # valores, processo, diferenciais
│   ├── components/           # peças reutilizáveis
│   │   ├── Header.jsx, Footer.jsx, Logo.jsx, Button.jsx, Reveal.jsx …
│   │   ├── ContactForm.jsx, ProjectModal.jsx, ProjectShowcase.jsx
│   │   └── mockups/          # painel e ilustrações de interface (hero e serviços)
│   ├── sections/             # Hero, About, Services, Portfolio, Process,
│   │                         # WhyZenker, CallToAction, Contact
│   ├── hooks/                # scroll, seção ativa, bloqueio de scroll
│   ├── utils/                # links de WhatsApp/Instagram, rolagem suave
│   └── styles/               # CSS dividido por área (tokens, base, seções…)
└── vercel.json               # cache de longa duração para os assets
```

---

## Como editar o conteúdo

- **Textos de serviços, processo, valores e diferenciais:** `src/data/services.js` e `src/data/content.js`.
- **Portfólio:** `src/data/projects.js`
  - Só entram projetos com imagem real (print do site). Hoje: **Shekinah Eventos**.
  - Para adicionar um projeto: salve o print em `src/assets/projects/` (de preferência em `.webp`, com ~1600 px de largura), importe-o em `projects.js` e copie o bloco da Shekinah, ajustando os textos.
  - `url`: quando o site estiver no ar, coloque o link aqui. O botão **"Visitar site"** aparece automaticamente no detalhe do projeto.
- **Cores e espaçamentos:** `src/styles/tokens.css` (paleta oficial já aplicada).

---

## O que já está implementado

- Header fixo transparente → grafite ao rolar, com destaque da seção ativa
- Menu mobile em tela cheia (animação, fecha com Esc, trava o scroll)
- Hero com composição de interfaces (painel, site mobile, código) e parallax sutil no cursor
- Serviços interativos: lista + ilustração que muda por serviço (acordeão no mobile)
- Portfólio com prints reais em moldura de navegador e modal de detalhes
- Processo com linha que se preenche conforme a rolagem
- Diferenciais em grid "bento" com microilustrações
- CTA com WhatsApp, formulário validado, WhatsApp flutuante
- Animações suaves de entrada ao rolar e transições longas e suaves; tudo respeita `prefers-reduced-motion`
- Acessibilidade: link "pular para o conteúdo", foco visível, `aria-*`, modal com foco preso, contraste adequado
- SEO: title/description, canonical, Open Graph, Twitter Card, dados estruturados (JSON-LD), robots.txt, manifest e favicons
