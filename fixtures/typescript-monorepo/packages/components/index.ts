import { normalize } from '@fixture/shared'

export function heading(label: string): string {
  return normalize(label).toUpperCase()
}
