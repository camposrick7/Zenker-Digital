import Reveal from './Reveal.jsx'

export default function SectionHeading({ eyebrow, title, text, align = 'left', id, children }) {
  return (
    <header className={`section-heading section-heading--${align}`}>
      {eyebrow && (
        <Reveal as="p" className="eyebrow">
          <span className="eyebrow__dot" aria-hidden="true" />
          {eyebrow}
        </Reveal>
      )}
      <Reveal as="h2" id={id} className="section-title" delay={80}>
        {title}
      </Reveal>
      {text && (
        <Reveal as="p" className="section-text" delay={160}>
          {text}
        </Reveal>
      )}
      {children}
    </header>
  )
}
