import type { Photo } from '../../../shared/contracts/domain'

export interface DayGroup {
  key: string
  label: string
  items: Photo[]
}

export function sortableTime(p: Photo): string {
  return p.takenAt ?? p.importedAt
}

export function dayKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export function groupByDay(photos: Photo[], label: (items: Photo[]) => string): DayGroup[] {
  const groups = new Map<string, Photo[]>()
  for (const p of photos) {
    const key = dayKey(sortableTime(p))
    const list = groups.get(key)
    if (list) list.push(p)
    else groups.set(key, [p])
  }
  return [...groups.entries()].map(([key, items]) => ({
    key,
    label: label(items),
    items
  }))
}
