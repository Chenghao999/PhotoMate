import React from 'react'
import { useTranslation } from 'react-i18next'
import { changeLanguage } from '../../i18n'

export default function Settings(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const isZh = i18n.language.startsWith('zh')

  return (
    <div className="settings-page">
      <h2>{t('settings.title')}</h2>
      <div className="settings-row">
        <span className="label">{t('settings.language')}</span>
        <div className="lang-options">
          <button
            className={!isZh ? 'active' : ''}
            onClick={() => changeLanguage('en')}
          >
            {t('settings.english')}
          </button>
          <button
            className={isZh ? 'active' : ''}
            onClick={() => changeLanguage('zh-CN')}
          >
            {t('settings.chinese')}
          </button>
        </div>
      </div>
      <p className="settings-desc">{t('settings.description')}</p>
    </div>
  )
}
