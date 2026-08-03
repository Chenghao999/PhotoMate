import React, { useState } from 'react'
import './styles/global.css'
import GpsFixer from './pages/GpsFixer'

type Page = 'library' | 'gps' | 'editor' | 'settings'

function App(): React.JSX.Element {
  const [page, setPage] = useState<Page>('library')

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">PhotoMate</div>
        <nav className="sidebar-nav">
          <button
            className={page === 'library' ? 'active' : ''}
            onClick={() => setPage('library')}
          >
            图库
          </button>
          <button
            className={page === 'gps' ? 'active' : ''}
            onClick={() => setPage('gps')}
          >
            GPS 修复
          </button>
          <button
            className={page === 'editor' ? 'active' : ''}
            onClick={() => setPage('editor')}
          >
            编辑
          </button>
          <button
            className={page === 'settings' ? 'active' : ''}
            onClick={() => setPage('settings')}
          >
            设置
          </button>
        </nav>
      </aside>
      <main className="main-content">
        {page === 'library' && (
          <div className="placeholder">
            <h2>图库</h2>
            <p>选择文件夹开始导入照片</p>
            <button onClick={() => window.photomate?.invoke('library:openFolder')}>
              选择文件夹
            </button>
          </div>
        )}
        {page === 'gps' && <GpsFixer />}
        {page === 'editor' && (
          <div className="placeholder">
            <h2>编辑器</h2>
            <p>从图库选择照片开始编辑</p>
          </div>
        )}
        {page === 'settings' && (
          <div className="placeholder">
            <h2>设置</h2>
          </div>
        )}
      </main>
    </div>
  )
}

export default App
