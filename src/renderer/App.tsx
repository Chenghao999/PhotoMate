import React, { useState } from 'react'
import { useTranslation } from 'react-i18next'
import './styles/global.css'
import GpsFixer from './pages/GpsFixer'
import Library from './pages/Library'
import Settings from './pages/Settings'

type Page = 'library' | 'gps' | 'editor' | 'settings'

function App(): React.JSX.Element {
  const [page, setPage] = useState<Page>('library')
  const { t } = useTranslation()

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">PhotoMate</div>
        <nav className="sidebar-nav">
          <button
            className={page === 'library' ? 'active' : ''}
            onClick={() => setPage('library')}
          >
            {t('nav.library')}
          </button>
          <button
            className={page === 'gps' ? 'active' : ''}
            onClick={() => setPage('gps')}
          >
            {t('nav.gps')}
          </button>
          <button
            className={page === 'editor' ? 'active' : ''}
            onClick={() => setPage('editor')}
          >
            {t('nav.editor')}
          </button>
          <button
            className={page === 'settings' ? 'active' : ''}
            onClick={() => setPage('settings')}
          >
            {t('nav.settings')}
          </button>
        </nav>
      </aside>
      <main className="main-content">
        {page === 'library' && <Library />}
        {page === 'gps' && <GpsFixer />}
        {page === 'editor' && (
          <div className="placeholder">
            <h2>{t('nav.editor')}</h2>
            <p>{t('editor.placeholder')}</p>
          </div>
        )}
        {page === 'settings' && <Settings />}
      </main>
    </div>
  )
}

export default App
