import { describe, expect, it } from 'vitest'
import resumeJson from '../content/resume.json'
import { loadProfile } from '../src/lib/profile'
import { loadRawContent, localizeContent } from '../src/lib/content'
import { translateProfile } from '../src/lib/translate'
import { buildResume } from '../src/lib/resume/model'
import { parseResumeConfig } from '../src/lib/resume/config'
import { countPages, renderResumePdf } from '../src/lib/resume/pdf'
import type { Lang } from '../src/lib/i18n'

const NOW = new Date('2026-12-17T12:00:00Z')
const raw = loadRawContent()
const config = parseResumeConfig(resumeJson)
const model = (lang: Lang = 'pt') =>
  buildResume({ profile: translateProfile(loadProfile(), raw.pairs, lang), config, summaries: localizeContent(raw, lang).summaries, lang, now: NOW })

// A 1x1 PNG, enough to check the photo goes in.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/** Reads a literal string from the Info dictionary, as pdfkit writes it (UTF-16BE with BOM when not ASCII). */
function info(buf: Buffer, key: string): string {
  const raw = buf.toString('latin1')
  // pdfkit writes each Info value as its own object: "/Title 12 0 R" ... "12 0 obj\n(...)".
  const ref = new RegExp(`/${key} (\\d+) 0 R`).exec(raw)
  if (!ref) return ''
  const at = raw.indexOf(`\n${ref[1]} 0 obj\n(`)
  if (at < 0) return ''
  let i = raw.indexOf('(', at) + 1
  const bytes: number[] = []
  for (; raw[i] !== ')'; i++) {
    if (raw[i] === '\\') {
      i++
      const oct = /^[0-7]{1,3}/.exec(raw.slice(i))
      if (oct) {
        bytes.push(parseInt(oct[0], 8))
        i += oct[0].length - 1
      } else bytes.push(({ n: 10, r: 13, t: 9, b: 8, f: 12 } as Record<string, number>)[raw[i]!] ?? raw.charCodeAt(i))
    } else bytes.push(raw.charCodeAt(i))
  }
  const b = Buffer.from(bytes)
  return b[0] === 0xfe && b[1] === 0xff ? b.subarray(2).swap16().toString('utf16le') : b.toString('latin1')
}

describe('renderResumePdf', () => {
  it('produces a PDF that fits in at most one and a half pages', async () => {
    const buf = await renderResumePdf(model(), { photo: PNG })
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(countPages(buf)).toBeLessThanOrEqual(2)
  })

  it('embeds its font instead of relying on Helvetica', async () => {
    const s = (await renderResumePdf(model(), { compress: false })).toString('latin1')
    expect(s).toContain('/FontFile2')
    expect(s).not.toMatch(/\/BaseFont \/Helvetica/)
  })

  it('fills title, author, subject and keywords', async () => {
    const buf = await renderResumePdf(model(), { compress: false })
    expect(info(buf, 'Title')).toBe('Tullio Rauber – Currículo')
    expect(info(buf, 'Author')).toBe('Tullio Rauber')
    expect(info(buf, 'Subject')).toContain('Engenheiro de Software Full Stack')
    expect(info(buf, 'Keywords')).toContain('TypeScript')
  })

  it('draws the photo only when asked', async () => {
    const withPhoto = (await renderResumePdf(model(), { photo: PNG, compress: false })).toString('latin1')
    const without = (await renderResumePdf(model(), { photo: null, compress: false })).toString('latin1')
    expect(withPhoto).toContain('/Subtype /Image')
    expect(without).not.toContain('/Subtype /Image')
  })

  it('does not crash with a broken photo or characters outside the font', async () => {
    const m = model()
    const weird = { ...m, header: { ...m.header, headline: 'Oi 🐶 漢字' } }
    await expect(renderResumePdf(weird, { photo: Buffer.from('not an image') })).resolves.toBeInstanceOf(Buffer)
  })

  it('has an English version', async () => {
    const buf = await renderResumePdf(model('en'), { compress: false })
    expect(info(buf, 'Title')).toBe('Tullio Rauber – Resume')
  })
})

describe('countPages', () => {
  it('counts the pages of a PDF', async () => {
    const m = model()
    const roles = m.sections.find((s) => s.kind === 'roles')!
    const long = { ...m, sections: [...m.sections, ...Array.from({ length: 6 }, () => roles)] }
    expect(countPages(await renderResumePdf(long))).toBeGreaterThan(2)
  })
})
