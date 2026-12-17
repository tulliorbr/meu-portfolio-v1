// Draws the resume model (model.ts) as an ATS friendly PDF: one column, real text only,
// no tables or icons, standard section titles and an embedded font (Inter, OFL), so it
// renders the same everywhere and its text extracts in reading order.
import PDFDocument from 'pdfkit'
import { createRequire } from 'node:module'
import type { ResumeModel, Section } from './model'

const require = createRequire(import.meta.url)
const FONT = (w: number) => require.resolve(`@fontsource/inter/files/inter-latin-${w}-normal.woff`)

const INK = '#16131f'
const SOFT = '#3f3a4a'
const ACCENT = '#9a5f22'
const RULE = '#e1d8c9'
const M = 54
const SIZE = 10
const GAP = 0.6

// Characters the embedded Inter subset can draw; anything else (emoji, CJK) is dropped.
const DRAWABLE = /[\n\u0020-\u007e\u00a0-\u00ff\u0152\u0153\u2013\u2014\u2018-\u201e\u2022\u2026\u20ac]/u
function fontSafe(s: string): string {
  let out = ''
  for (const ch of s.normalize('NFC')) if (DRAWABLE.test(ch)) out += ch
  // No trim: the spaces around a fragment drawn with `continued` are part of the line.
  return out.replace(/ {2,}/g, ' ')
}

export function countPages(pdf: Buffer): number {
  return pdf.toString('latin1').match(/\/Type \/Page\b(?!s)/g)?.length ?? 0
}

export function renderResumePdf(m: ResumeModel, opts: { photo?: Uint8Array | null; compress?: boolean } = {}): Promise<Buffer> {
  const t = fontSafe
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: M, bottom: M, left: M, right: M },
    compress: opts.compress ?? true,
    displayTitle: true,
    lang: m.meta.title.endsWith('Resume') ? 'en-US' : 'pt-BR',
    info: { Title: t(m.meta.title), Author: t(m.meta.author), Subject: t(m.meta.subject), Keywords: t(m.meta.keywords) },
  })
  doc.registerFont('regular', FONT(400))
  doc.registerFont('semibold', FONT(600))
  doc.registerFont('bold', FONT(700))

  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const done = new Promise<Buffer>((res, rej) => {
    doc.on('end', () => res(Buffer.concat(chunks)))
    doc.on('error', rej)
  })

  const W = doc.page.width - M * 2
  const bottom = () => doc.page.height - M
  const ensure = (space: number) => {
    if (doc.y > bottom() - space) doc.addPage()
  }
  const style = (font: string, color = SOFT, size = SIZE) => doc.font(font).fontSize(size).fillColor(color)
  /** "Lead" in bold followed by the rest in regular, on one flowing line. */
  const leadLine = (lead: string, rest: string, x = M, w = W) => {
    if (!rest) return style('semibold', INK).text(t(lead), x, doc.y, { width: w, lineGap: GAP })
    style('semibold', INK).text(t(lead), x, doc.y, { width: w, lineGap: GAP, continued: true })
    return style('regular').text(t(rest), { lineGap: GAP })
  }

  // Header
  const top = doc.y
  const hasPhoto = !!opts.photo?.length
  const PHOTO = 66
  const textW = hasPhoto ? W - PHOTO - 16 : W
  style('bold', INK, 20).text(t(m.header.name), M, top, { width: textW })
  if (m.header.headline) style('semibold', SOFT, 11.5).text(t(m.header.headline), M, doc.y + 1, { width: textW })
  doc.moveDown(0.3)
  // Contact items wrap as whole items, never in the middle, and each link covers its own text.
  style('regular', SOFT)
  const dot = ' · '
  const lines: { text: string; url?: string }[][] = [[]]
  let used = 0
  for (const c of m.header.contact) {
    const w = doc.widthOfString(t(c.text))
    const extra = lines.at(-1)!.length ? doc.widthOfString(dot) : 0
    if (used && used + extra + w > textW) {
      lines.push([])
      used = 0
    }
    used += (lines.at(-1)!.length ? doc.widthOfString(dot) : 0) + w
    lines.at(-1)!.push(c)
  }
  for (const line of lines.filter((l) => l.length)) {
    const y = doc.y
    style('regular', SOFT).text(t(line.map((c) => c.text).join(dot)), M, y, { width: textW, lineGap: GAP })
    let x = M
    for (const c of line) {
      const w = doc.widthOfString(t(c.text))
      if (c.url) doc.link(x, y, w, doc.currentLineHeight(), c.url)
      x += w + doc.widthOfString(dot)
    }
  }
  if (hasPhoto) {
    try {
      doc.save().circle(M + W - PHOTO / 2, top + PHOTO / 2, PHOTO / 2).clip()
      doc.image(Buffer.from(opts.photo!), M + W - PHOTO, top, { width: PHOTO, height: PHOTO })
      doc.restore()
    } catch {
      doc.restore()
    }
    doc.y = Math.max(doc.y, top + PHOTO)
  }

  const heading = (title: string) => {
    // Room for the title, its rule and the first line, so a title never ends a page alone.
    ensure(36)
    doc.moveDown(0.4)
    style('bold', ACCENT, 11.5).text(t(title), M, doc.y, { width: W })
    const y = doc.y + 1.5
    doc.moveTo(M, y).lineTo(M + W, y).lineWidth(0.6).strokeColor(RULE).stroke()
    doc.y = y + 5
  }
  const bullet = (text: string) => {
    const y = doc.y
    style('regular').text('•', M + 2, y, { width: 10, lineBreak: false })
    style('regular').text(t(text), M + 13, y, { width: W - 13, lineGap: GAP })
  }

  const draw: { [K in Section['kind']]: (s: Extract<Section, { kind: K }>) => void } = {
    text: (s) => style('regular').text(t(s.text), M, doc.y, { width: W, lineGap: GAP }),
    roles: (s) =>
      s.roles.forEach((r, i) => {
        ensure(48)
        if (i) doc.moveDown(0.35)
        style('bold', INK, 10.5).text(t(r.title), M, doc.y, { width: W, lineGap: GAP, continued: true })
        style('semibold', INK, 10.5).text(t(`  ·  ${r.company}`), { continued: true })
        style('regular', SOFT).text(t(`  ·  ${[r.period, r.extra].filter(Boolean).join(' · ')}`))
        doc.y += 1.5
        r.bullets.forEach(bullet)
        if (r.stack) leadLine('Stack: ', r.stack, M + 13, W - 13)
      }),
    projects: (s) =>
      s.items.forEach((p, i) => {
        ensure(30)
        if (i) doc.moveDown(0.3)
        leadLine(`${p.name}: `, p.description)
        const meta = [p.stack && `Stack: ${p.stack}`, p.url?.replace(/^https:\/\/(www\.)?/, '').replace(/\/+$/, '')].filter(Boolean).join(' · ')
        if (meta) style('regular').text(t(meta), M, doc.y, { width: W, lineGap: GAP, link: p.url ?? null })
      }),
    lines: (s) => {
      if (s.id === 'languages')
        return void style('regular').text(t(s.lines.map((l) => (l.rest ? `${l.lead} (${l.rest})` : l.lead)).join(' · ')), M, doc.y, { width: W })
      const sep = s.id === 'technologies' ? ': ' : ' · '
      s.lines.forEach((l) => leadLine(l.rest ? `${l.lead}${sep}` : l.lead, l.rest))
    },
  }

  for (const s of m.sections) {
    heading(s.title)
    ;(draw[s.kind] as (x: Section) => void)(s)
  }

  doc.end()
  return done
}
