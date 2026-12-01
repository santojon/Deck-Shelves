import { useEffect, useRef, useState, type RefObject } from 'react'
import { roundThemeRadius } from './adapters/round'

// Whether a theme declares a corner radius in the document these styles land in; read once, at mount.
export function useThemeRadius(): [RefObject<HTMLStyleElement | null>, boolean] {
  const ref = useRef<HTMLStyleElement | null>(null)
  const [declared, setDeclared] = useState(false)
  useEffect(() => {
    const doc = ref.current?.ownerDocument
    if (doc) setDeclared(!!roundThemeRadius(doc))
  }, [])
  return [ref, declared]
}
