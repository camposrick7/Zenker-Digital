import { useEffect, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import Logo from './Logo.jsx'
import Button from './Button.jsx'
import { WhatsAppIcon, InstagramIcon } from './BrandIcons.jsx'
import { navLinks } from '../data/site.js'
import { scrollToId, whatsappLink, instagramLink, instagramHandle } from '../utils/links.js'
import { useScrolled, useActiveSection, useLockBody } from '../hooks/useScrollState.js'

const ids = navLinks.map((l) => l.id)

export default function Header() {
  const scrolled = useScrolled(24)
  const active = useActiveSection(ids)
  const [open, setOpen] = useState(false)
  useLockBody(open)

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    const onResize = () => window.innerWidth > 960 && setOpen(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [open])

  const go = (e, id) => {
    e.preventDefault()
    setOpen(false)
    // aguarda o menu fechar antes de rolar (evita salto com o scroll bloqueado)
    requestAnimationFrame(() => scrollToId(id))
  }

  return (
    <header className={`header ${scrolled ? 'is-scrolled' : ''} ${open ? 'is-open' : ''}`}>
      <div className="container header__inner">
        <a href="#inicio" className="header__logo" onClick={(e) => go(e, 'inicio')} aria-label="Zenker Digital Studio — voltar ao início">
          <Logo />
        </a>

        <nav className="header__nav" aria-label="Navegação principal">
          <ul>
            {navLinks.map((l) => (
              <li key={l.id}>
                <a
                  href={`#${l.id}`}
                  onClick={(e) => go(e, l.id)}
                  className={active === l.id ? 'is-active' : ''}
                  aria-current={active === l.id ? 'true' : undefined}
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="header__actions">
          <Button href="#contato" size="sm" onClick={(e) => go(e, 'contato')} className="header__cta">
            Solicitar orçamento
          </Button>
          <button
            type="button"
            className="burger"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen((v) => !v)}
          >
            <span /><span />
          </button>
        </div>
      </div>

      <div id="mobile-menu" className="mobile-menu" aria-hidden={!open}>
        <div className="mobile-menu__glow" aria-hidden="true" />
        <nav aria-label="Menu mobile">
          <ul>
            {navLinks.map((l, i) => (
              <li key={l.id} style={{ '--i': i }}>
                <a href={`#${l.id}`} onClick={(e) => go(e, l.id)} className={active === l.id ? 'is-active' : ''}>
                  <span className="mobile-menu__n">0{i + 1}</span>
                  {l.label}
                  <ArrowUpRight size={20} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mobile-menu__foot">
          <Button href="#contato" onClick={(e) => go(e, 'contato')} className="btn--block">
            Solicitar orçamento
          </Button>
          <div className="mobile-menu__social">
            <a href={whatsappLink()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={18} /> WhatsApp</a>
            <a href={instagramLink} target="_blank" rel="noopener noreferrer"><InstagramIcon size={18} /> {instagramHandle}</a>
          </div>
        </div>
      </div>
    </header>
  )
}
