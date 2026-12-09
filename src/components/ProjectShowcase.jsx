import { BrowserFrame } from './DeviceFrames.jsx'

/** Print real do projeto dentro de uma moldura de navegador. */
export default function ProjectShowcase({ project, className = '', sizes = '(min-width: 1024px) 66vw, 100vw' }) {
  const { image } = project
  return (
    <div className={`showcase ${className}`} style={{ '--accent': project.accent }}>
      <BrowserFrame url={project.displayUrl} className="showcase__browser">
        <img
          className="showcase__img"
          src={image.src}
          srcSet={image.srcSet}
          sizes={sizes}
          width={image.width}
          height={image.height}
          alt={image.alt}
          loading="lazy"
          decoding="async"
          style={{ aspectRatio: `${image.width} / ${image.height}` }}
        />
      </BrowserFrame>
    </div>
  )
}
