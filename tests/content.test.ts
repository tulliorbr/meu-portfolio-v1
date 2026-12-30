import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { loadContent, validateContent } from '../src/lib/content'
import { hasDash } from '../src/lib/text'

const root = join(__dirname, '..')
const read = (p: string) => JSON.parse(readFileSync(join(root, p), 'utf8'))

describe('committed content', () => {
  it('is valid and cross referenced', () => {
    expect(() => loadContent()).not.toThrow()
  })

  it('has no travessões in any content or data file', () => {
    for (const f of ['content/site.json', 'content/projects.json', 'content/technologies.json', 'content/linkedin-i18n.json', 'data/linkedin.json']) {
      expect(hasDash(readFileSync(join(root, f), 'utf8')), f).toBe(false)
    }
  })

  it('has no travessões in user facing source copy', () => {
    const walk = (d: string): string[] =>
      readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]))
    for (const f of [...walk(join(root, 'src')), join(root, 'index.html')]) {
      expect(hasDash(readFileSync(f, 'utf8')), f).toBe(false)
    }
  })
})

describe('committed projects', () => {
  it('only lists screenshots that exist in public/', () => {
    for (const p of loadContent('pt').projects)
      for (const img of p.images) expect(existsSync(join(root, 'public', img.file)), img.file).toBe(true)
  })

  it.each(['Syncora', 'Nexora', 'Finora'])('shows %s in both languages, with screenshots and its repository', (name) => {
    const [pt, en] = (['pt', 'en'] as const).map((lang) => loadContent(lang).projects.find((p) => p.name === name))
    expect(pt?.images.length).toBeGreaterThan(0)
    expect(pt?.links.map((l) => l.url)).toContain(`https://github.com/tulliorbr/${name.toLowerCase()}`)
    expect(pt?.description).toBeTruthy()
    expect(en?.description).toBeTruthy()
    expect(en?.summary).not.toBe(pt?.summary)
    expect(en?.description).not.toBe(pt?.description)
  })
})

describe('validateContent', () => {
  const base = () => ({
    site: read('content/site.json'),
    technologies: read('content/technologies.json'),
    projects: read('content/projects.json'),
  })

  it('rejects a project pointing to an unknown technology', () => {
    const c = base()
    c.projects.projects = [{ name: 'X', summary: 'y', technologies: ['nao-existe'] }]
    expect(() => validateContent(c)).toThrow(/nao-existe/)
  })

  it('rejects a technology linking to an unknown technology', () => {
    const c = base()
    c.technologies.technologies[0].links = ['fantasma']
    expect(() => validateContent(c)).toThrow(/fantasma/)
  })

  it('rejects duplicated technology ids', () => {
    const c = base()
    c.technologies.technologies.push({ ...c.technologies.technologies[0] })
    expect(() => validateContent(c)).toThrow(/duplicad/i)
  })

  it('rejects unsafe links', () => {
    const c = base()
    c.site.links = [{ label: 'x', url: 'javascript:alert(1)' }]
    expect(() => validateContent(c)).toThrow()
  })

  it('accepts jpg, jpeg or png for the pet photo, and nothing else', () => {
    for (const ok of ['froid.jpg', 'froid.jpeg', 'froid.png']) {
      const c = base()
      c.site.pet.photo = ok
      expect(() => validateContent(c), ok).not.toThrow()
    }
    for (const bad of ['froid.gif', '../froid.jpg', 'https://x.com/f.jpg', 'f roid.jpg']) {
      const c = base()
      c.site.pet.photo = bad
      expect(() => validateContent(c), bad).toThrow()
    }
  })

  it('rejects dashes in manual copy', () => {
    const c = base()
    c.site.phrase = 'Algo — outro'
    expect(() => validateContent(c)).toThrow(/travess/i)
  })
})

describe('resume about', () => {
  it('has a short written about in both languages for the PDF', () => {
    for (const lang of ['pt', 'en'] as const) {
      const about = loadContent(lang).about
      expect(about.length).toBeGreaterThan(40)
      expect(about.length).toBeLessThanOrEqual(500)
    }
  })
})
