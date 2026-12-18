import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { en } from '../../../landing/en'
import { ru } from '../../../landing/ru'

it('provides both translations for all landing labels and metadata', () => {
  const html = readFileSync(new URL('../../../landing/index.html', import.meta.url), 'utf8')
  const labels = Array.from(html.matchAll(/data-(?:copy|alt|aria)="([^"]+)"/g), match => match[1])
  expect(labels).toContain('hero')
  const keys = new Set([...labels, 'title', 'description', 'ogTitle', 'ogDescription', 'schema'])
  for (const dictionary of [en, ru]) {
    expect(Object.keys(dictionary).sort()).toEqual([...keys].sort())
    for (const value of Object.values(dictionary)) expect(value.trim()).not.toBe('')
  }
})
