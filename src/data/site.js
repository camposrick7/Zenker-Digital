/**
 * CONFIGURAÇÕES DA MARCA
 * ----------------------------------------------------------------
 * Este é o único arquivo que você precisa editar para colocar os
 * contatos reais da Zenker. Todos os botões, links e o formulário
 * leem as informações daqui.
 */
export const site = {
  name: 'Zenker Digital Studio',
  shortName: 'Zenker',
  slogan: 'Sua marca merece presença digital.',
  description:
    'Estúdio digital que transforma ideias e negócios em experiências digitais profissionais.',

  // Número com DDI + DDD, apenas dígitos: +55 (74) 8862-4385
  whatsapp: '557488624385',
  whatsappMessage:
    'Olá, Zenker! Vim pelo site e gostaria de conversar sobre um projeto digital.',

  // Usuário do Instagram (sem @)
  instagram: 'zenker.digital',

  // Opcional: deixe vazio ('') para ocultar o e-mail em todo o site
  email: '',
}

export const isWhatsAppConfigured = !/^0*$|^550+$/.test(site.whatsapp)

export const navLinks = [
  { id: 'inicio', label: 'Início' },
  { id: 'servicos', label: 'Serviços' },
  { id: 'portfolio', label: 'Portfólio' },
  { id: 'sobre', label: 'Sobre' },
  { id: 'contato', label: 'Contato' },
]
