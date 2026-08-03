import React, { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { localeTag } from '../../i18n'
import { useLibraryStore, type Photo } from '../../store/library'

interface DayGroup {
  key: string
  label: string
  items: Photo[]
}

function sortableTime(p: Photo): string {
  return p.takenAt ?? p.importedAt
}

function dayKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

function dayLabel(iso: string, t: (key: string) => string): string {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  const prefix =
    dayKey(d.toISOString()) === dayKey(today.toISOString())
      ? t('library.today')
      : dayKey(d.toISOString()) === dayKey(yesterday.toISOString())
        ? t('library.yesterday')
        : ''
  const base = d.toLocaleDateString(localeTag(), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long'
  })
  return prefix ? `${prefix}${base}` : base
}

function groupByDay(photos: Photo[], t: (key: string) => string): DayGroup[] {
  const groups = new Map<string, Photo[]>()
  for (const p of photos) {
    const key = dayKey(sortableTime(p))
    const list = groups.get(key)
    if (list) list.push(p)
    else groups.set(key, [p])
  }
  return [...groups.entries()].map(([key, items]) => ({
    key,
    label: dayLabel(items[0] ? sortableTime(items[0]) : new Date().toISOString(), t),
    items
  }))
}

function Lightbox(props: {
  photos: Photo[]
  index: number
  onClose: () => void
  onMove: (delta: number) => void
}): React.JSX.Element {
  const { photos, index, onClose, onMove } = props
  const { t } = useTranslation()
  const photo = photos[index]

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowLeft') onMove(-1)
      else if (e.key === 'ArrowRight') onMove(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, onMove])

  if (!photo) return <></>

  return (
    <div className="lightbox" onClick={onClose}>
      <button className="lightbox-close" onClick={onClose} title={t('library.close')}>
        ✕
      </button>
      {index > 0 && (
        <button className="lightbox-nav prev" onClick={() => onMove(-1)} title={t('library.prev')}>
          ‹
        </button>
      )}
      {index < photos.length - 1 && (
        <button className="lightbox-nav next" onClick={() => onMove(1)} title={t('library.next')}>
          ›
        </button>
      )}
      <div className="lightbox-stage" onClick={(e) => e.stopPropagation()}>
        <img src={window.photomate.fileUrl(photo.path)} alt={photo.filename} />
        <div className="lightbox-caption">
          <span className="pname">{photo.filename}</span>
          <span className="pmeta">
            {photo.width && photo.height ? `${photo.width} × ${photo.height}` : ''}
            {photo.takenAt
              ? ` · ${new Date(photo.takenAt).toLocaleString(localeTag())}`
              : ''}
            {` · ${index + 1} / ${photos.length}`}
          </span>
        </div>
      </div>
    </div>
  )
}

export default function Library(): React.JSX.Element {
  const { photos, folder, scanning, progress, error, scan, load } = useLibraryStore()
  const { t } = useTranslation()
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  useEffect(() => {
    void load()
  }, [load])

  const groups = useMemo(() => groupByDay(photos, t), [photos, t])
  let flatIndex = 0

  return (
    <div className="library-page">
      <div className="library-toolbar">
        <h2>{t('library.title')}</h2>
        <button onClick={() => void scan()} disabled={scanning}>
          {scanning ? t('library.scanning') : folder ? t('library.rescan') : t('library.scan')}
        </button>
        {folder && <span className="folder-path">{folder}</span>}
        <span className="count">{t('library.count', { count: photos.length })}</span>
      </div>

      {error && <div className="library-error">{t('library.error', { message: error })}</div>}

      {scanning && progress && (
        <div className="scan-progress">
          <div
            className="scan-progress-bar"
            style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }}
          />
          <span>
            {t('library.scanProgress', { done: progress.done, total: progress.total })}
          </span>
        </div>
      )}

      {!scanning && photos.length === 0 && (
        <div className="placeholder">
          <h2>{t('library.emptyTitle')}</h2>
          <p>{t('library.emptyHint')}</p>
        </div>
      )}

      <div className="library-body">
        {groups.map((group) => (
          <section key={group.key} className="day-group">
            <div className="day-header">
              {group.label}
              <span className="day-count">
                {t('library.countInDay', { count: group.items.length })}
              </span>
            </div>
            <div className="photo-grid">
              {group.items.map((p) => {
                const index = flatIndex++
                return (
                  <figure
                    key={p.id}
                    className="photo-card"
                    onClick={() => setLightboxIndex(index)}
                    title={p.filename}
                  >
                    <img
                      loading="lazy"
                      src={window.photomate.fileUrl(p.thumbnailPath ?? p.path)}
                      alt={p.filename}
                    />
                    <figcaption>
                      <span className="pname">{p.filename}</span>
                      <span className="pmeta">
                        {p.width && p.height ? `${p.width}×${p.height}` : ''}
                      </span>
                    </figcaption>
                  </figure>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {lightboxIndex !== null && (
        <Lightbox
          photos={photos}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onMove={(delta) =>
            setLightboxIndex((i) =>
              i === null ? i : Math.min(Math.max(i + delta, 0), photos.length - 1)
            )
          }
        />
      )}
    </div>
  )
}
