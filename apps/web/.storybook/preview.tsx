import { useLayoutEffect } from 'react'
import type { Preview } from '@storybook/react-vite'
import { useSettingsStore } from '../src/stores/settingsStore'
import '../src/styles/global.css'
import './fonts.css'
import './preview.css'

const fontFamilies = ['Inter', 'Onest', 'Golos Text', 'Manrope', 'Source Sans 3', 'IBM Plex Sans']

function Environment({
  theme,
  locale,
  font,
  children,
}: {
  theme: string
  locale: string
  font: string
  children: React.ReactNode
}) {
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.lang = locale
    useSettingsStore.getState().setLocale(locale === 'ru' ? 'ru' : 'en')
  }, [theme, locale])
  useLayoutEffect(() => {
    if (!fontFamilies.includes(font)) return
    const style = document.documentElement.style
    style.setProperty('--font-sans', `"${font}", system-ui, sans-serif`)
    return () => {
      style.removeProperty('--font-sans')
    }
  }, [font])

  return <div className="workshop">{children}</div>
}
const preview: Preview = {
  tags: ['autodocs'],
  initialGlobals: { theme: 'dark', locale: 'en', font: 'system' },
  globalTypes: {
    theme: {
      toolbar: {
        title: 'Theme',
        icon: 'circlehollow',
        dynamicTitle: true,
        items: ['dark', 'light'],
      },
    },
    font: {
      description: 'Interface typeface',
      toolbar: {
        title: 'Interface font',
        icon: 'paragraph',
        dynamicTitle: true,
        items: [
          { value: 'system', title: 'System font' },
          ...fontFamilies.map((family) => ({ value: family, title: family })),
        ],
      },
    },
    locale: {
      toolbar: {
        title: 'Language',
        icon: 'globe',
        dynamicTitle: true,
        items: ['en', 'ru'],
      },
    },
  },
  parameters: {
    layout: 'padded',
    controls: { expanded: true },
    options: {
      storySort: { order: ['Foundations', 'Controls', 'Overlays', 'Feedback', 'Examples'] },
    },
  },
  decorators: [
    (Story, context) => (
      <Environment
        theme={String(context.globals.theme)}
        locale={String(context.globals.locale)}
        font={String(context.globals.font)}
      >
        <Story />
      </Environment>
    ),
  ],
}
export default preview
