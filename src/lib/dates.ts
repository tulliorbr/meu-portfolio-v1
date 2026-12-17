import type { Lang } from './i18n'

export type YearMonth = { year: number; month: number | null }

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, fev: 2, mar: 3, apr: 4, abr: 4, may: 5, mai: 5, jun: 6,
  jul: 7, aug: 8, ago: 8, sep: 9, set: 9, oct: 10, out: 10, nov: 11, dec: 12, dez: 12,
}
const NAMES: Record<Lang, string[]> = {
  pt: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
const WORDS: Record<Lang, { to: string; now: string }> = {
  pt: { to: 'a', now: 'até hoje' },
  en: { to: 'to', now: 'present' },
}
const PRESENT = /^(present|presente|o momento|atual|atualmente|hoje|now|current)$/i

function month(v: unknown): number | null {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 12) return v
  if (typeof v !== 'string') return null
  const key = v.trim().toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').slice(0, 3)
  return MONTHS[key] ?? null
}

function year(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v) : v
  return typeof n === 'number' && Number.isInteger(n) && n >= 1900 && n <= 2100 ? n : null
}

export function parseLinkedinDate(raw: unknown): YearMonth | 'present' | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  const text = typeof r.text === 'string' ? r.text.trim() : ''
  if (PRESENT.test(text)) return 'present'
  let y = year(r.year)
  let m = month(r.month)
  if (y === null && text) {
    const match = /(?:([A-Za-zçÇ.]+)\s+(?:de\s+)?)?(\d{4})/.exec(text)
    if (match) {
      y = year(match[2])
      m = m ?? month(match[1])
    }
  }
  return y === null ? null : { year: y, month: m }
}

/** "Aug 2026", "set de 2023" or "2019", as LinkedIn writes dates in plain text. */
export function parseMonthYear(text: string): YearMonth | null {
  const match = /^\s*(?:([A-Za-zçÇ.]+)\s+(?:de\s+)?)?(\d{4})\s*$/.exec(text)
  if (!match) return null
  const y = year(match[2])
  if (y === null) return null
  const m = match[1] ? month(match[1]) : null
  if (match[1] && m === null) return null
  return { year: y, month: m }
}

export function formatMonth(d: YearMonth, lang: Lang): string {
  return fmt(d, lang)
}

function fmt(d: YearMonth, lang: Lang): string {
  return d.month ? `${NAMES[lang][d.month - 1]} ${d.year}` : String(d.year)
}

export function formatPeriod(start: YearMonth | null, end: YearMonth | null, current: boolean, lang: Lang = 'pt'): string {
  const w = WORDS[lang]
  if (current) return start ? `${fmt(start, lang)} ${lang === 'en' ? 'to ' : ''}${w.now}` : w.now
  if (start && end) {
    const a = fmt(start, lang)
    const b = fmt(end, lang)
    return a === b ? a : `${a} ${w.to} ${b}`
  }
  return start ? fmt(start, lang) : end ? fmt(end, lang) : ''
}

/** Month and year of the last LinkedIn sync, as "12/2026", in Brazil time. */
export function formatSyncMonth(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: '2-digit', year: 'numeric' }).formatToParts(d)
  const get = (type: string) => parts.find((p) => p.type === type)?.value
  return `${get('month')}/${get('year')}`
}

const RESUME_NOW: Record<Lang, string> = { pt: 'atual', en: 'present' }

/** Resume style month: "ago/2022" in Portuguese, "Aug 2022" in English. */
export function formatResumeMonth(d: YearMonth, lang: Lang): string {
  if (!d.month) return String(d.year)
  return lang === 'pt' ? `${NAMES.pt[d.month - 1]}/${d.year}` : `${NAMES.en[d.month - 1]} ${d.year}`
}

/** "set/2025 \u2013 atual", "jul/2022 \u2013 ago/2023": one format for every date range of the resume. */
export function formatResumeRange(start: YearMonth | null, end: YearMonth | null, current: boolean, lang: Lang): string {
  const a = start ? formatResumeMonth(start, lang) : ''
  const b = current ? RESUME_NOW[lang] : end ? formatResumeMonth(end, lang) : ''
  if (!a || !b) return a || b
  return a === b ? a : `${a} \u2013 ${b}`
}

/** Whole years from a "YYYY-MM" month to now. */
export function yearsSince(start: string, now: Date): number {
  const [y, m] = start.split('-').map(Number) as [number, number]
  const months = (now.getUTCFullYear() - y) * 12 + (now.getUTCMonth() + 1 - m)
  return Math.max(0, Math.floor(months / 12))
}

/** True when the month is already over at `now`. A year without month ends in December. */
export function isPast(d: YearMonth, now: Date): boolean {
  const y = now.getUTCFullYear()
  const m = now.getUTCMonth() + 1
  return d.year < y || (d.year === y && (d.month ?? 12) < m)
}
