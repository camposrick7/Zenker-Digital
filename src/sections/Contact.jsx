import { Mail, ArrowUpRight } from 'lucide-react'
import SectionHeading from '../components/SectionHeading.jsx'
import Reveal from '../components/Reveal.jsx'
import ContactForm from '../components/ContactForm.jsx'
import { WhatsAppIcon, InstagramIcon } from '../components/BrandIcons.jsx'
import { site } from '../data/site.js'
import { whatsappLink, instagramLink, instagramHandle, emailLink } from '../utils/links.js'

export default function Contact() {
  const channels = [
    { icon: WhatsAppIcon, label: 'WhatsApp', value: 'Conversar agora', href: whatsappLink(), primary: true },
    { icon: InstagramIcon, label: 'Instagram', value: instagramHandle, href: instagramLink },
    site.email && { icon: Mail, label: 'E-mail', value: site.email, href: emailLink },
  ].filter(Boolean)

  return (
    <section id="contato" className="section contact" aria-labelledby="contact-title">
      <div className="container contact__layout">
        <div className="contact__aside">
          <SectionHeading
            id="contact-title"
            eyebrow="Contato"
            title="Vamos tirar sua ideia do papel?"
            text="Preencha o formulário ou fale direto com a gente. Conte o que você precisa e vamos encontrar a melhor solução para o seu negócio."
          />
          <ul className="channels">
            {channels.map(({ icon: Icon, label, value, href, primary }, i) => (
              <Reveal as="li" key={label} delay={200 + i * 80}>
                <a
                  className={`channel ${primary ? 'channel--primary' : ''}`}
                  href={href}
                  target={href.startsWith('mailto') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                >
                  <span className="channel__icon" aria-hidden="true"><Icon size={20} /></span>
                  <span className="channel__body">
                    <small>{label}</small>
                    <strong>{value}</strong>
                  </span>
                  <ArrowUpRight className="channel__arrow" size={18} aria-hidden="true" />
                </a>
              </Reveal>
            ))}
          </ul>
        </div>

        <Reveal className="contact__card" delay={120}>
          <ContactForm />
        </Reveal>
      </div>
    </section>
  )
}
