import shekinah1600 from '../assets/projects/shekinah-1600.webp'
import shekinah900 from '../assets/projects/shekinah-900.webp'

/**
 * PORTFÓLIO
 * ----------------------------------------------------------------
 * Apenas projetos com imagens reais.
 *
 * image: { src, srcSet, width, height, alt } — print do site (desktop)
 * url:   link do site publicado. Quando preenchido, aparece o botão
 *        "Visitar site" no detalhe do projeto.
 * displayUrl: endereço exibido na barra do navegador do mockup.
 *
 * Para adicionar um projeto: salve o print em src/assets/projects/,
 * importe aqui e acrescente um novo item à lista.
 */
export const projects = [
  {
    id: 'shekinah',
    name: 'Shekinah Eventos',
    category: 'Site institucional · Casamentos e eventos',
    year: '2026',
    description:
      'Site para uma empresa de casamentos e eventos no Distrito Federal: fotografia em tela cheia, tipografia elegante e um caminho direto para o pedido de orçamento.',
    features: [
      'Hero com fotografia em tela cheia',
      'Apresentação da empresa',
      'Experiências e portfólio de eventos',
      'Solicitação de orçamento',
    ],
    accent: '#C9B08A',
    displayUrl: 'shekinaheventos.com.br',
    url: '',
    image: {
      src: shekinah1600,
      srcSet: `${shekinah900} 900w, ${shekinah1600} 1600w`,
      width: 1600,
      height: 712,
      alt: 'Página inicial do site da Shekinah Eventos: cerimônia de casamento ao ar livre com o título "Momentos únicos. Histórias eternas."',
    },
  },
]
