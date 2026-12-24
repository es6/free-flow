import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import styles from './Button.module.css'

type Props = ComponentProps<'button'> & {
  variant?: 'primary' | 'secondary' | 'text'
}

export function Button({ variant = 'text', type = 'button', className, ...props }: Props) {
  const classes = [styles.button, styles[variant], className].filter(Boolean).join(' ')
  return <button {...props} type={type} className={classes} />
}

type IconButtonProps = Omit<Props, 'children'> & {
  'aria-label': string
  icon: LucideIcon
  iconSize?: number
}

export function IconButton({ icon: Icon, iconSize, ...props }: IconButtonProps) {
  return (
    <Button {...props}>
      <Icon aria-hidden="true" size={iconSize} />
    </Button>
  )
}
