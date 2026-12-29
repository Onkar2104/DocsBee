import { cloneElement } from 'react'
import { useControl } from './useControl'

export default function ValidatedControl({ children, error }) {
  const { attributes, feedback } = useControl(error)
  return <>{cloneElement(children, attributes)}{feedback}</>
}
