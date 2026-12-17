import { describe, expect, it } from 'vitest'
import resumeJson from '../content/resume.json'
import { loadProfile } from '../src/lib/profile'
import { loadRawContent, localizeContent } from '../src/lib/content'
import { translateProfile } from '../src/lib/translate'
import { buildResume, modelText, type ResumeModel } from '../src/lib/resume/model'
import { findTodos, hasTodo, parseResumeConfig, resumeLanguages, type RawResumeConfig } from '../src/lib/resume/config'
import type { Lang } from '../src/lib/i18n'
import type { Profile } from '../src/lib/schema'

const NOW = new Date('2026-12-17T12:00:00Z')
const raw = loadRawContent()
const config = parseResumeConfig(resumeJson)

function build(o: { lang?: Lang; config?: RawResumeConfig; profile?: Profile; showPhoto?: boolean } = {}): ResumeModel {
  const lang = o.lang ?? 'pt'
  const profile = o.profile ?? translateProfile(loadProfile(), raw.pairs, lang)
  return buildResume({ profile, config: o.config ?? config, summaries: localizeContent(raw, lang).summaries, lang, now: NOW })
}
// Fixa o primeiro cargo como atual: o teste do "atual"/"present" não pode depender do LinkedIn de hoje.
function withCurrentFirstRole(lang: Lang): Profile {
  const p = translateProfile(loadProfile(), raw.pairs, lang)
  const [first, ...rest] = p.experience
  return first ? { ...p, experience: [{ ...first, end: null, current: true }, ...rest] } : p
}
const section = (m: ResumeModel, id: string) => m.sections.find((s) => s.id === id)
const clone = (): RawResumeConfig => structuredClone(config)

describe('resume config', () => {
  it('parses the real content/resume.json', () => {
    expect(config.careerStart).toBe('2022-07')
    expect(config.showPhoto).toBe(true)
  })

  it('finds every pending TODO with its path', () => {
    const todos = findTodos(config)
    expect(todos.length).toBeGreaterThan(0)
    expect(todos.some((t) => t.path === 'contact.phone')).toBe(true)
    expect(todos.every((t) => hasTodo(t.text))).toBe(true)
  })

  it('treats any {{...}} placeholder as pending', () => {
    expect(hasTodo('a {{TODO: x}} b')).toBe(true)
    expect(hasTodo('{{ qualquer coisa }}')).toBe(true)
    expect(hasTodo('~{years} anos')).toBe(false)
  })

  it('rejects unknown keys, http links and more than 3 featured certifications', () => {
    expect(() => parseResumeConfig({ ...resumeJson, extra: 1 })).toThrow()
    expect(() => parseResumeConfig({ ...resumeJson, contact: { ...resumeJson.contact, github: 'http://github.com/x' } })).toThrow()
    expect(() => parseResumeConfig({ ...resumeJson, contact: { ...resumeJson.contact, portfolio: 'javascript:alert(1)' } })).toThrow()
    expect(() => parseResumeConfig({ ...resumeJson, certifications: { featured: ['a', 'b', 'c', 'd'] } })).toThrow()
  })

  it('rejects dashes in hand written text', () => {
    const bad = structuredClone(resumeJson) as { summary: unknown }
    bad.summary = 'Engenheiro \u2014 full stack'
    expect(() => parseResumeConfig(bad)).toThrow()
  })

  it('accepts a TODO where a link or the phone is still missing', () => {
    const c = parseResumeConfig({ ...resumeJson, contact: { ...resumeJson.contact, github: '{{TODO: github}}', phone: '{{TODO}}' } })
    expect(c.contact.github).toBe('{{TODO: github}}')
  })
})

describe('resumeLanguages', () => {
  it('gives the site the same languages as the PDF, in each language', () => {
    expect(resumeLanguages(config, 'pt')).toEqual([
      { name: 'Português', proficiency: 'nativo' },
      { name: 'Inglês', proficiency: 'intermediário' },
    ])
    expect(resumeLanguages(config, 'en')).toEqual([
      { name: 'Portuguese', proficiency: 'native' },
      { name: 'English', proficiency: 'intermediate' },
    ])
  })

  it('never shows a pending TODO on the site', () => {
    const c = clone()
    c.languages[1]!.level = '{{TODO: nível}}'
    expect(resumeLanguages(c, 'pt')).toEqual([{ name: 'Português', proficiency: 'nativo' }])
  })
})

describe('buildResume', () => {
  const m = build()
  const text = modelText(m)

  it('uses the configured headline, not the LinkedIn keyword list', () => {
    expect(m.header.headline).toBe('Engenheiro de Software Full Stack | React · .NET · TypeScript · Azure')
    expect(text).not.toContain('TS/JS')
    expect(text).not.toContain('VUE')
  })

  it('shows the contact line with GitHub, portfolio and availability', () => {
    const c = m.header.contact.map((x) => x.text)
    expect(c).toEqual(['Santa Cruz do Sul/RS', 'raubert@outlook.com', 'linkedin.com/in/tulliorrauber', 'github.com/tulliorbr', 'tulliorauber.com', 'Aberto a remoto/híbrido'])
    expect(m.header.contact.find((x) => x.text === 'github.com/tulliorbr')?.url).toBe('https://github.com/tulliorbr')
  })

  it('shows the phone once it is filled in', () => {
    const c = clone()
    c.contact.phone = '+55 51 99999-0000'
    expect(build({ config: c }).header.contact.map((x) => x.text)).toContain('+55 51 99999-0000')
  })

  it('has the standard section titles in order', () => {
    expect(m.sections.map((s) => s.title)).toEqual(['Resumo', 'Experiência', 'Projetos', 'Formação', 'Certificações', 'Tecnologias', 'Idiomas'])
    expect(build({ lang: 'en' }).sections.map((s) => s.title)).toEqual([
      'Summary', 'Experience', 'Projects', 'Education', 'Certifications', 'Technologies', 'Languages',
    ])
  })

  it('computes the years of experience from the first developer role', () => {
    const s = section(m, 'summary')
    expect(s?.kind === 'text' && s.text).toMatch(/^Engenheiro de Software Full Stack com ~4 anos de experiência/)
    expect(s?.kind === 'text' && s.text).toMatch(/Busco posições Full Stack Pleno\/Sênior\.$/)
    const later = buildResume({ profile: loadProfile(), config, summaries: [], lang: 'pt', now: new Date('2027-08-01T12:00:00Z') })
    expect(modelText(later)).toContain('~5 anos')
  })

  it('writes each role as 2 to 4 bullets plus a stack line, never a paragraph', () => {
    const exp = section(m, 'experience')
    if (exp?.kind !== 'roles') throw new Error('sem experiência')
    expect(exp.roles).toHaveLength(5)
    const [d4c, imply, , mkDev, mkSupport] = exp.roles
    expect(d4c!.title).toBe('Desenvolvedor Full Stack Pleno')
    expect(d4c!.company).toBe('Data4Company')
    expect(d4c!.period).toMatch(/^set\/2025 – /)
    const cur = section(build({ profile: withCurrentFirstRole('pt') }), 'experience')
    expect(cur?.kind === 'roles' && cur.roles[0]!.period).toBe('set/2025 – atual')
    expect(imply!.period).toBe('nov/2023 – set/2025')
    expect(imply!.bullets.length).toBeGreaterThanOrEqual(2)
    expect(imply!.bullets.length).toBeLessThanOrEqual(4)
    expect(imply!.bullets[0]).toContain('R$ 3 milhões')
    expect(imply!.stack).toBe('Vue 3, Nuxt, TypeScript, Pinia, Vuetify, Vite, Cypress, GA4')
    expect(mkDev!.bullets).toHaveLength(2)
    expect(mkSupport!.bullets.length).toBeLessThanOrEqual(2)
    expect(mkSupport!.stack).toBe('')
  })

  it('marks a contract role and hides full time', () => {
    const exp = section(m, 'experience')
    if (exp?.kind !== 'roles') throw new Error('sem experiência')
    expect(exp.roles.find((r) => r.company === 'AWRIGHT')?.extra).toBe('Contrato')
    expect(exp.roles.find((r) => r.company === 'IMPLY')?.extra).toBe('')
  })

  it('never prints a bullet with a pending TODO, and uses its fallback', () => {
    expect(text).not.toMatch(/TODO|\{\{|\}\}/)
    expect(text).toContain('Liderei o time de front-end na reescrita do e-commerce ElevenTickets (+R$ 3 milhões em vendas)')
    expect(text).not.toContain('Automatizei rotinas de integração')
  })

  it('prints the full bullet once the TODO is filled in', () => {
    const c = clone()
    const bullet = c.experience[1]!.bullets[0]!
    if (typeof bullet !== 'object' || !('text' in bullet)) throw new Error('bullet sem texto')
    bullet.text = { pt: 'Liderei um time de 5 pessoas na reescrita.', en: 'Led a team of 5 people in the rewrite.' }
    expect(modelText(build({ config: c }))).toContain('Liderei um time de 5 pessoas na reescrita.')
  })

  it('falls back to the LinkedIn text in sentences when a role has no override', () => {
    const c = clone()
    c.experience = c.experience.filter((e) => e.company !== 'AWRIGHT')
    const exp = section(build({ config: c }), 'experience')
    if (exp?.kind !== 'roles') throw new Error('sem experiência')
    const aw = exp.roles.find((r) => r.company === 'AWRIGHT')!
    expect(aw.bullets.length).toBeGreaterThanOrEqual(1)
    expect(aw.bullets.length).toBeLessThanOrEqual(4)
    expect(aw.bullets.every((b) => !b.includes('\n'))).toBe(true)
  })

  it('splits the LinkedIn description when there is no summary either', () => {
    const c = clone()
    c.experience = []
    const plain = buildResume({ profile: loadProfile(), config: c, summaries: [], lang: 'pt', now: NOW })
    const exp = section(plain, 'experience')
    if (exp?.kind !== 'roles') throw new Error('sem experiência')
    const imply = exp.roles.find((r) => r.company === 'IMPLY')!
    expect(imply.bullets.length).toBeGreaterThanOrEqual(2)
    expect(imply.bullets.length).toBeLessThanOrEqual(4)
    expect(imply.bullets.join(' ')).not.toContain('Technologies and tools used')
    expect(imply.bullets.join(' ')).not.toMatch(/Key Achievements?:/)
  })

  it('has a projects section with only the filled in entries', () => {
    const p = section(m, 'projects')
    if (p?.kind !== 'projects') throw new Error('sem projetos')
    expect(p.items.map((i) => i.name)).toEqual(['Psycat', 'Portfólio'])
    expect(p.items[0]!.stack).toContain('MCP')
    expect(p.items[0]!.url).toBe('https://psycat.online')
  })

  it('hides the projects section when every entry is a TODO', () => {
    const c = clone()
    c.projects = c.projects.filter((p) => hasTodo(JSON.stringify(p.name)))
    expect(section(build({ config: c }), 'projects')).toBeUndefined()
  })

  it('removes "Competências" and the LinkedIn footer', () => {
    expect(text).not.toContain('Competências')
    expect(text).not.toMatch(/LinkedIn em|automaticamente|automatically/i)
    expect(m.sections.some((s) => (s.id as string) === 'skills')).toBe(false)
  })

  it('shows the degree cleanly, the status and the SENAI course, without high school', () => {
    const e = section(m, 'education')
    if (e?.kind !== 'lines') throw new Error('sem formação')
    expect(e.lines).toEqual([
      { lead: 'Bacharelado em Engenharia de Software', rest: 'UNOPAR · Concluído em ago/2026' },
      { lead: 'Técnico em Programação de Computadores', rest: 'SENAI/RS · Concluído em set/2022' },
    ])
    expect(text).not.toMatch(/Ensino médio|Ernesto Alves|Engenharia, Engenharia/)
  })

  it('shows an expected date while the course is not over', () => {
    const e = section(buildResume({ profile: loadProfile(), config, summaries: [], lang: 'pt', now: new Date('2026-01-10T12:00:00Z') }), 'education')
    if (e?.kind !== 'lines') throw new Error('sem formação')
    expect(e.lines[0]!.rest).toBe('UNOPAR · Previsão de conclusão em ago/2026')
  })

  it('lists only the featured certifications, in Portuguese months', () => {
    const c = section(m, 'certifications')
    if (c?.kind !== 'lines') throw new Error('sem certificações')
    expect(c.lines).toEqual([
      { lead: 'Estrutura de Dados e Algoritmos', rest: 'Hubla · ago/2026' },
      { lead: 'JavaScript Essentials 1 (JSE)', rest: 'Cisco Networking Academy · ago/2022' },
    ])
    expect(text).not.toContain('Udemy')
  })

  it('hides certifications when none is featured', () => {
    const c = clone()
    c.certifications.featured = []
    expect(section(build({ config: c }), 'certifications')).toBeUndefined()
  })

  it('groups the technologies in 5 curated lines', () => {
    const t = section(m, 'technologies')
    if (t?.kind !== 'lines') throw new Error('sem tecnologias')
    expect(t.lines.map((l) => l.lead)).toEqual(['Front-end', 'Back-end', 'Dados e Cloud', 'IA', 'Testes e Práticas'])
    const items = t.lines.flatMap((l) => l.rest.split(', '))
    expect(items.length).toBeGreaterThanOrEqual(28)
    expect(items.length).toBeLessThanOrEqual(40)
    expect(new Set(items.map((i) => i.toLowerCase())).size).toBe(items.length)
    expect(items).toContain('C# .NET')
    expect(items).toContain('Vue')
    const en = section(build({ lang: 'en' }), 'technologies')
    if (en?.kind !== 'lines') throw new Error('sem tecnologias')
    expect(en.lines.map((l) => l.rest).join(', ')).toContain('REST APIs')
    expect(en.lines.map((l) => l.rest).join(', ')).not.toMatch(/Microsserviços|Agentes de IA/)
  })

  it('lists languages from the config, with intermediate English', () => {
    const l = section(m, 'languages')
    if (l?.kind !== 'lines') throw new Error('sem idiomas')
    expect(l.lines).toEqual([
      { lead: 'Português', rest: 'nativo' },
      { lead: 'Inglês', rest: 'intermediário' },
    ])
    const en = section(build({ lang: 'en' }), 'languages')
    if (en?.kind !== 'lines') throw new Error('sem idiomas')
    expect(en.lines).toEqual([
      { lead: 'Portuguese', rest: 'native' },
      { lead: 'English', rest: 'intermediate' },
    ])
  })

  it('skips a language whose level is still a TODO', () => {
    const c = clone()
    c.languages[1]!.level = '{{TODO: nível}}'
    const l = section(build({ config: c }), 'languages')
    if (l?.kind !== 'lines') throw new Error('sem idiomas')
    expect(l.lines).toEqual([{ lead: 'Português', rest: 'nativo' }])
  })

  it('fills the PDF metadata', () => {
    expect(m.meta.title).toBe('Tullio Rauber – Currículo')
    expect(m.meta.author).toBe('Tullio Rauber')
    expect(m.meta.subject).toContain('Engenheiro de Software Full Stack')
    expect(m.meta.keywords).toContain('React')
    expect(build({ lang: 'en' }).meta.title).toBe('Tullio Rauber – Resume')
  })

  it('has an English version with English dates', () => {
    const en = build({ lang: 'en' })
    const exp = section(build({ lang: 'en', profile: withCurrentFirstRole('en') }), 'experience')
    if (exp?.kind !== 'roles') throw new Error('sem experiência')
    expect(exp.roles[0]!.period).toBe('Sep 2025 – present')
    expect(modelText(en)).toContain('Open to remote/hybrid')
    expect(modelText(en)).not.toMatch(/TODO|\{\{/)
  })

  it('survives an almost empty profile', () => {
    const p = { ...loadProfile(), experience: [], education: [], certifications: [], languages: [], skills: [] }
    const e = build({ profile: p })
    expect(e.sections.some((s) => s.id === 'experience')).toBe(false)
    expect(e.sections.some((s) => s.id === 'education')).toBe(false)
  })

  it('never lets a TODO leak, even from LinkedIn text', () => {
    const p = loadProfile()
    const sneaky = { ...p, experience: p.experience.map((e) => ({ ...e, description: 'Fiz {{TODO: algo}} importante. Outra frase completa aqui.' })) }
    const c = clone()
    c.experience = []
    expect(modelText(buildResume({ profile: sneaky, config: c, summaries: [], lang: 'pt', now: NOW }))).not.toMatch(/TODO|\{\{/)
  })
})
