import { useState } from 'react'
import { Check, ArrowUpRight } from 'lucide-react'
import SectionHeading from '../components/SectionHeading.jsx'
import Reveal from '../components/Reveal.jsx'
import { ServiceVisual } from '../components/mockups/index.js'
import { services } from '../data/services.js'
import { whatsappLink } from '../utils/links.js'

export default function Services() {
  const [active, setActive] = useState(services[0].id)
  const current = services.find((s) => s.id === active)

  return (
    <section id="servicos" className="section services" aria-labelledby="services-title">
      <div className="container">
        <div className="services__head">
          <SectionHeading
            id="services-title"
            eyebrow="Nossos serviços"
            title={<>Soluções digitais sob medida <span className="muted">para cada tipo de negócio.</span></>}
          />
          <Reveal as="p" className="section-text services__intro" delay={160}>
            Do site institucional ao sistema de gestão: escolha um serviço para ver como ele ganha forma.
          </Reveal>
        </div>

        <div className="services__layout">
          <ul className="services__list" role="list">
            {services.map((s, i) => {
              const Icon = s.icon
              const isOn = s.id === active
              return (
                <Reveal as="li" key={s.id} delay={i * 60} className={`svc ${isOn ? 'is-active' : ''}`}>
                  <button
                    type="button"
                    className="svc__trigger"
                    aria-expanded={isOn}
                    aria-controls={`svc-panel-${s.id}`}
                    onClick={() => setActive(s.id)}
                    onMouseEnter={() => window.matchMedia('(hover: hover)').matches && setActive(s.id)}
                  >
                    <span className="svc__n">0{i + 1}</span>
                    <span className="svc__icon" aria-hidden="true"><Icon size={20} strokeWidth={1.7} /></span>
                    <span className="svc__title">{s.title}</span>
                    <ArrowUpRight className="svc__arrow" size={18} aria-hidden="true" />
                  </button>
                  <div className="svc__panel" id={`svc-panel-${s.id}`} role="region" aria-label={s.title}>
                    <div className="svc__panel-inner">
                      <p>{s.description}</p>
                      <ul className="svc__includes">
                        {s.includes.map((inc) => (
                          <li key={inc}><Check size={14} aria-hidden="true" /> {inc}</li>
                        ))}
                      </ul>
                      <div className="svc__visual-mobile">
                        <ServiceVisual id={s.id} />
                      </div>
                      <a className="svc__link" href={whatsappLink(`Olá, Zenker! Tenho interesse em ${s.title.toLowerCase()}.`)} target="_blank" rel="noopener noreferrer">
                        Quero um projeto assim <ArrowUpRight size={15} aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </Reveal>
              )
            })}
          </ul>

          <Reveal className="services__stage" delay={120} aria-hidden="true">
            <div className="services__stage-inner">
              <span className="services__stage-label">
                <i /> {current.short}
              </span>
              <div key={current.id} className="services__visual">
                <ServiceVisual id={current.id} />
              </div>
              <span className="services__stage-grid" />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
