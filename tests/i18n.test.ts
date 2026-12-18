import { describe, expect, it } from 'vitest'
import { detectLang, pick } from '../src/lib/i18n'
import { missingTranslations, translateProfile } from '../src/lib/translate'
import { UI } from '../src/i18n/ui'
import fixture from './fixtures/apify-profile.json'
import { normalizeApifyProfile } from '../src/lib/linkedin/normalize'

const { profile } = normalizeApifyProfile(fixture[0], 'https://www.linkedin.com/in/tulliorrauber/')

describe('pick', () => {
  it('returns plain strings for every language', () => {
    expect(pick('React', 'pt')).toBe('React')
    expect(pick('React', 'en')).toBe('React')
  })
  it('returns the requested language', () => {
    expect(pick({ pt: 'Olá', en: 'Hello' }, 'en')).toBe('Hello')
    expect(pick({ pt: 'Olá', en: 'Hello' }, 'pt')).toBe('Olá')
  })
})

describe('detectLang', () => {
  it('prefers the url parameter', () => {
    expect(detectLang({ param: 'pt', stored: 'en' })).toBe('pt')
  })
  it('then the stored choice', () => {
    expect(detectLang({ param: null, stored: 'pt' })).toBe('pt')
  })
  it('then English, the home language, whatever the browser speaks', () => {
    expect(detectLang({})).toBe('en')
    expect(detectLang({ param: null, stored: null })).toBe('en')
    expect(detectLang({ param: 'pt' })).toBe('pt')
  })
  it('ignores junk values', () => {
    expect(detectLang({ param: '<script>', stored: 'xx' })).toBe('en')
  })
})

describe('UI dictionary', () => {
  it('has the same keys in both languages', () => {
    expect(Object.keys(UI.en).sort()).toEqual(Object.keys(UI.pt).sort())
  })
  it('never uses travessões', () => {
    const flat = (o: object): string[] =>
      Object.values(o).flatMap((v) =>
        typeof v === 'string' ? [v] : typeof v === 'function' ? [String(v('X'))] : Array.isArray(v) ? v.map(String) : flat(v),
      )
    for (const lang of ['pt', 'en'] as const) for (const s of flat(UI[lang])) expect(s).not.toMatch(/[–—]/)
  })
})

describe('translateProfile', () => {
  const pairs = [
    { pt: 'Engenheiro de Dados', en: 'Data Engineer' },
    { pt: 'Sou apaixonado por dados.', en: 'I love data.' },
  ]
  const p = { ...profile, about: 'Sou  apaixonado\npor dados.', experience: [{ ...profile.experience[0]!, title: 'Engenheiro de Dados' }] }

  it('swaps LinkedIn text for its pair, matching either side and ignoring spacing', () => {
    const en = translateProfile(p, pairs, 'en')
    expect(en.experience[0]!.title).toBe('Data Engineer')
    expect(en.about).toBe('I love data.')
    const back = translateProfile({ ...p, about: 'I love data.' }, pairs, 'pt')
    expect(back.about).toBe('Sou apaixonado por dados.')
  })

  it('keeps the original when there is no pair, so a LinkedIn edit never breaks the site', () => {
    const en = translateProfile({ ...p, about: 'Texto novo' }, pairs, 'en')
    expect(en.about).toBe('Texto novo')
  })

  it('does not mutate the input', () => {
    translateProfile(p, pairs, 'en')
    expect(p.experience[0]!.title).toBe('Engenheiro de Dados')
  })

  it('lists texts that still need a translation', () => {
    const missing = missingTranslations({ ...p, about: 'Texto novo' }, pairs)
    expect(missing).toContain('Texto novo')
    expect(missing).not.toContain('Engenheiro de Dados')
    expect(missingTranslations({ ...p, about: 'Texto novo' }, pairs, ['Texto  novo'])).not.toContain('Texto novo')
  })
})
