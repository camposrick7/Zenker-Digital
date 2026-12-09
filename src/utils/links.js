import { site, isWhatsAppConfigured } from '../data/site.js'

export function whatsappLink(message = site.whatsappMessage) {
  return `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(message)}`
}

export const instagramLink = `https://instagram.com/${site.instagram}`
export const instagramHandle = `@${site.instagram}`
export const emailLink = site.email ? `mailto:${site.email}` : ''

if (import.meta.env.DEV && !isWhatsAppConfigured) {
  console.warn(
    '[Zenker] Configure o número real de WhatsApp em src/data/site.js antes de publicar.'
  )
}

export function scrollToId(id) {
  const el = document.getElementById(id)
  if (!el) return
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  history.replaceState(null, '', `#${id}`)
}
