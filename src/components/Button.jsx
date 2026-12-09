import { ArrowUpRight } from 'lucide-react'

/**
 * Botão/link reutilizável.
 * variant: 'primary' | 'ghost' | 'link'
 */
export default function Button({
  as,
  href,
  variant = 'primary',
  icon: Icon = ArrowUpRight,
  iconLeft: IconLeft,
  children,
  className = '',
  external,
  size,
  ...rest
}) {
  const Tag = as || (href ? 'a' : 'button')
  const cls = `btn btn--${variant}${size ? ` btn--${size}` : ''} ${className}`.trim()
  const extra = external ? { target: '_blank', rel: 'noopener noreferrer' } : {}
  if (Tag === 'button' && !rest.type) rest.type = 'button'
  return (
    <Tag className={cls} href={href} {...extra} {...rest}>
      {IconLeft && <IconLeft className="btn__icon-left" size={18} aria-hidden="true" />}
      <span className="btn__label">{children}</span>
      {Icon && (
        <span className="btn__icon" aria-hidden="true">
          <Icon size={16} strokeWidth={2.2} />
        </span>
      )}
    </Tag>
  )
}
