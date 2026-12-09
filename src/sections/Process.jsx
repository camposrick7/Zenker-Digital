import { useEffect, useRef } from 'react'
import SectionHeading from '../components/SectionHeading.jsx'
import Reveal from '../components/Reveal.jsx'
import { steps } from '../data/content.js'

export default function Process() {
  const trackRef = useRef(null)

  // Preenche a linha conforme a seção é rolada
  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    let raf = 0
    const update = () => {
      const r = el.getBoundingClientRect()
      const vh = window.innerHeight
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)))
      el.style.setProperty('--progress', p.toFixed(3))
      el.querySelectorAll('.step').forEach((s, i) => {
        s.classList.toggle('is-reached', p >= (i + 0.35) / steps.length)
      })
    }
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])

  return (
    <section id="processo" className="section process" aria-labelledby="process-title">
      <div className="container">
        <SectionHeading
          id="process-title"
          eyebrow="Nosso processo"
          title="Da ideia ao digital."
          text="Um caminho claro, com você acompanhando cada etapa — da primeira conversa até o site no ar."
          align="center"
        />

        <ol className="steps" ref={trackRef}>
          <span className="steps__line" aria-hidden="true"><span /></span>
          {steps.map((s, i) => (
            <Reveal as="li" key={s.n} className="step" delay={i * 110}>
              <span className="step__dot" aria-hidden="true"><i /></span>
              <span className="step__n">{s.n}</span>
              <h3 className="step__title">{s.title}</h3>
              <p className="step__text">{s.text}</p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  )
}
