import Reveal from '../components/Reveal.jsx'
import { values } from '../data/content.js'
import brandImg from '../assets/zenker-brand.webp'

export default function About() {
  return (
    <section id="sobre" className="section about" aria-labelledby="about-title">
      <div className="container">
        <Reveal as="p" className="eyebrow">
          <span className="eyebrow__dot" aria-hidden="true" />
          Sobre a Zenker
        </Reveal>
        <Reveal as="h2" id="about-title" className="about__title" delay={80}>
          Não criamos apenas sites. <span>Criamos experiências para marcas que querem evoluir.</span>
        </Reveal>

        <div className="about__grid">
          <Reveal className="about__visual" delay={120}>
            <figure className="brand-card">
              <img
                src={brandImg}
                alt="Logotipo da Zenker Digital Studio: monograma Z prateado com detalhe roxo"
                width="1100"
                height="760"
                loading="lazy"
                decoding="async"
              />
              <figcaption>
                <span>Zenker Digital Studio</span>
                <span className="brand-card__slogan">“Sua marca merece presença digital.”</span>
              </figcaption>
              <span className="brand-card__corner brand-card__corner--tl" aria-hidden="true" />
              <span className="brand-card__corner brand-card__corner--br" aria-hidden="true" />
            </figure>
          </Reveal>

          <div className="about__content">
            <Reveal as="p" className="about__lead" delay={160}>
              A Zenker Digital Studio nasceu com o propósito de ajudar empresas e empreendedores a fortalecerem sua
              presença digital através de soluções modernas, funcionais e personalizadas.
            </Reveal>
            <Reveal as="p" className="about__text" delay={220}>
              Cada projeto começa entendendo o seu negócio — e termina em um site que comunica com clareza, funciona
              bem em qualquer tela e representa a sua marca com o nível de acabamento que ela merece.
            </Reveal>

            <ul className="values" aria-label="Nossos valores">
              {values.map(({ icon: Icon, title, text }, i) => (
                <Reveal as="li" className="value" key={title} delay={260 + i * 70}>
                  <span className="value__icon" aria-hidden="true">
                    <Icon size={20} strokeWidth={1.7} />
                  </span>
                  <span className="value__body">
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </span>
                </Reveal>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
