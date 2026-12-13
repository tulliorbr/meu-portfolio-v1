import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '..')
const html = readFileSync(join(root, 'index.html'), 'utf8')
const meta = (key: string) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1]

describe('link previews (Open Graph)', () => {
  it('describes the page for LinkedIn, WhatsApp and other link previews', () => {
    for (const key of ['og:type', 'og:url', 'og:title', 'og:description', 'og:image', 'og:image:alt', 'twitter:card']) {
      expect(meta(key), key).toBeTruthy()
    }
    expect(meta('twitter:card')).toBe('summary_large_image')
  })

  it('points the preview image at an absolute https URL of a file the site publishes', () => {
    const image = meta('og:image')!
    expect(image).toMatch(/^https:\/\/tulliorauber\.com\/[\w.-]+\.png$/)
    expect(existsSync(join(root, 'public', image.split('/').pop()!))).toBe(true)
    expect(meta('og:url')).toBe(html.match(/<link rel="canonical" href="([^"]+)"/)?.[1])
  })

  it('declares the real size of the preview image', () => {
    const png = readFileSync(join(root, 'public/og.png'))
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([Number(meta('og:image:width')), Number(meta('og:image:height'))])
  })
})
