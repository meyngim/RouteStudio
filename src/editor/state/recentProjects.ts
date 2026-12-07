import { parseProject, projectName, type Format, type Project } from '../../project'

const storageKey = 'route-studio.recents.v1'
const maxRecents = 8

export type RecentProject = {
  id: string
  name: string
  preset: Project['preset']
  format: Format
  view: Project['view']
  updatedAt: number
  project: Project
}

function persist(list: RecentProject[]) {
  for (let limit = list.length; limit >= 0; limit -= 1) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(list.slice(0, limit)))
      return
    } catch {
      // Drop oldest entry if storage quota is tight.
    }
  }
}

export function loadRecentProjects(): RecentProject[] {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    if (!Array.isArray(raw)) return []
    const valid: RecentProject[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      try {
        const parsed = parseProject(JSON.stringify(item.project))
        valid.push({
          id: typeof item.id === 'string' && item.id ? item.id : crypto.randomUUID(),
          name: projectName(parsed),
          preset: parsed.preset,
          format: parsed.format,
          view: parsed.view,
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          project: parsed,
        })
      } catch {
        // Skip corrupted or incompatible recent entries.
      }
      if (valid.length >= maxRecents) break
    }
    return valid
  } catch {
    return []
  }
}

export function saveRecentProject(project: Project): RecentProject[] {
  const name = projectName(project)
  const existing = loadRecentProjects()
  const key = `${name}|${project.preset}|${project.format}`
  const match = existing.find(entry => `${entry.name}|${entry.preset}|${entry.format}` === key)
  const nextEntry: RecentProject = {
    id: match?.id ?? crypto.randomUUID(),
    name,
    preset: project.preset,
    format: project.format,
    view: project.view,
    updatedAt: Date.now(),
    project,
  }
  const filtered = existing.filter(entry => entry.id !== nextEntry.id)
  const next = [nextEntry, ...filtered].slice(0, maxRecents)
  persist(next)
  return next
}

export function removeRecentProject(id: string): RecentProject[] {
  const next = loadRecentProjects().filter(entry => entry.id !== id)
  persist(next)
  return next
}
