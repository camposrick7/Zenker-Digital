import { LayoutDashboard, Package, ShoppingBag, Users, Settings, Bell, Search, TrendingUp } from 'lucide-react'

const bars = [38, 52, 44, 66, 58, 74, 62, 88, 70, 82, 76, 94]
const rows = [
  ['#1042', 'Fone Zentro Pro', 'Pago', 'ok'],
  ['#1041', 'Smartwatch Fit', 'Enviado', 'info'],
  ['#1040', 'Caixa Pulse', 'Pendente', 'warn'],
]

/** Painel administrativo demonstrativo (hero) */
export default function DashboardMock() {
  return (
    <div className="ms ms--desktop ms-dash" aria-hidden="true">
      <aside className="dash-side">
        <span className="dash-brand"><i />Painel</span>
        <span className="is-on"><LayoutDashboard /> Visão geral</span>
        <span><ShoppingBag /> Pedidos</span>
        <span><Package /> Produtos</span>
        <span><Users /> Clientes</span>
        <span><Settings /> Ajustes</span>
      </aside>
      <main className="dash-main">
        <header className="dash-top">
          <span className="dash-search"><Search /> Buscar…</span>
          <span className="dash-user"><Bell /><i /></span>
        </header>
        <h4>Visão geral</h4>
        <div className="dash-kpis">
          <div><small>Pedidos hoje</small><strong>48</strong><em><TrendingUp /> 12%</em></div>
          <div><small>Produtos ativos</small><strong>326</strong><em><TrendingUp /> 4%</em></div>
          <div><small>Visitas</small><strong>2.4k</strong><em><TrendingUp /> 18%</em></div>
        </div>
        <div className="dash-chart">
          <div className="dash-chart__head"><strong>Vendas</strong><small>Últimos 12 meses</small></div>
          <div className="dash-bars">
            {bars.map((h, i) => (
              <i key={i} style={{ '--h': `${h}%`, '--i': i }} />
            ))}
          </div>
        </div>
        <div className="dash-table">
          {rows.map(([id, name, st, tone]) => (
            <div key={id}>
              <span>{id}</span>
              <span>{name}</span>
              <b className={`dash-st dash-st--${tone}`}>{st}</b>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
