// content/resume.json: the hand curated layer of the resume PDF. It wins over LinkedIn:
// headline, contact, summary, bullets per role, projects, technologies, languages,
// education display and featured certifications. LinkedIn stays the source of the roles
// themselves (titles, dates, companies), so a new job still shows up on its own.
//
// Missing facts are written as "{{TODO: ...}}". Text with a pending TODO never reaches the
// PDF (a bullet uses its fallback, if it has one) and `npm run resume` lists every TODO.
import { z } from 'zod'
import resumeJson from '../../../content/resume.json'
import { httpsUrl, loc, noDash } from '../schema'

const TODO = /\{\{[^}]*\}\}/
export const hasTodo = (s: string): boolean => TODO.test(s)

const todo = z.string().max(200).refine(hasTodo, { message: 'use {{TODO: ...}} enquanto o valor não existe' })
const orTodo = <T extends z.ZodType>(t: T) => z.union([t, todo])

const Bullet = z.union([loc(300), z.object({ text: loc(300), fallback: loc(300).optional() }).strict()])

const ResumeConfigSchema = z
  .object({
    headline: loc(140),
    showPhoto: z.boolean().default(true),
    /** Start of the first developer role, for the years of experience in the summary. */
    careerStart: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    contact: z
      .object({
        location: loc(80),
        phone: orTodo(z.string().regex(/^\+?[\d ()-]{8,25}$/, 'telefone só com dígitos, espaços, parênteses e hífen')),
        email: orTodo(z.string().email().max(120)),
        linkedin: orTodo(httpsUrl),
        github: orTodo(httpsUrl),
        portfolio: orTodo(httpsUrl),
        availability: loc(60),
      })
      .strict(),
    /** "{years}" becomes the years since careerStart. */
    summary: loc(500),
    keywords: z.array(noDash(40)).max(30).default([]),
    experience: z
      .array(
        z
          .object({
            company: noDash(120),
            start: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/),
            title: loc(120).optional(),
            bullets: z.array(Bullet).min(1).max(4),
            stack: z.array(noDash(200)).max(12).default([]),
          })
          .strict(),
      )
      .max(30),
    projects: z
      .array(
        z
          .object({
            name: loc(200),
            description: loc(240),
            stack: z.array(noDash(200)).max(10).default([]),
            url: orTodo(httpsUrl).optional(),
          })
          .strict(),
      )
      .max(6)
      .default([]),
    technologies: z
      .array(z.object({ label: loc(40), items: z.array(loc(40)).min(1).max(10) }).strict())
      .max(6),
    languages: z.array(z.object({ name: loc(40), level: loc(200) }).strict()).max(6).default([]),
    /** Matched by a piece of the LinkedIn school name. */
    education: z
      .array(
        z
          .object({
            school: noDash(120),
            name: noDash(120).optional(),
            degree: loc(160).optional(),
            status: loc(80).optional(),
            hidden: z.boolean().optional(),
          })
          .strict(),
      )
      .max(20)
      .default([]),
    certifications: z.object({ featured: z.array(noDash(200)).max(3) }).strict(),
  })
  .strict()

export type RawResumeConfig = z.infer<typeof ResumeConfigSchema>

export function parseResumeConfig(raw: unknown): RawResumeConfig {
  return ResumeConfigSchema.parse(raw)
}

/** Every string still holding a placeholder, with where it lives, for the build warning. */
export function findTodos(value: unknown, path = ''): { path: string; text: string }[] {
  if (typeof value === 'string') return hasTodo(value) ? [{ path, text: value }] : []
  if (Array.isArray(value)) return value.flatMap((v, i) => findTodos(v, `${path}[${i}]`))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => findTodos(v, path ? `${path}.${k}` : k))
  return []
}

export function loadResumeConfig(): RawResumeConfig {
  return parseResumeConfig(resumeJson)
}

/** Languages of the resume, for the site too: one source for both. Entries with a TODO stay out. */
export function resumeLanguages(c: RawResumeConfig, lang: 'pt' | 'en'): { name: string; proficiency: string }[] {
  const pick = (v: string | { pt: string; en: string }) => (typeof v === 'string' ? v : v[lang])
  return c.languages
    .map((l) => ({ name: pick(l.name), proficiency: pick(l.level) }))
    .filter((l) => l.name && l.proficiency && !hasTodo(l.name) && !hasTodo(l.proficiency))
}
