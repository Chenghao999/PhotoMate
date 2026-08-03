import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { localeTag } from '../../i18n'

interface PhotoInfo {
  path: string
  filename: string
  takenAt: string | null
  lat: number | null
  lon: number | null
}

interface Suggestion {
  path: string
  filename: string
  takenAt: string | null
  lat: number
  lon: number
  diff: number
}

interface ScanResult {
  folder: string
  noGps: PhotoInfo[]
  withGps: PhotoInfo[]
}

function fmtTime(iso: string | null, t: (key: string) => string): string {
  if (!iso) return t('gps.noTime')
  const d = new Date(iso)
  return d.toLocaleString(localeTag(), { dateStyle: 'short', timeStyle: 'medium' })
}

function fmtDiff(ms: number, t: TFunction): string {
  if (!isFinite(ms)) return t('gps.noTimeCompare')
  const s = Math.floor(ms / 1000)
  if (s < 60) return t('gps.seconds', { n: s })
  const m = Math.floor(s / 60)
  if (m < 60) return t('gps.minutes', { n: m })
  const h = Math.floor(m / 60)
  if (h < 24) return t('gps.hours', { n: h })
  return t('gps.days', { n: Math.floor(h / 24) })
}

export default function GpsFixer(): React.JSX.Element {
  const { t } = useTranslation()
  const [scanning, setScanning] = useState(false)
  const [scan, setScan] = useState<ScanResult | null>(null)
  const [selected, setSelected] = useState<PhotoInfo | null>(null)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [outputDir, setOutputDir] = useState<string>('')
  const [status, setStatus] = useState<string>('')
  const [processing, setProcessing] = useState(false)

  async function doScan() {
    setScanning(true)
    setStatus('')
    setScan(null)
    setSelected(null)
    const result = await window.photomate.invoke('gps:scan')
    setScanning(false)
    if (!result) return
    setScan(result as ScanResult)
    const r = result as ScanResult
    setStatus(
      t('gps.scanDone', {
        total: r.noGps.length + r.withGps.length,
        noGps: r.noGps.length
      })
    )
  }

  async function selectPhoto(photo: PhotoInfo) {
    setSelected(photo)
    setStatus('')
    if (!scan) return
    const suggs = await window.photomate.invoke('gps:suggest', photo.takenAt, scan.withGps)
    setSuggestions(suggs as Suggestion[])
  }

  async function chooseOutputDir() {
    const dir = await window.photomate.invoke('gps:chooseOutputDir')
    if (dir) setOutputDir(dir as string)
  }

  async function applyGps(donor: Suggestion, mode: 'inPlace' | 'toTemp') {
    if (!selected) return
    setProcessing(true)
    setStatus('')
    try {
      if (mode === 'inPlace') {
        await window.photomate.invoke('gps:copyInPlace', selected.path, donor.lat, donor.lon)
        setStatus(t('gps.writtenInPlace', { name: selected.filename }))
      } else {
        const res = await window.photomate.invoke('gps:copyToTemp', selected.path, donor.lat, donor.lon, outputDir || undefined) as { ok: boolean; destPath: string; outDir: string }
        setStatus(t('gps.savedCopy', { path: res.destPath }))
        if (!outputDir) setOutputDir(res.outDir)
      }
      // Remove from noGps list
      setScan((prev) => prev ? { ...prev, noGps: prev.noGps.filter((p) => p.path !== selected!.path) } : prev)
      setSelected(null)
      setSuggestions([])
    } catch (e: unknown) {
      setStatus(t('gps.error', { message: e instanceof Error ? e.message : String(e) }))
    }
    setProcessing(false)
  }

  return (
    <div className="gps-page">
      <div className="gps-toolbar">
        <h2>{t('gps.title')}</h2>
        <button onClick={doScan} disabled={scanning}>
          {scanning ? t('gps.scanning') : t('gps.scan')}
        </button>
        <div className="output-row">
          <span className="label">{t('gps.outputDirLabel')}</span>
          <span className="output-path">{outputDir || t('gps.outputDefault')}</span>
          <button onClick={chooseOutputDir}>{t('gps.change')}</button>
        </div>
      </div>

      {status && <div className="gps-status">{status}</div>}

      {scan && (
        <div className="gps-body">
          <div className="gps-panel">
            <div className="panel-header">
              {t('gps.noGpsCount', { count: scan.noGps.length })}
            </div>
            <ul className="photo-list">
              {scan.noGps.length === 0 && <li className="empty">{t('gps.allHaveGps')}</li>}
              {scan.noGps.map((p) => (
                <li
                  key={p.path}
                  className={selected?.path === p.path ? 'active' : ''}
                  onClick={() => selectPhoto(p)}
                >
                  <span className="fname">{p.filename}</span>
                  <span className="time">{fmtTime(p.takenAt, t)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="gps-panel">
            <div className="panel-header">
              {selected
                ? t('gps.suggestionsFor', { name: selected.filename })
                : t('gps.selectHint')}
            </div>
            {selected && suggestions.length === 0 && (
              <div className="empty-hint">{t('gps.noSuggestions')}</div>
            )}
            <ul className="photo-list suggestions">
              {suggestions.map((s) => (
                <li key={s.path}>
                  <div className="sug-info">
                    <span className="fname">{s.filename}</span>
                    <span className="time">{fmtTime(s.takenAt, t)}</span>
                    <span className="diff">{t('gps.diffBy', { diff: fmtDiff(s.diff, t) })}</span>
                    <span className="coords">{s.lat.toFixed(5)}, {s.lon.toFixed(5)}</span>
                  </div>
                  <div className="sug-actions">
                    <button
                      disabled={processing}
                      onClick={() => applyGps(s, 'toTemp')}
                      title="复制到输出目录，原文件不动"
                    >
                      {t('gps.copyToTemp')}
                    </button>
                    <button
                      className="danger"
                      disabled={processing}
                      onClick={() => applyGps(s, 'inPlace')}
                      title="直接修改原文件"
                    >
                      {t('gps.copyInPlace')}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
