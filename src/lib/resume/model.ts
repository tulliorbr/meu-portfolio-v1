// What the resume says, before any drawing: LinkedIn data merged with content/resume.json.
// Kept apart from pdf.ts so every rule (overrides, TODOs, fallbacks) is tested as plain data.
import { formatResumeMonth, formatResumeRange, isPast, yearsSince } from '../dates'
import { parseIssued } from '../certs'
import { startKey, summaryFor, type ExperienceSummary } from '../summaries'
import { cleanText } from '../text'
import { hasTodo, type RawResumeConfig } from './config'
import type { Experience, Profile } from '../schema'
import type { Lang } from '../i18n'

type Loc = string | { pt: string; en: string }

const LABELS = {
  pt: {
    resume: 'Currículo', subject: 'Currículo de', summary: 'Resumo', experience: 'Experiência', projects: 'Projetos',
    education: 'Formação', certifications: 'Certificações', technologies: 'Tecnologias', languages: 'Idiomas',
    contract: 'Contrato', completed: (d: string) => `Concluído em ${d}`, expected: (d: string) => `Previsão de conclusão em ${d}`,
  },
  en: {
    resume: 'Resume', subject: 'Resume of', summary: 'Summary', experience: 'Experience', projects: 'Projects',
    education: 'Education', certifications: 'Certifications', technologies: 'Technologies', languages: 'Languages',
    contract: 'Contract', completed: (d: string) => `Completed in ${d}`, expected: (d: string) => `Expected ${d}`,
  },
} satisfies Record<Lang, unknown>

type Role = { title: string; company: string; period: string; extra: string; bullets: string[]; stack: string }
type ProjectItem = { name: string; description: string; stack: string; url: string | null }
type Line = { lead: string; rest: string }
export type Section =
  | { kind: 'text'; id: 'summary'; title: string; text: string }
  | { kind: 'roles'; id: 'experience'; title: string; roles: Role[] }
  | { kind: 'projects'; id: 'projects'; title: string; items: ProjectItem[] }
  | { kind: 'lines'; id: 'education' | 'certifications' | 'technologies' | 'languages'; title: string; lines: Line[] }

export type ResumeModel = {
  meta: { title: string; author: string; subject: string; keywords: string }
  header: { name: string; headline: string; contact: { text: string; url?: string }[] }
  sections: Section[]
}

export type ResumeInput = {
  profile: Profile
  config: RawResumeConfig
  /** The short texts of content/experience-summaries.json, already in `lang`. */
  summaries: ExperienceSummary[]
  lang: Lang
  now: Date
}

const SEP = ' · '
const pick = (v: Loc | undefined, lang: Lang): string => (v === undefined ? '' : typeof v === 'string' ? v : v[lang])
/** Text that may go in the PDF: cleaned, or empty while it holds a TODO. */
const ready = (s: string): string => (hasTodo(s) ? '' : cleanText(s, 600).replace(/\s*\n+\s*/g, ' '))
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
const shortUrl = (u: string) => u.replace(/^https:\/\/(www\.)?/, '').replace(/\/+$/, '')

/** Splits text into sentences, dropping fragments and anything with a TODO. */
function sentences(text: string): string[] {
  return cleanText(text, 4000)
    .replace(/\s*\n+\s*/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20 && s.length <= 320 && !hasTodo(s) && /[.!?]$/.test(s))
}

// "React, C# .NET 9, Python, PHP, Redis e Azure." closes the written summaries: it is a stack, not a bullet.
const STACK_SENTENCE = /^[^,.]{1,30}(?:, [^,]{1,30})+ (?:e|and) [^,]{1,30}\.$/

/** LinkedIn description without the "Technologies used" tail, list items and "Key Achievements:" labels. */
function linkedinSentences(description: string): string[] {
  const body = cleanText(description, 4000).split(/\n\s*(?:Tecnologias|Technologies|Ferramentas|Tools)[^\n]*:/i)[0] ?? ''
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !/^[-•*]/.test(l) && !/^(key achievements?|principais conquistas|conquistas?)\s*:?$/i.test(l))
    .map((l) => l.replace(/^[^.:]{3,50}:\s+(?=\S)/, ''))
  return sentences(lines.join('\n'))
}

function fallbackBullets(e: Experience, summaries: ExperienceSummary[]): { bullets: string[]; stack: string } {
  const summary = summaryFor(summaries, { company: e.company, start: e.start })
  if (summary) {
    const all = sentences(summary)
    const stack = all.filter((s) => STACK_SENTENCE.test(s))
    const bullets = all.filter((s) => !STACK_SENTENCE.test(s))
    if (bullets.length) return { bullets: bullets.slice(0, 4), stack: stack[0]?.replace(/ (e|and) /, ', ').replace(/\.$/, '') ?? '' }
  }
  return { bullets: linkedinSentences(e.description).slice(0, 3), stack: '' }
}

function roles(c: RawResumeConfig, p: Profile, summaries: ExperienceSummary[], lang: Lang): Role[] {
  return p.experience.map((e) => {
    const o = c.experience.find((x) => norm(x.company) === norm(e.company) && x.start === startKey(e.start))
    let bullets: string[]
    let stack: string
    if (o) {
      bullets = o.bullets
        .map((b) => {
          if (typeof b === 'object' && 'text' in b) return ready(pick(b.text, lang)) || ready(pick(b.fallback, lang))
          return ready(pick(b, lang))
        })
        .filter(Boolean)
      stack = o.stack.map(ready).filter(Boolean).join(', ')
    } else {
      ;({ bullets, stack } = fallbackBullets(e, summaries))
      if (!stack) stack = e.skills.map(ready).filter(Boolean).join(', ')
    }
    const type = ready(e.employmentType)
    return {
      title: ready(pick(o?.title, lang)) || ready(e.title),
      company: ready(e.company),
      period: formatResumeRange(e.start, e.end, e.current, lang),
      extra: /full.?time|tempo integral|integral/i.test(type) ? '' : type,
      bullets,
      stack,
    }
  })
}

const HIGH_SCHOOL = /high school|ensino m[eé]dio|secund[aá]rio/i

function education(c: RawResumeConfig, p: Profile, lang: Lang, now: Date): Line[] {
  const L = LABELS[lang]
  return p.education.flatMap((e) => {
    const o = c.education.find((x) => norm(e.school).includes(norm(x.school)))
    if (o?.hidden || HIGH_SCHOOL.test(`${e.degree} ${e.field}`)) return []
    const degree = ready(pick(o?.degree, lang)) || [e.degree, e.field].map(ready).filter(Boolean).join(', ')
    let status = ready(pick(o?.status, lang))
    if (!status && e.end) status = isPast(e.end, now) ? L.completed(formatResumeMonth(e.end, lang)) : L.expected(formatResumeMonth(e.end, lang))
    if (!status) status = formatResumeRange(e.start, e.end, false, lang)
    const school = o?.name ?? ready(e.school)
    return [{ lead: degree || school, rest: [degree ? school : '', status].filter(Boolean).join(SEP) }]
  })
}

function certifications(c: RawResumeConfig, p: Profile, lang: Lang): Line[] {
  return c.certifications.featured.flatMap((name) => {
    const cert = p.certifications.find((x) => norm(x.name) === norm(name))
    if (!cert) return []
    const date = parseIssued(cert.issued)
    return [{ lead: ready(cert.name), rest: [ready(cert.issuer), date ? formatResumeMonth(date, lang) : ready(cert.issued)].filter(Boolean).join(SEP) }]
  })
}

export function buildResume({ profile: p, config: c, summaries, lang, now }: ResumeInput): ResumeModel {
  const L = LABELS[lang]
  const headline = ready(pick(c.headline, lang))
  const name = ready(p.name)

  const contact: ResumeModel['header']['contact'] = []
  const add = (text: string, url?: string) => {
    if (text && !hasTodo(text) && !(url && hasTodo(url))) contact.push(url ? { text, url } : { text })
  }
  add(ready(pick(c.contact.location, lang)))
  add(ready(c.contact.phone))
  add(ready(c.contact.email), hasTodo(c.contact.email) ? undefined : `mailto:${c.contact.email}`)
  for (const u of [c.contact.linkedin, c.contact.github, c.contact.portfolio]) if (!hasTodo(u)) add(shortUrl(u), u)
  add(ready(pick(c.contact.availability, lang)))

  const sections: Section[] = []

  const summary = sentences(pick(c.summary, lang).replace(/\{years\}/g, String(yearsSince(c.careerStart, now)))).join(' ')
  if (summary) sections.push({ kind: 'text', id: 'summary', title: L.summary, text: summary })

  const exp = roles(c, p, summaries, lang)
  if (exp.length) sections.push({ kind: 'roles', id: 'experience', title: L.experience, roles: exp })

  const projects = c.projects.flatMap((x) => {
    const n = ready(pick(x.name, lang))
    const d = ready(pick(x.description, lang))
    if (!n || !d) return []
    return [{ name: n, description: d, stack: x.stack.map(ready).filter(Boolean).join(', '), url: x.url && !hasTodo(x.url) ? x.url : null }]
  })
  if (projects.length) sections.push({ kind: 'projects', id: 'projects', title: L.projects, items: projects })

  const edu = education(c, p, lang, now)
  if (edu.length) sections.push({ kind: 'lines', id: 'education', title: L.education, lines: edu })

  const certs = certifications(c, p, lang)
  if (certs.length) sections.push({ kind: 'lines', id: 'certifications', title: L.certifications, lines: certs })

  const tech = c.technologies.flatMap((t) => {
    const items = t.items.map((i) => ready(pick(i, lang))).filter(Boolean)
    return items.length ? [{ lead: ready(pick(t.label, lang)), rest: items.join(', ') }] : []
  })
  if (tech.length) sections.push({ kind: 'lines', id: 'technologies', title: L.technologies, lines: tech })

  const langs = c.languages.length
    ? c.languages.map((l) => ({ lead: ready(pick(l.name, lang)), rest: ready(pick(l.level, lang)) })).filter((l) => l.lead && l.rest)
    : p.languages.map((l) => ({ lead: ready(l.name), rest: ready(l.proficiency) })).filter((l) => l.lead)
  if (langs.length) sections.push({ kind: 'lines', id: 'languages', title: L.languages, lines: langs })

  return {
    meta: {
      title: `${name} \u2013 ${L.resume}`,
      author: name,
      subject: [`${L.subject} ${name}`, headline].filter(Boolean).join(': '),
      keywords: c.keywords.map(ready).filter(Boolean).join(', '),
    },
    header: { name, headline, contact },
    sections,
  }
}

/** Every visible string of the model, for checks. */
export function modelText(m: ResumeModel): string {
  const out: string[] = []
  const walk = (v: unknown) => {
    if (typeof v === 'string') out.push(v)
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(m)
  return out.join('\n')
}
