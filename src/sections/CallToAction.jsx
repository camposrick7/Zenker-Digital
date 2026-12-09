import Reveal from '../components/Reveal.jsx'
import Button from '../components/Button.jsx'
import { ZMark } from '../components/Logo.jsx'
import { WhatsAppIcon } from '../components/BrandIcons.jsx'
import { whatsappLink, scrollToId } from '../utils/links.js'

export default function CallToAction() {
  return (
    <section className="section cta" aria-labelledby="cta-title">
      <div className="container">
        <Reveal className="cta__panel">
          <div className="cta__bg" aria-hidden="true">
            <span className="cta__beam" />
            <ZMark size={560} className="cta__mark" />
            <span className="cta__ring cta__ring--1" />
            <span className="cta__ring cta__ring--2" />
          </div>
          <div className="cta__content">
            <p className="eyebrow eyebrow--center">
              <span className="eyebrow__dot" aria-hidden="true" />
              Vamos conversar
            </p>
            <h2 id="cta-title" className="cta__title">
              Seu próximo projeto digital <span className="text-gradient">começa aqui.</span>
            </h2>
            <p className="cta__text">
              Tem uma ideia ou deseja transformar a presença digital da sua empresa? Vamos conversar e encontrar a
              melhor solução para o seu negócio.
            </p>
            <div className="cta__actions">
              <Button href={whatsappLink()} external size="lg" icon={null} iconLeft={WhatsAppIcon} className="btn--glow">
                Começar meu projeto
              </Button>
              <Button
                href="#contato"
                variant="link"
                onClick={(e) => {
                  e.preventDefault()
                  scrollToId('contato')
                }}
              >
                Prefiro preencher o formulário
              </Button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
