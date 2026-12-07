import { parseProject, type Project } from '../../project'

export type CustomTemplate = {
  id: string
  name: string
  savedAt: number
  project: Project
}

const storageKey = 'route-studio.templates.v1'
const maxCustomTemplates = 12

export function loadCustomTemplates(): CustomTemplate[] {
  try {
    const raw = localStorage.getItem(storageKey)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const out: CustomTemplate[] = []
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null || Array.isArray(item)) continue
      const rec = item as Record<string, unknown>
      if (typeof rec.id !== 'string' || typeof rec.name !== 'string' || typeof rec.savedAt !== 'number') continue
      try {
        const project = parseProject(JSON.stringify(rec.project))
        out.push({ id: rec.id, name: rec.name.trim().slice(0, 64) || 'Custom template', savedAt: rec.savedAt, project })
      } catch {
        // skip invalid entries
      }
    }
    return out
  } catch {
    return []
  }
}

export function saveCustomTemplate(name: string, project: Project): CustomTemplate[] {
  const cleanName = name.trim().slice(0, 64) || 'Saved template'
  const entry: CustomTemplate = {
    id: 'tpl-' + crypto.randomUUID(),
    name: cleanName,
    savedAt: Date.now(),
    project,
  }
  const next = [entry, ...loadCustomTemplates()].slice(0, maxCustomTemplates)
  try {
    localStorage.setItem(storageKey, JSON.stringify(next))
  } catch { /* ignore quota failure */ }
  return next
}

export function deleteCustomTemplate(id: string): CustomTemplate[] {
  const next = loadCustomTemplates().filter(item => item.id !== id)
  try {
    localStorage.setItem(storageKey, JSON.stringify(next))
  } catch { /* ignore quota failure */ }
  return next
}
