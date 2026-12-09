import { useState } from 'react'
import { Send, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react'
import { services } from '../data/services.js'
import { whatsappLink } from '../utils/links.js'

const ENDPOINT = import.meta.env.VITE_FORM_ENDPOINT || ''
const initial = { nome: '', empresa: '', whatsapp: '', servico: '', mensagem: '', _gotcha: '' }

function maskPhone(v) {
  const d = v.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function validate(v) {
  const e = {}
  if (v.nome.trim().length < 2) e.nome = 'Informe seu nome.'
  const digits = v.whatsapp.replace(/\D/g, '')
  if (digits.length < 10) e.whatsapp = 'Informe um WhatsApp válido com DDD.'
  if (!v.servico) e.servico = 'Escolha o serviço desejado.'
  if (v.mensagem.trim().length < 10) e.mensagem = 'Conte um pouco sobre o projeto (mín. 10 caracteres).'
  return e
}

function buildMessage(v) {
  return [
    'Olá, Zenker! Vim pelo formulário do site.',
    '',
    `*Nome:* ${v.nome.trim()}`,
    v.empresa.trim() ? `*Empresa:* ${v.empresa.trim()}` : null,
    `*WhatsApp:* ${v.whatsapp}`,
    `*Serviço:* ${v.servico}`,
    '',
    `*Mensagem:* ${v.mensagem.trim()}`,
  ]
    .filter((l) => l !== null)
    .join('\n')
}

export default function ContactForm() {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [status, setStatus] = useState('idle') // idle | sending | sent | whatsapp | error

  const set = (field) => (e) => {
    const value = field === 'whatsapp' ? maskPhone(e.target.value) : e.target.value
    const next = { ...values, [field]: value }
    setValues(next)
    if (touched[field]) setErrors(validate(next))
  }
  const blur = (field) => () => {
    setTouched((t) => ({ ...t, [field]: true }))
    setErrors(validate(values))
  }

  const onSubmit = async (e) => {
    e.preventDefault()
    const errs = validate(values)
    setErrors(errs)
    setTouched({ nome: true, whatsapp: true, servico: true, mensagem: true })
    if (Object.keys(errs).length) {
      const first = e.currentTarget.querySelector(`[name="${Object.keys(errs)[0]}"]`)
      first?.focus()
      return
    }
    if (values._gotcha) return // bot

    if (!ENDPOINT) {
      // Integração direta: abre o WhatsApp com a mensagem já preenchida
      window.open(whatsappLink(buildMessage(values)), '_blank', 'noopener,noreferrer')
      setStatus('whatsapp')
      return
    }

    try {
      setStatus('sending')
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          nome: values.nome,
          empresa: values.empresa,
          whatsapp: values.whatsapp,
          servico: values.servico,
          mensagem: values.mensagem,
          _subject: `Novo contato pelo site — ${values.nome}`,
        }),
      })
      if (!res.ok) throw new Error(String(res.status))
      setStatus('sent')
      setValues(initial)
      setTouched({})
    } catch {
      setStatus('error')
    }
  }

  const field = (name) => ({
    id: `f-${name}`,
    name,
    value: values[name],
    onChange: set(name),
    onBlur: blur(name),
    'aria-invalid': touched[name] && errors[name] ? 'true' : undefined,
    'aria-describedby': errors[name] && touched[name] ? `e-${name}` : undefined,
  })
  const err = (name) =>
    touched[name] && errors[name] ? (
      <span className="field__error" id={`e-${name}`} role="alert">
        <AlertCircle size={13} aria-hidden="true" /> {errors[name]}
      </span>
    ) : null

  if (status === 'sent') {
    return (
      <div className="form-done" role="status">
        <CheckCircle2 size={36} aria-hidden="true" />
        <h3>Mensagem enviada!</h3>
        <p>Recebemos o seu contato e vamos responder pelo WhatsApp informado.</p>
        <button type="button" className="btn btn--ghost" onClick={() => setStatus('idle')}>
          <span className="btn__label">Enviar outra mensagem</span>
        </button>
      </div>
    )
  }

  return (
    <form className="form" onSubmit={onSubmit} noValidate aria-describedby="form-note">
      <div className="form__row">
        <div className={`field ${touched.nome && errors.nome ? 'has-error' : ''}`}>
          <label htmlFor="f-nome">Nome *</label>
          <input type="text" autoComplete="name" placeholder="Seu nome" {...field('nome')} required />
          {err('nome')}
        </div>
        <div className="field">
          <label htmlFor="f-empresa">Empresa</label>
          <input type="text" autoComplete="organization" placeholder="Nome da empresa (opcional)" {...field('empresa')} />
        </div>
      </div>

      <div className="form__row">
        <div className={`field ${touched.whatsapp && errors.whatsapp ? 'has-error' : ''}`}>
          <label htmlFor="f-whatsapp">WhatsApp *</label>
          <input type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(00) 00000-0000" {...field('whatsapp')} required />
          {err('whatsapp')}
        </div>
        <div className={`field ${touched.servico && errors.servico ? 'has-error' : ''}`}>
          <label htmlFor="f-servico">Serviço desejado *</label>
          <div className="select">
            <select {...field('servico')} required>
              <option value="" disabled>Selecione um serviço</option>
              {services.map((s) => (
                <option key={s.id} value={s.title}>{s.title}</option>
              ))}
              <option value="Ainda não sei / quero orientação">Ainda não sei / quero orientação</option>
            </select>
          </div>
          {err('servico')}
        </div>
      </div>

      <div className={`field ${touched.mensagem && errors.mensagem ? 'has-error' : ''}`}>
        <label htmlFor="f-mensagem">Mensagem *</label>
        <textarea rows={5} placeholder="Conte sobre o seu negócio e o que você imagina para o projeto." {...field('mensagem')} required />
        {err('mensagem')}
      </div>

      {/* Campo anti-spam invisível */}
      <input type="text" name="_gotcha" tabIndex={-1} autoComplete="off" className="hp" value={values._gotcha} onChange={set('_gotcha')} aria-hidden="true" />

      <div className="form__foot">
        <button type="submit" className="btn btn--primary btn--lg" disabled={status === 'sending'}>
          <span className="btn__label">{status === 'sending' ? 'Enviando…' : ENDPOINT ? 'Enviar mensagem' : 'Enviar pelo WhatsApp'}</span>
          <span className="btn__icon" aria-hidden="true">
            {status === 'sending' ? <Loader2 size={16} className="spin" /> : <Send size={15} />}
          </span>
        </button>
        <p id="form-note" className="form__note">
          {ENDPOINT
            ? 'Seus dados são usados apenas para responder ao seu contato.'
            : 'Ao enviar, o WhatsApp abre com a sua mensagem já preenchida — é só confirmar.'}
        </p>
      </div>

      <div aria-live="polite" className="form__status">
        {status === 'whatsapp' && (
          <p className="form__ok">
            <CheckCircle2 size={16} aria-hidden="true" /> Abrimos o WhatsApp com a sua mensagem. Se não abriu,{' '}
            <a href={whatsappLink(buildMessage(values))} target="_blank" rel="noopener noreferrer">clique aqui</a>.
          </p>
        )}
        {status === 'error' && (
          <p className="form__err">
            <AlertCircle size={16} aria-hidden="true" /> Não foi possível enviar agora.{' '}
            <a href={whatsappLink(buildMessage(values))} target="_blank" rel="noopener noreferrer">Envie pelo WhatsApp</a>.
          </p>
        )}
      </div>
    </form>
  )
}
