// Builds the resume PDFs from data/linkedin.json + content/resume.json (the curated layer):
// public/curriculo.pdf and public/curriculo-sem-foto.pdf (pt), public/resume.pdf and
// public/resume-no-photo.pdf (en). Runs before every dev/build.
// Text with a pending {{TODO}} stays out of the PDF and is listed here as a warning.
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { loadRawContent, localizeContent } from '../src/lib/content'
import { loadProfile } from '../src/lib/profile'
import { findTodos, loadResumeConfig } from '../src/lib/resume/config'
import { buildResume } from '../src/lib/resume/model'
import { countPages, renderResumePdf } from '../src/lib/resume/pdf'
import { translateProfile } from '../src/lib/translate'
import { UI } from '../src/i18n/ui'
import { LANGS } from '../src/lib/i18n'

const root = join(import.meta.dirname, '..')
const profile = loadProfile()
const raw = loadRawContent()
const config = loadResumeConfig()
const photoPath = profile.photo ? join(root, 'public', profile.photo.file) : null
const photo = photoPath && existsSync(photoPath) ? await readFile(photoPath) : null
const NO_PHOTO = { pt: '-sem-foto.pdf', en: '-no-photo.pdf' } as const

for (const lang of LANGS) {
  const model = buildResume({ profile: translateProfile(profile, raw.pairs, lang), config, summaries: localizeContent(raw, lang).summaries, lang, now: new Date() })
  const files = [
    { name: UI[lang].resumeFile, photo: config.showPhoto ? photo : null },
    { name: UI[lang].resumeFile.replace(/\.pdf$/, NO_PHOTO[lang]), photo: null },
  ]
  for (const f of files) {
    const pdf = await renderResumePdf(model, { photo: f.photo })
    await writeFile(join(root, 'public', f.name), pdf)
    const pages = countPages(pdf)
    console.log(`${f.name} gerado (${(pdf.length / 1024).toFixed(0)} KB, ${pages} página${pages > 1 ? 's' : ''}).`)
    if (pages > 1) console.warn(`  Aviso: ${f.name} passou de 1 página. Corte texto em content/resume.json.`)
  }
}

const todos = findTodos(config)
if (todos.length) {
  console.warn(`\n${todos.length} TODO(s) pendente(s) em content/resume.json. Esses textos ficam fora do PDF até serem preenchidos:`)
  for (const t of todos) console.warn(`  - ${t.path}: ${t.text}`)
}
