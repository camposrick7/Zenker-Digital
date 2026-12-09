import { useCallback, useState } from 'react'
import { ArrowUpRight, Plus } from 'lucide-react'
import SectionHeading from '../components/SectionHeading.jsx'
import Reveal from '../components/Reveal.jsx'
import ProjectShowcase from '../components/ProjectShowcase.jsx'
import ProjectModal from '../components/ProjectModal.jsx'
import Button from '../components/Button.jsx'
import { projects } from '../data/projects.js'
import { whatsappLink } from '../utils/links.js'

export default function Portfolio() {
  const [open, setOpen] = useState(null)
  const close = useCallback(() => setOpen(null), [])

  return (
    <section id="portfolio" className="section portfolio" aria-labelledby="portfolio-title">
      <div className="container">
        <div className="portfolio__head">
          <SectionHeading
            id="portfolio-title"
            eyebrow="Portfólio"
            title={<>Projetos que mostram <span className="muted">o que podemos construir juntos.</span></>}
          />
          <Reveal as="p" className="section-text portfolio__note" delay={160}>
            Cada projeto é desenhado a partir da identidade e dos objetivos do cliente — nada de modelos prontos.
          </Reveal>
        </div>

        <div className="portfolio__grid">
          {projects.map((p, i) => (
            <Reveal as="article" key={p.id} className="work" style={{ '--accent': p.accent }}>
              <button type="button" className="work__media" onClick={() => setOpen(p)} aria-label={`Ver detalhes do projeto ${p.name}`}>
                <span className="work__glow" aria-hidden="true" />
                <ProjectShowcase project={p} />
                <span className="work__view" aria-hidden="true">
                  Ver projeto <ArrowUpRight size={16} />
                </span>
              </button>
              <div className="work__info">
                <span className="work__index">{String(i + 1).padStart(2, '0')}</span>
                <div className="work__text">
                  <p className="work__meta">{p.category}</p>
                  <h3 className="work__title">{p.name}</h3>
                  <p className="work__desc">{p.description}</p>
                  <ul className="work__features">
                    {p.features.map((f) => <li key={f}>{f}</li>)}
                  </ul>
                </div>
                <button type="button" className="work__btn" onClick={() => setOpen(p)}>
                  Ver projeto <ArrowUpRight size={16} aria-hidden="true" />
                </button>
              </div>
            </Reveal>
          ))}

          <Reveal as="article" className="work work--cta" delay={120}>
            <div className="work-cta">
              <span className="work-cta__plus" aria-hidden="true"><Plus size={28} strokeWidth={1.5} /></span>
              <h3>O próximo projeto pode ser o seu.</h3>
              <p>Conte sua ideia e vamos desenhar juntos a presença digital da sua marca.</p>
              <Button href={whatsappLink('Olá, Zenker! Quero tirar uma ideia do papel. Podemos conversar?')} external>
                Começar meu projeto
              </Button>
            </div>
          </Reveal>
        </div>
      </div>

      <ProjectModal project={open} onClose={close} />
    </section>
  )
}
