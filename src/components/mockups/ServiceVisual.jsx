import { ShoppingCart, Plus, QrCode, Check, Search } from 'lucide-react'

/** Ilustrações de interface (wireframes refinados) para cada serviço. */
export default function ServiceVisual({ id }) {
  return (
    <div className={`sv sv--${id}`} aria-hidden="true">
      {id === 'institucional' && (
        <div className="sv-window">
          <div className="sv-nav"><i className="sv-logo" /><span><i /><i /><i /><i /></span><b /></div>
          <div className="sv-inst-hero">
            <div><i className="sv-l sv-l--xl" /><i className="sv-l sv-l--lg" /><i className="sv-l sv-l--sm" /><b className="sv-pill" /></div>
            <span className="sv-img sv-img--glow" />
          </div>
          <div className="sv-cols">{[0, 1, 2].map((i) => <span key={i}><i className="sv-ico" /><i className="sv-l" /><i className="sv-l sv-l--sm" /></span>)}</div>
        </div>
      )}

      {id === 'loja' && (
        <div className="sv-window">
          <div className="sv-nav"><i className="sv-logo" /><span className="sv-searchbar"><Search /></span><span className="sv-cartico"><ShoppingCart /><b>3</b></span></div>
          <div className="sv-shop">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <span key={i} className="sv-prod">
                <i className={`sv-img ${i === 1 ? 'sv-img--glow' : ''}`} />
                <i className="sv-l" /><i className="sv-l sv-l--sm sv-l--accent" />
                {i === 1 && <b className="sv-add"><Plus /> Adicionar</b>}
              </span>
            ))}
          </div>
        </div>
      )}

      {id === 'catalogo' && (
        <div className="sv-window">
          <div className="sv-chips"><b className="is-on" /><b /><b /><b /></div>
          <div className="sv-catalog">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="sv-item">
                <i className={`sv-img ${i === 0 ? 'sv-img--glow' : ''}`} />
                <span><i className="sv-l" /><i className="sv-l sv-l--sm" /><em className="sv-price" /></span>
              </span>
            ))}
          </div>
        </div>
      )}

      {id === 'landing' && (
        <div className="sv-window sv-window--center">
          <i className="sv-badge" />
          <i className="sv-l sv-l--xl sv-l--c" /><i className="sv-l sv-l--lg sv-l--c" />
          <div className="sv-form">
            <i className="sv-input" /><i className="sv-input" />
            <b className="sv-pill sv-pill--wide"><Check /> </b>
          </div>
          <div className="sv-proof"><i /><i /><i /></div>
        </div>
      )}

      {id === 'cardapio' && (
        <div className="sv-phone">
          <div className="sv-menu-head"><i className="sv-logo" /><QrCode /></div>
          <div className="sv-chips sv-chips--sm"><b className="is-on" /><b /><b /></div>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="sv-dish">
              <i className={`sv-img ${i === 0 ? 'sv-img--glow' : ''}`} />
              <span><i className="sv-l" /><i className="sv-l sv-l--sm" /></span>
              <em className="sv-price" />
            </span>
          ))}
        </div>
      )}

      {id === 'sistema' && (
        <div className="sv-window sv-window--app">
          <div className="sv-sidebar">{[0, 1, 2, 3, 4].map((i) => <i key={i} className={i === 1 ? 'is-on' : ''} />)}</div>
          <div className="sv-app">
            <div className="sv-kpis">{[0, 1, 2].map((i) => <span key={i}><i className="sv-l sv-l--sm" /><b /></span>)}</div>
            <div className="sv-chart">{[40, 62, 50, 78, 66, 90, 72].map((h, i) => <i key={i} style={{ '--h': `${h}%`, '--i': i }} />)}</div>
            <div className="sv-rows">{[0, 1, 2].map((i) => <span key={i}><i className="sv-l" /><i className="sv-l sv-l--sm" /><b /></span>)}</div>
          </div>
        </div>
      )}
    </div>
  )
}
