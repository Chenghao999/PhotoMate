import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { localeTag } from '../../i18n'
import { useGpsStore } from '../../store/gps'
import type { GpsPhoto, GpsSuggestion } from '../../../../shared/contracts/domain'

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
  const {
    scanning,
    result,
    selected,
    suggestions,
    outputDir,
    processing,
    error,
    scan,
    select,
    chooseOutputDir,
    apply
  } = useGpsStore()
  const [status, setStatus] = useState('')

  async function doScan() {
    setStatus('')
    const scanResult = await scan()
    if (scanResult) {
      setStatus(
        t('gps.scanDone', {
          total: scanResult.noGps.length + scanResult.withGps.length,
          noGps: scanResult.noGps.length
        })
      )
    }
  }

  async function onSelect(photo: GpsPhoto) {
    setStatus('')
    await select(photo)
  }

  async function applyGps(donor: GpsSuggestion, mode: 'inPlace' | 'toTemp') {
    const target = selected
    if (!target) return
    setStatus('')
    const res = await apply(mode, donor)
    if (!res) return
    if (mode === 'inPlace') {
      setStatus(t('gps.writtenInPlace', { name: target.filename }))
    } else {
      setStatus(t('gps.savedCopy', { path: res.destPath ?? '' }))
    }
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
          <button onClick={() => void chooseOutputDir()}>{t('gps.change')}</button>
        </div>
      </div>

      {error && <div className="gps-status">{t('gps.error', { message: error })}</div>}
      {!error && status && <div className="gps-status">{status}</div>}

      {result && (
        <div className="gps-body">
          <div className="gps-panel">
            <div className="panel-header">
              {t('gps.noGpsCount', { count: result.noGps.length })}
            </div>
            <ul className="photo-list">
              {result.noGps.length === 0 && <li className="empty">{t('gps.allHaveGps')}</li>}
              {result.noGps.map((p) => (
                <li
                  key={p.path}
                  className={selected?.path === p.path ? 'active' : ''}
                  onClick={() => onSelect(p)}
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
                    <span className="coords">
                      {s.lat.toFixed(5)}, {s.lon.toFixed(5)}
                    </span>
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
