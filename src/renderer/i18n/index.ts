import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import zhCN from './locales/zh-CN.json'

const LANG_KEY = 'photomate.lang'
const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(LANG_KEY) : null

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    'zh-CN': { translation: zhCN }
  },
  lng: saved ?? 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false }
})

export function changeLanguage(lang: 'en' | 'zh-CN'): void {
  void i18n.changeLanguage(lang)
  localStorage.setItem(LANG_KEY, lang)
}

export function localeTag(): string {
  return i18n.language.startsWith('zh') ? 'zh-CN' : 'en-US'
}

export default i18n
