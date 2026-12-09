import { Building2, ShoppingBag, LayoutGrid, MousePointerClick, UtensilsCrossed, LayoutDashboard } from 'lucide-react'

export const services = [
  {
    id: 'institucional',
    icon: Building2,
    title: 'Sites institucionais',
    short: 'Institucional',
    description:
      'Sites profissionais para empresas, clínicas, escritórios e prestadores de serviços que precisam transmitir credibilidade e ser encontrados.',
    includes: ['Páginas sob medida', 'Apresentação de serviços', 'Contato e localização'],
  },
  {
    id: 'loja',
    icon: ShoppingBag,
    title: 'Lojas virtuais',
    short: 'E-commerce',
    description:
      'Experiências de compra digitais para empresas que desejam vender pela internet, com vitrine organizada e jornada de compra clara.',
    includes: ['Vitrine de produtos', 'Carrinho de compras', 'Páginas de produto'],
  },
  {
    id: 'catalogo',
    icon: LayoutGrid,
    title: 'Catálogos digitais',
    short: 'Catálogo',
    description:
      'Vitrines online para apresentar produtos, modelos, preços e informações — com pedidos direcionados para o seu atendimento.',
    includes: ['Filtros por categoria', 'Preços e variações', 'Pedido via WhatsApp'],
  },
  {
    id: 'landing',
    icon: MousePointerClick,
    title: 'Landing pages',
    short: 'Landing page',
    description:
      'Páginas estratégicas para campanhas, lançamentos e captação de clientes, com mensagem direta e foco em uma única ação.',
    includes: ['Estrutura de conversão', 'Formulário de captação', 'Chamada para ação'],
  },
  {
    id: 'cardapio',
    icon: UtensilsCrossed,
    title: 'Cardápios digitais',
    short: 'Cardápio',
    description:
      'Cardápios online para restaurantes, pizzarias, lanchonetes e outros estabelecimentos — fáceis de atualizar e de acessar pelo celular.',
    includes: ['Categorias e fotos', 'Acesso por QR Code', 'Pedido pelo WhatsApp'],
  },
  {
    id: 'sistema',
    icon: LayoutDashboard,
    title: 'Sistemas e painéis administrativos',
    short: 'Sistemas',
    description:
      'Soluções personalizadas para gerenciar produtos, conteúdos e informações do seu negócio em um só lugar.',
    includes: ['Painel de gestão', 'Cadastro de conteúdos', 'Acesso com login'],
  },
]
