import { useEffect, useRef } from 'react'
import { ArrowDown, MessageCircle, Code2, Palette, Smartphone } from 'lucide-react'
import Button from '../components/Button.jsx'
import { BrowserFrame } from '../components/DeviceFrames.jsx'
import { DashboardMock, ServiceVisual } from '../components/mockups/index.js'
import { scrollToId } from '../utils/links.js'

export default function Hero() {
  const stageRef = useRef(null)

  // Parallax sutil acompanhando o cursor (somente desktop e sem "reduced motion")
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!fine || reduce) return
    let raf = 0
    const onMove = (e) => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const x = e.clientX / window.innerWidth - 0.5
        const y = e.clientY / window.innerHeight - 0.5
        stage.style.setProperty('--mx', x.toFixed(3))
        stage.style.setProperty('--my', y.toFixed(3))
      })
    }
    window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  const go = (id) => (e) => {
    e.preventDefault()
    scrollToId(id)
  }

  return (
    <section id="inicio" className="hero" aria-labelledby="hero-title">
      <div className="hero__bg" aria-hidden="true">
        <span className="hero__grid" />
        <span className="hero__glow hero__glow--1" />
        <span className="hero__glow hero__glow--2" />
        <span className="hero__arc" />
      </div>

      <div className="container hero__inner">
        <div className="hero__copy">
          <p className="hero__eyebrow">
            <span className="hero__pulse" aria-hidden="true" />
            Zenker Digital Studio — sites e soluções digitais
          </p>
          <h1 id="hero-title" className="hero__title">
            <span className="line"><span>Transformamos ideias</span></span>
            <span className="line"><span>em experiências</span></span>
            <span className="line"><span className="text-gradient">digitais.</span></span>
          </h1>
          <p className="hero__text">
            Desenvolvemos sites modernos, estratégicos e personalizados para empresas que querem crescer e se
            destacar no digital.
          </p>
          <div className="hero__ctas">
            <Button href="#portfolio" onClick={go('portfolio')} icon={ArrowDown}>
              Conheça nossos projetos
            </Button>
            <Button href="#contato" variant="ghost" onClick={go('contato')} icon={MessageCircle}>
              Solicite seu orçamento
            </Button>
          </div>
          <ul className="hero__tags" aria-label="O que desenvolvemos">
            <li>Sites institucionais</li>
            <li>Lojas virtuais</li>
            <li>Landing pages</li>
            <li>Sistemas</li>
          </ul>
        </div>

        <div className="hero__stage" ref={stageRef} aria-hidden="true">
          <div className="hero__layer hero__layer--browser">
            <BrowserFrame url="painel.seunegocio.com.br" className="hero__browser">
              <DashboardMock />
            </BrowserFrame>
          </div>

          <div className="hero__layer hero__layer--phone">
            <div className="hero__phone">
              <ServiceVisual id="cardapio" />
            </div>
          </div>

          <div className="hero__layer hero__layer--code">
            <div className="code-card">
              <div className="code-card__head">
                <Code2 size={13} /> Hero.jsx
              </div>
              <pre>
                <code>
                  <span className="t-k">export default</span> <span className="t-f">function</span> <span className="t-n">Hero</span>() {'{'}
                  {'\n  '}<span className="t-k">return</span> (
                  {'\n    '}<span className="t-t">&lt;Section</span> <span className="t-a">brand</span>=<span className="t-s">"sua-marca"</span><span className="t-t">&gt;</span>
                  {'\n      '}<span className="t-t">&lt;Title&gt;</span>Presença digital<span className="t-t">&lt;/Title&gt;</span>
                  {'\n    '}<span className="t-t">&lt;/Section&gt;</span>
                  {'\n  '})
                  {'\n'}{'}'}<span className="caret" />
                </code>
              </pre>
            </div>
          </div>

          <div className="hero__layer hero__layer--palette">
            <div className="chip-card">
              <Palette size={14} />
              <span className="chip-card__swatches">
                <i style={{ background: '#8B35FF' }} />
                <i style={{ background: '#B36AFF' }} />
                <i style={{ background: '#15151D' }} />
                <i style={{ background: '#FFFFFF' }} />
              </span>
            </div>
          </div>

          <div className="hero__layer hero__layer--resp">
            <div className="chip-card chip-card--text">
              <Smartphone size={14} /> Responsivo em todas as telas
            </div>
          </div>
        </div>
      </div>

      <a href="#sobre" className="hero__scroll" onClick={go('sobre')} aria-label="Rolar para a próxima seção">
        <span />
      </a>
    </section>
  )
}
