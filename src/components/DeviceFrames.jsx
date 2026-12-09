import { Lock } from 'lucide-react'

export function BrowserFrame({ url = 'zenker.studio', children, className = '', scrollable = false }) {
  return (
    <div className={`browser ${className}`}>
      <div className="browser__bar" aria-hidden="true">
        <span className="browser__dots">
          <i /> <i /> <i />
        </span>
        <span className="browser__url">
          <Lock size={10} strokeWidth={2.4} />
          {url}
        </span>
        <span className="browser__spacer" />
      </div>
      <div className={`browser__screen ${scrollable ? 'is-scrollable' : ''}`} tabIndex={scrollable ? 0 : undefined}>
        {children}
      </div>
    </div>
  )
}

export function PhoneFrame({ children, className = '', scrollable = false }) {
  return (
    <div className={`phone ${className}`}>
      <div className="phone__notch" aria-hidden="true" />
      <div className={`phone__screen ${scrollable ? 'is-scrollable' : ''}`} tabIndex={scrollable ? 0 : undefined}>
        {children}
      </div>
    </div>
  )
}
