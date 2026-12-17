import { z } from 'zod'
import { hasDash } from './text'
import { safeHttpsUrl } from './url'

const text = (max: number) => z.string().max(max)
export const noDash = (max: number) =>
  z.string().max(max).refine((s) => !hasDash(s), { message: 'Não use travessões no conteúdo' })
export const httpsUrl = z.string().refine((u) => safeHttpsUrl(u) !== null, { message: 'URL precisa ser https válida' })
const slug = z.string().regex(/^[a-z0-9][a-z0-9.+#]*(?:-[a-z0-9.+#]+)*$/, 'id inválido').max(40)

const YearMonthSchema = z.object({
  year: z.number().int().min(1900).max(2100),
  month: z.number().int().min(1).max(12).nullable(),
})

const ExperienceSchema = z.object({
  title: text(200),
  company: text(200),
  companyUrl: httpsUrl.nullable(),
  location: text(200),
  employmentType: text(80),
  start: YearMonthSchema.nullable(),
  end: YearMonthSchema.nullable(),
  current: z.boolean(),
  description: text(4000),
  skills: z.array(text(80)).max(50),
})

const EducationSchema = z.object({
  school: text(200),
  schoolUrl: httpsUrl.nullable(),
  degree: text(200),
  field: text(200),
  start: YearMonthSchema.nullable(),
  end: YearMonthSchema.nullable(),
  description: text(2000),
})

export const ProfileSchema = z.object({
  name: z.string().min(1).max(120),
  headline: text(300),
  about: text(4000),
  location: text(200),
  linkedinUrl: httpsUrl,
  photo: z.object({ file: z.string().regex(/^profile\.(jpg|png)$/), hash: z.string().regex(/^[a-f0-9]{12}$/) }).nullable(),
  experience: z.array(ExperienceSchema).max(60),
  education: z.array(EducationSchema).max(30),
  certifications: z
    .array(z.object({ name: text(200), issuer: text(200), issued: text(60), url: httpsUrl.nullable() }))
    .max(60),
  languages: z.array(z.object({ name: text(80), proficiency: text(120) })).max(20),
  skills: z.array(text(80)).max(100),
  syncedAt: z.string().datetime().nullable(),
})

// Manual copy can be one string for every language or { pt, en }.
export const loc = (max: number) => z.union([noDash(max), z.object({ pt: noDash(max), en: noDash(max) })])

const PetSchema = z.object({
  name: noDash(30),
  breed: loc(60),
  photo: z.string().regex(/^[\w-]+\.(jpe?g|png)$/, 'foto precisa ser um arquivo .jpg, .jpeg ou .png em public/').nullable(),
  bio: loc(600),
  facts: z.array(z.object({ label: loc(40), value: loc(160) })).max(8),
})

export const SiteSchema = z.object({
  phrase: loc(140),
  phraseHighlight: loc(60),
  intro: loc(400),
  email: z.string().email().max(120).nullable(),
  linkedinUrl: httpsUrl,
  links: z.array(z.object({ label: loc(40), url: httpsUrl })).max(10),
  pet: PetSchema,
})

const TechnologySchema = z.object({
  id: slug,
  name: loc(40),
  group: loc(40),
  links: z.array(slug).max(20),
  note: loc(160).optional(),
})
export const TechnologiesFileSchema = z.object({ technologies: z.array(TechnologySchema).max(120) })

const ProjectSchema = z.object({
  name: loc(80),
  year: z.number().int().min(1990).max(2100).optional(),
  summary: loc(240),
  description: loc(1500).optional(),
  links: z.array(z.object({ label: loc(40), url: httpsUrl })).max(6).default([]),
  // Screenshots live in public/projects/.
  images: z
    .array(z.object({ file: z.string().regex(/^projects\/[\w-]+\.(jpe?g|png|webp)$/, 'imagem precisa estar em public/projects/'), alt: loc(160) }))
    .max(12)
    .default([]),
  technologies: z.array(slug).max(30),
})
export const ProjectsFileSchema = z.object({ projects: z.array(ProjectSchema).max(40) })

// Short texts for the resume PDF, written by Claude from the LinkedIn data (npm run summarize)
// or by hand. `source` fingerprints the LinkedIn text a summary came from; `locked` keeps it as is.
const sourceHash = z.string().regex(/^[a-f0-9]{12}$/)
export const ExperienceSummariesSchema = z
  .object({
    /** The "About" of the PDF: the LinkedIn about is never copied there. */
    about: z
      .object({ summary: z.object({ pt: noDash(500), en: noDash(500) }).strict(), source: sourceHash.optional(), locked: z.boolean().optional() })
      .strict(),
    summaries: z
      .array(
        z
          .object({
            company: noDash(120),
            start: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/),
            summary: z.object({ pt: noDash(400), en: noDash(400) }).strict(),
            source: sourceHash.optional(),
            locked: z.boolean().optional(),
          })
          .strict(),
      )
      .max(60),
  })
  .strict()
export type SummaryFile = z.infer<typeof ExperienceSummariesSchema>

export const LinkedinI18nSchema = z.object({
  pairs: z.array(z.object({ pt: noDash(4000), en: noDash(4000) })).max(600),
  keep: z.array(noDash(300)).max(400).default([]),
})

export type Experience = z.infer<typeof ExperienceSchema>
export type Education = z.infer<typeof EducationSchema>
export type Profile = z.infer<typeof ProfileSchema>
export type RawSite = z.infer<typeof SiteSchema>
export type RawTechnology = z.infer<typeof TechnologySchema>
export type RawProject = z.infer<typeof ProjectSchema>

// What the renderers see: every Localized field already resolved to one language.
type Resolve<T> = T extends string | { pt: string; en: string }
  ? string
  : T extends (infer U)[]
    ? Resolve<U>[]
    : T extends object
      ? { [K in keyof T]: Resolve<T[K]> }
      : T
export type Site = Resolve<RawSite>
export type Pet = Site['pet']
export type Technology = Resolve<RawTechnology>
export type Project = Resolve<RawProject>
