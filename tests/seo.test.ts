import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const pub = join(__dirname, '../public')

describe('search engines', () => {
  it('lets crawlers in and tells them where the sitemap is', () => {
    const robots = readFileSync(join(pub, 'robots.txt'), 'utf8')
    expect(robots).toMatch(/^User-agent: \*$/m)
    expect(robots).not.toMatch(/^Disallow: \/$/m)
    expect(robots).toMatch(/^Sitemap: https:\/\/tulliorauber\.com\/sitemap\.xml$/m)
  })

  it('lists both languages in the sitemap, each pointing at the other', () => {
    const xml = readFileSync(join(pub, 'sitemap.xml'), 'utf8')
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(['https://tulliorauber.com/', 'https://tulliorauber.com/?lang=pt'])
    expect(xml.match(/hreflang="pt-BR"/g)).toHaveLength(2)
    expect(xml.match(/hreflang="en"/g)).toHaveLength(2)
  })
})
