import { useEffect, useRef } from 'react'
import { X, Check, ArrowUpRight, MessageCircle } from 'lucide-react'
import ProjectShowcase from './ProjectShowcase.jsx'
import Button from './Button.jsx'
import { useLockBody } from '../hooks/useScrollState.js'
import { whatsappLink } from '../utils/links.js'

export default function ProjectModal({ project, onClose }) {
  const dialogRef = useRef(null)
  const closeRef = useRef(null)
  useLockBody(Boolean(project))

  useEffect(() => {
    if (!project) return
    const prev = document.activeElement
    closeRef.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'Tab') {
        // mantém o foco dentro do modal
        const f = dialogRef.current.querySelectorAll('a[href], button')
        const first = f[0]
        const last = f[f.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [project, onClose])

  if (!project) return null

  return (
    <div className="modal" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="modal__dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        ref={dialogRef}
        style={{ '--accent': project.accent }}
      >
        <button ref={closeRef} type="button" className="modal__close" onClick={onClose} aria-label="Fechar detalhes do projeto">
          <X size={20} />
        </button>

        <div className="modal__media">
          <ProjectShowcase project={project} className="showcase--modal" sizes="(min-width: 960px) 60vw, 100vw" />
        </div>

        <div className="modal__info">
          <p className="modal__cat">{project.category}</p>
          <h3 id="modal-title" className="modal__title">{project.name}</h3>
          <p className="modal__desc">{project.description}</p>
          <h4 className="modal__sub">O que o projeto apresenta</h4>
          <ul className="modal__features">
            {project.features.map((f) => (
              <li key={f}><Check size={15} aria-hidden="true" /> {f}</li>
            ))}
          </ul>
          <div className="modal__actions">
            {project.url && (
              <Button href={project.url} external icon={ArrowUpRight}>
                Visitar site
              </Button>
            )}
            <Button
              href={whatsappLink(`Olá, Zenker! Vi o projeto ${project.name} no site e quero algo parecido para o meu negócio.`)}
              external
              variant={project.url ? 'ghost' : 'primary'}
              icon={MessageCircle}
            >
              Quero um projeto assim
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
