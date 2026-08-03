import React, { useState } from 'react'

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

function fmtTime(iso: string | null): string {
  if (!iso) return '无时间信息'
  const d = new Date(iso)
  return d.toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'medium' })
}

function fmtDiff(ms: number): string {
  if (!isFinite(ms)) return '无时间可对比'
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}秒`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}分钟`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}小时`
  return `${Math.floor(h / 24)}天`
}

export default function GpsFixer(): React.JSX.Element {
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
    setStatus(`扫描完成：共 ${(result as ScanResult).noGps.length + (result as ScanResult).withGps.length} 张，其中 ${(result as ScanResult).noGps.length} 张缺少 GPS`)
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
        setStatus(`已将 GPS 写入原文件：${selected.filename}`)
      } else {
        const res = await window.photomate.invoke('gps:copyToTemp', selected.path, donor.lat, donor.lon, outputDir || undefined) as { ok: boolean; destPath: string; outDir: string }
        setStatus(`已将带 GPS 的副本保存至：${res.destPath}`)
        if (!outputDir) setOutputDir(res.outDir)
      }
      // Remove from noGps list
      setScan((prev) => prev ? { ...prev, noGps: prev.noGps.filter((p) => p.path !== selected!.path) } : prev)
      setSelected(null)
      setSuggestions([])
    } catch (e: unknown) {
      setStatus(`错误：${e instanceof Error ? e.message : String(e)}`)
    }
    setProcessing(false)
  }

  return (
    <div className="gps-page">
      <div className="gps-toolbar">
        <h2>GPS 修复器</h2>
        <button onClick={doScan} disabled={scanning}>
          {scanning ? '扫描中…' : '选择文件夹扫描'}
        </button>
        <div className="output-row">
          <span className="label">输出目录（副本模式）：</span>
          <span className="output-path">{outputDir || '默认：系统临时目录'}</span>
          <button onClick={chooseOutputDir}>更改</button>
        </div>
      </div>

      {status && <div className="gps-status">{status}</div>}

      {scan && (
        <div className="gps-body">
          <div className="gps-panel">
            <div className="panel-header">
              缺少 GPS（{scan.noGps.length} 张）
            </div>
            <ul className="photo-list">
              {scan.noGps.length === 0 && <li className="empty">全部照片都有 GPS</li>}
              {scan.noGps.map((p) => (
                <li
                  key={p.path}
                  className={selected?.path === p.path ? 'active' : ''}
                  onClick={() => selectPhoto(p)}
                >
                  <span className="fname">{p.filename}</span>
                  <span className="time">{fmtTime(p.takenAt)}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="gps-panel">
            <div className="panel-header">
              {selected ? `推荐来源（距 ${selected.filename} 最近）` : '选择左侧照片查看推荐'}
            </div>
            {selected && suggestions.length === 0 && (
              <div className="empty-hint">文件夹内没有带 GPS 的照片可借用</div>
            )}
            <ul className="photo-list suggestions">
              {suggestions.map((s) => (
                <li key={s.path}>
                  <div className="sug-info">
                    <span className="fname">{s.filename}</span>
                    <span className="time">{fmtTime(s.takenAt)}</span>
                    <span className="diff">相差 {fmtDiff(s.diff)}</span>
                    <span className="coords">{s.lat.toFixed(5)}, {s.lon.toFixed(5)}</span>
                  </div>
                  <div className="sug-actions">
                    <button
                      disabled={processing}
                      onClick={() => applyGps(s, 'toTemp')}
                      title="复制到输出目录，原文件不动"
                    >
                      复制后写入
                    </button>
                    <button
                      className="danger"
                      disabled={processing}
                      onClick={() => applyGps(s, 'inPlace')}
                      title="直接修改原文件"
                    >
                      直接写入原文件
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
