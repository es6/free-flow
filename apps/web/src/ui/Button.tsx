import type { ComponentProps } from 'react'
import type { LucideIcon } from 'lucide-react'
import styles from './Button.module.css'

interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'text'
}

export const Button = ({ variant = 'text', type = 'button', className, ...props }: ButtonProps) => {
  const classes = [styles.button, styles[variant], className].filter(Boolean).join(' ')
  return <button {...props} type={type} className={classes} />
}

interface IconButtonProps extends Omit<ButtonProps, 'children'> {
  'aria-label': string
  icon: LucideIcon
  iconSize?: number
}

export const IconButton = ({ icon: Icon, iconSize, ...props }: IconButtonProps) => {
  return (
    <Button {...props}>
      <Icon aria-hidden="true" size={iconSize} />
    </Button>
  )
}
