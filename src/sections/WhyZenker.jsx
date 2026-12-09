import SectionHeading from '../components/SectionHeading.jsx'
import Reveal from '../components/Reveal.jsx'
import Button from '../components/Button.jsx'
import { differentials } from '../data/content.js'
import { scrollToId } from '../utils/links.js'

/** Pequenas ilustrações para alguns diferenciais */
function Art({ id }) {
  if (id === 'responsive')
    return (
      <span className="why-art why-art--devices" aria-hidden="true">
        <i className="d-desk" /><i className="d-tab" /><i className="d-phone" />
      </span>
    )
  if (id === 'design')
    return (
      <span className="why-art why-art--type" aria-hidden="true">
        <b>Aa</b>
        <span><i /><i /><i /><i /></span>
      </span>
    )
  if (id === 'talk')
    return (
      <span className="why-art why-art--chat" aria-hidden="true">
        <i className="c-in">Como está o projeto?</i>
        <i className="c-out">Layout pronto! Te envio a prévia agora.</i>
      </span>
    )
  return null
}

export default function WhyZenker() {
  return (
    <section id="diferenciais" className="section why" aria-labelledby="why-title">
      <div className="container why__layout">
        <div className="why__aside">
          <SectionHeading
            id="why-title"
            eyebrow="Por que a Zenker"
            title="Por que escolher a Zenker?"
            text="Cuidamos de cada detalhe para que o seu site seja bonito, funcional e fiel ao que o seu negócio precisa."
          />
          <Reveal delay={200}>
            <Button
              href="#contato"
              onClick={(e) => {
                e.preventDefault()
                scrollToId('contato')
              }}
            >
              Solicitar orçamento
            </Button>
          </Reveal>
        </div>

        <ul className="bento">
          {differentials.map(({ id, icon: Icon, title, text }, i) => (
            <Reveal as="li" key={id} className={`bento__item bento__item--${id}`} delay={(i % 3) * 90}>
              <span className="bento__icon" aria-hidden="true"><Icon size={20} strokeWidth={1.7} /></span>
              <h3>{title}</h3>
              <p>{text}</p>
              <Art id={id} />
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  )
}
