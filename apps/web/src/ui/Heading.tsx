import type { ComponentProps } from 'react'
import styles from './Heading.module.css'

type Props = ComponentProps<'h1'> & {
  as: 'h1' | 'h2'
  variant: 'display' | 'panel' | 'message'
}

export const Heading = ({ as: Element, variant, className, ...props }: Props) => {
  const classes = [styles[variant], className].filter(Boolean).join(' ')
  return <Element {...props} className={classes} />
}
