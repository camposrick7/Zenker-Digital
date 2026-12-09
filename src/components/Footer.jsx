import { ArrowUp } from 'lucide-react'
import Logo from './Logo.jsx'
import { WhatsAppIcon, InstagramIcon } from './BrandIcons.jsx'
import { navLinks, site } from '../data/site.js'
import { services } from '../data/services.js'
import { scrollToId, whatsappLink, instagramLink, instagramHandle, emailLink } from '../utils/links.js'

export default function Footer() {
  const go = (id) => (e) => {
    e.preventDefault()
    scrollToId(id)
  }
  const year = new Date().getFullYear()

  return (
    <footer className="footer">
      <div className="container">
        <div className="footer__top">
          <div className="footer__brand">
            <Logo />
            <p>Estúdio digital que transforma ideias e negócios em experiências digitais profissionais.</p>
            <p className="footer__slogan">{site.slogan}</p>
          </div>

          <nav className="footer__col" aria-label="Links do site">
            <h3>Navegação</h3>
            <ul>
              {navLinks.map((l) => (
                <li key={l.id}><a href={`#${l.id}`} onClick={go(l.id)}>{l.label}</a></li>
              ))}
            </ul>
          </nav>

          <div className="footer__col">
            <h3>Serviços</h3>
            <ul>
              {services.map((s) => (
                <li key={s.id}><a href="#servicos" onClick={go('servicos')}>{s.title}</a></li>
              ))}
            </ul>
          </div>

          <div className="footer__col">
            <h3>Contato</h3>
            <ul className="footer__social">
              <li><a href={whatsappLink()} target="_blank" rel="noopener noreferrer"><WhatsAppIcon size={17} /> WhatsApp</a></li>
              <li><a href={instagramLink} target="_blank" rel="noopener noreferrer"><InstagramIcon size={17} /> {instagramHandle}</a></li>
              {site.email && <li><a href={emailLink}>{site.email}</a></li>}
            </ul>
          </div>
        </div>

        <div className="footer__bottom">
          <p>© {year} Zenker Digital Studio. Todos os direitos reservados.</p>
          <a href="#inicio" className="footer__top-link" onClick={go('inicio')}>
            Voltar ao topo <ArrowUp size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
      <div className="footer__word" aria-hidden="true">ZENKER</div>
    </footer>
  )
}
