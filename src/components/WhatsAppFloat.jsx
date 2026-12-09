import { useScrolled } from '../hooks/useScrollState.js'
import { WhatsAppIcon } from './BrandIcons.jsx'
import { whatsappLink } from '../utils/links.js'

export default function WhatsAppFloat() {
  const visible = useScrolled(520)
  return (
    <a
      href={whatsappLink()}
      target="_blank"
      rel="noopener noreferrer"
      className={`wa-float ${visible ? 'is-visible' : ''}`}
      aria-label="Conversar com a Zenker pelo WhatsApp"
      tabIndex={visible ? 0 : -1}
    >
      <span className="wa-float__tip">Vamos conversar?</span>
      <span className="wa-float__btn">
        <WhatsAppIcon size={26} />
      </span>
    </a>
  )
}
