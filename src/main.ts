import '@fontsource-variable/fraunces/soft.css'
import '@fontsource-variable/fraunces/soft-italic.css'
import '@fontsource-variable/manrope/index.css'
import '@fontsource/jetbrains-mono/400.css'
import './styles.css'
import { loadRawContent, localizeContent } from './lib/content'
import { loadProfile } from './lib/profile'
import { detectLang, type Lang } from './lib/i18n'
import { formatSyncMonth } from './lib/dates'
import { translateProfile } from './lib/translate'
import { loadResumeConfig, resumeLanguages } from './lib/resume/config'
import { UI, type UIStrings } from './i18n/ui'
import { h } from './ui/dom'
import { recolorCertifications, recolorTechList, renderAbout, renderEducation, renderExperience, renderProjects, renderResume, renderTechList } from './ui/sections'
import { renderPetDialog } from './ui/pet'
import { mountMenu, renderMenu } from './ui/menu'
import { mountThemePicker, renderThemePicker } from './ui/theme'
import { isTheme, pickTheme, type ThemeId } from './lib/theme'
import { renderContact } from './ui/contact'
import { mountCursor } from './ui/fx/cursor'
import { mountPaws } from './ui/fx/paws'
import { mountReveal, mountScrollFx } from './ui/fx/reveal'
import { burst, mountMagnetic } from './ui/fx/magnetic'
import { mountNeural, type NeuralController } from './ui/neural/neural'
import { mountTechSearch, renderTechInfo } from './ui/tech-search'
import type { Mascot } from './ui/three/mascot'
import { track } from './lib/analytics'
import { mountAnalytics } from './ui/analytics'
import { mountConsent } from './ui/consent'
import { mountLightbox } from './ui/lightbox'

const baseProfile = loadProfile()
const resumeConfig = loadResumeConfig()
const raw = loadRawContent()
const petName = raw.site.pet.name
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
/** The neural network of the current render, so search can drive it. */
let neural: NeuralController | null = null
// Phones and tablets: no hover, so copy and defaults change.
const touch = matchMedia('(hover: none), (pointer: coarse)').matches
const narrow = matchMedia('(max-width: 760px)').matches
const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!

// ---- Language ---------------------------------------------------------------
const storage = {
  get: () => {
    try {
      return localStorage.getItem('lang')
    } catch {
      return null
    }
  },
  set: (v: Lang) => {
    try {
      localStorage.setItem('lang', v)
    } catch {
      /* private mode: the choice just will not persist */
    }
  },
}
const savedView = (() => {
  try {
    return localStorage.getItem('techView')
  } catch {
    return null
  }
})()
// The list is easier to read on a small screen; the network stays one tap away.
let techView: 'net' | 'list' = savedView === 'list' || savedView === 'net' ? savedView : narrow ? 'list' : 'net'
let lang = detectLang({ param: new URLSearchParams(location.search).get('lang'), stored: storage.get(), browser: navigator.languages })
let t: UIStrings = UI[lang]
// The boot script already painted the saved theme; this keeps the picker in step with it.
let theme: ThemeId = (() => {
  const set = document.documentElement.dataset.theme
  if (isTheme(set)) return set
  return pickTheme({ stored: null, prefersLight: false })
})()
let dog: Mascot | null = null

// ---- Static bits that never change with the language ---------------------------
$('[data-name]').textContent = baseProfile.name
mountCursor()
mountPaws()
mountAnalytics(document)
const refreshScroll = mountScrollFx()

// ---- Render everything that speaks ---------------------------------------------
const flow = $('[data-flow]')
const nav = $('[data-nav]')
const foot = $('[data-footer]')
const langBtn = $<HTMLButtonElement>('[data-lang]')
let cleanups: (() => void)[] = []
let petDialog: HTMLDialogElement | null = null
let consent: ReturnType<typeof mountConsent> | null = null
let stopLightbox: (() => void) | null = null

function renderPhrase(phrase: string, highlight: string) {
  const el = $('[data-phrase]')
  el.replaceChildren()
  el.setAttribute('aria-label', phrase)
  phrase.split(' ').forEach((word, i) => {
    const clean = word.replace(/[.,!?;:]/g, '').toLowerCase()
    const inner = h(clean === highlight.toLowerCase() ? 'em' : 'span', { class: 'w-in' }, word)
    const w = h('span', { class: 'w', 'aria-hidden': 'true' }, inner)
    w.style.setProperty('--i', String(i))
    el.append(w, ' ')
  })
}

function render() {
  cleanups.forEach((fn) => fn())
  cleanups = []
  t = UI[lang]
  const { site, technologies, projects } = localizeContent(raw, lang)
  const translated = translateProfile(baseProfile, raw.pairs, lang)
  // Languages come from content/resume.json, the same list as the PDF; LinkedIn only fills in when it is empty.
  const languages = resumeLanguages(resumeConfig, lang)
  const profile = languages.length ? { ...translated, languages } : translated
  const firstName = profile.name.split(' ')[0] ?? profile.name

  document.documentElement.lang = t.htmlLang
  document.title = t.docTitle(profile.name)
  document.querySelector('meta[name="description"]')?.setAttribute('content', t.docDescription(profile.name))
  $('.skip').textContent = t.skip
  nav.setAttribute('aria-label', t.navAria)
  $('[data-by]').textContent = t.by
  $('[data-dog]').setAttribute('aria-label', t.dogAria(petName))
  $('[data-dog-hint]').textContent = touch ? t.dogHintTouch(petName) : t.dogHint(petName)
  $('.scroll-cue').setAttribute('aria-label', t.scrollCue)
  langBtn.setAttribute('aria-label', t.langSwitch)
  langBtn.dataset.current = lang

  // Hero
  $('[data-headline]').textContent = profile.headline || t.greeting(firstName)
  $('[data-intro]').textContent = site.intro
  renderPhrase(site.phrase, site.phraseHighlight)

  // Sections
  const pdfName = `${t.resumePrefix}-${profile.name.normalize('NFD').replace(/[^\w\s]/g, '').trim().replace(/\s+/g, '-')}.pdf`
  const info = renderTechInfo(t)
  const search = mountTechSearch(technologies, projects, t, {
    onQuery: (_q, found) => filterTechs(found),
    onPick: (i) => {
      track('tech_pick', { tech: technologies[i]?.name ?? '' })
      focusTech(i)
    },
  })
  const techSection = technologies.length
    ? h(
        'section',
        { id: 'tecnologias', class: 'block neural', 'aria-labelledby': 'tecnologias-title', 'data-view': techView },
        h(
          'header',
          { class: 'block-head', 'data-reveal': '' },
          h('span', { class: 'block-index', 'aria-hidden': 'true' }, '04'),
          h('h2', { id: 'tecnologias-title', 'data-scramble': '' }, t.techTitle),
          h('p', { class: 'block-kicker' }, t.techKicker),
          h(
            'div',
            { class: 'view-switch', role: 'group', 'aria-label': t.techViewAria },
            h('button', { type: 'button', 'data-view-btn': 'net', 'aria-pressed': String(techView === 'net') }, h('span', { 'aria-hidden': 'true' }, '✺ '), t.techViewNet),
            h('button', { type: 'button', 'data-view-btn': 'list', 'aria-pressed': String(techView === 'list') }, h('span', { 'aria-hidden': 'true' }, '☰ '), t.techViewList),
          ),
        ),
        h('div', { class: 'tech-tools', 'data-reveal': '' }, search, info.button),
        info.panel,
        h('div', { class: 'neural-stage', 'data-neural': '' }),
        renderTechList(technologies, projects, t),
      )
    : null
  const sections = [
    renderAbout(profile, t),
    renderExperience(profile, t),
    renderEducation(profile, t),
    techSection,
    renderProjects(projects, technologies, t),
    renderResume(profile, { href: `./${t.resumeFile}`, filename: pdfName }, t),
  ].filter((s): s is HTMLElement => !!s)
  flow.replaceChildren(...sections)
  $('.scroll-cue').setAttribute('href', `#${sections[0]?.id ?? 'curriculo'}`)

  const labels: Record<string, string> = {
    sobre: t.aboutTitle, trajetoria: t.journeyTitle, formacao: t.studyTitle,
    tecnologias: t.techTitle, projetos: t.projectsTitle, curriculo: t.resumeIndexTitle,
  }
  nav.replaceChildren(
    ...sections.map((s) => {
      const a = h('a', { class: 'nav-link' }, labels[s.id] ?? s.id)
      a.setAttribute('href', `#${s.id}`)
      return a
    }),
  )
  document.getElementById('mnav')?.remove()
  const menu = document.body.appendChild(renderMenu(sections.map((s) => ({ id: s.id, label: labels[s.id] ?? s.id })), t))
  cleanups.push(mountMenu($<HTMLButtonElement>('[data-menu]'), menu, t))

  // Colors: the panel speaks the current language, so it is rebuilt with the rest.
  document.getElementById('theme-panel')?.remove()
  const themePanel = document.body.appendChild(renderThemePicker(t, theme))
  cleanups.push(
    mountThemePicker($<HTMLButtonElement>('[data-theme-btn]'), themePanel, t, {
      onChange: (id) => {
        theme = id
        track('theme_change', { theme: id })
        neural?.recolor()
        recolorTechList(flow)
        recolorCertifications(flow)
      },
    }),
  )

  // Footer
  const syncMonth = formatSyncMonth(profile.syncedAt)
  const synced = syncMonth ? t.footSynced(syncMonth) : t.footSyncedAuto
  foot.replaceChildren(
    renderContact(site, t),
    h(
      'p',
      { class: 'foot-small' },
      `${synced} ${t.footMade(petName)} `,
      h('button', { class: 'foot-pet', type: 'button', 'data-pet-open': '', 'aria-label': t.footPet(petName), 'data-cursor': '?' }, '🐾'),
    ),
    h('p', { class: 'foot-small' }, h('button', { class: 'foot-consent', type: 'button', 'data-consent-open': '' }, t.consentPrefs)),
  )

  // Cookie notice in the current language; it only shows until the visitor chooses.
  // Project screenshots open large, with strings in the current language.
  stopLightbox?.()
  stopLightbox = mountLightbox(flow, t)

  consent?.destroy()
  consent = mountConsent(t)
  foot.querySelector('[data-consent-open]')?.addEventListener('click', () => consent?.open())

  // Froid's secret file
  petDialog?.remove()
  petDialog = document.body.appendChild(renderPetDialog(site.pet, t))

  // Effects bound to the new nodes
  cleanups.push(mountReveal(flow, reducedMotion))
  mountMagnetic(flow)
  mountMagnetic(foot)
  const neuralRoot = flow.querySelector<HTMLElement>('[data-neural]')
  neural = neuralRoot
    ? mountNeural(neuralRoot, technologies, projects, {
        reducedMotion,
        t: { ...t, techHint: touch ? t.techHintTouch : t.techHint },
        onProject: openProject,
      })
    : null
  if (neural) cleanups.push(neural.destroy)
  refreshScroll()
}
render()

langBtn.addEventListener('click', () => {
  lang = lang === 'pt' ? 'en' : 'pt'
  storage.set(lang)
  track('language_change', { lang })
  const url = new URL(location.href)
  url.searchParams.set('lang', lang)
  history.replaceState(null, '', url)
  render()
  const r = langBtn.getBoundingClientRect()
  burst(r.left + r.width / 2 + scrollX, r.bottom + scrollY, lang === 'pt' ? ['🇧🇷', '✨'] : ['🇺🇸', '✨'], 6)
})

// Technologies: switch between the neural network and the plain list.
flow.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLButtonElement>('[data-view-btn]')
  if (!btn) return
  techView = btn.dataset.viewBtn === 'list' ? 'list' : 'net'
  try {
    localStorage.setItem('techView', techView)
  } catch {
    /* private mode */
  }
  const section = btn.closest<HTMLElement>('#tecnologias')!
  section.dataset.view = techView
  section.querySelectorAll('[data-view-btn]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)))
  // List items start hidden until revealed; reveal them right away when the list opens.
  section.querySelectorAll('.tech-list [data-reveal]').forEach((el) => el.classList.add('in'))
  refreshScroll()
})

// ---- Technologies: search and navigation ----------------------------------------------
const scrollBehavior = (): ScrollBehavior => (reducedMotion ? 'auto' : 'smooth')

/** Search results: the network dims the rest, the list hides it. null shows everything. */
function filterTechs(found: number[] | null) {
  neural?.highlight(found)
  const keep = found ? new Set(found) : null
  flow.querySelectorAll<HTMLElement>('.tech-list li[data-i]').forEach((li) => {
    li.hidden = keep !== null && !keep.has(Number(li.dataset.i))
  })
  flow.querySelectorAll<HTMLElement>('.tech-group').forEach((g) => {
    g.hidden = !g.querySelector('li[data-i]:not([hidden])')
  })
  flow.querySelectorAll('.tech-list [data-reveal]').forEach((el) => el.classList.add('in'))
}

/** Bring a technology into view in whichever view is open. */
function focusTech(i: number) {
  if (techView === 'net' && neural) {
    neural.select(i)
    flow.querySelector('.neural-canvas')?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
    return
  }
  const li = flow.querySelector<HTMLElement>(`.tech-list li[data-i="${i}"]`)
  if (!li) return
  if (li.hidden) filterTechs(null)
  li.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
  li.focus({ preventScroll: true })
  li.classList.remove('flash')
  void li.offsetWidth // restart the highlight animation
  li.classList.add('flash')
}

/** Open a project drawer and scroll to it. */
function openProject(index: number) {
  const btn = flow.querySelectorAll<HTMLButtonElement>('#projetos .project-toggle')[index]
  if (!btn) return
  if (btn.getAttribute('aria-expanded') !== 'true') btn.click()
  btn.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
  btn.focus({ preventScroll: true })
}

// Names inside the list descriptions lead to other technologies and projects.
flow.addEventListener('click', (e) => {
  const target = e.target as Element
  if (!target.closest('.tech-list')) return
  const tech = target.closest<HTMLElement>('[data-goto-tech]')
  const proj = target.closest<HTMLElement>('[data-open-project]')
  if (tech) {
    const i = [...flow.querySelectorAll<HTMLElement>('.tech-list li[data-tech-id]')].find((li) => li.dataset.techId === tech.dataset.gotoTech)
    if (i) focusTech(Number(i.dataset.i))
  } else if (proj) openProject(Number(proj.dataset.openProject))
})

// Projects open and close like drawers.
flow.addEventListener('click', (e) => {
  const btn = (e.target as Element).closest<HTMLButtonElement>('.project-toggle')
  if (!btn) return
  const open = btn.getAttribute('aria-expanded') !== 'true'
  btn.setAttribute('aria-expanded', String(open))
  const item = btn.closest('.project')
  item?.classList.toggle('open', open)
  item?.querySelector('.project-detail')?.toggleAttribute('inert', !open)
})

// ---- Easter egg: Froid's secret file ------------------------------------------------
function openPet(via: 'button' | 'double_click' | 'typed_name') {
  if (!petDialog || petDialog.open) return
  track('froid_secret_open', { via })
  petDialog.showModal()
  dog?.trigger({ type: 'pet' })
  burst(innerWidth / 2 + scrollX, innerHeight * 0.4 + scrollY, ['💛', '🐾', '🦴'], 14)
}
document.addEventListener('click', (e) => {
  const target = e.target as Element
  if (target.closest('[data-pet-open]')) return openPet('button')
  // Close with the × or by clicking the blurred backdrop around the content.
  if (petDialog?.open && (target.closest('[data-close]') || target === petDialog)) petDialog.close()
})

// ---- Mascot -------------------------------------------------------------------------
const bubble = $('[data-bubble]')
let bubbleTimer = 0
const say = (text: string, ms = 1600) => {
  bubble.textContent = text
  bubble.classList.add('show')
  clearTimeout(bubbleTimer)
  bubbleTimer = window.setTimeout(() => bubble.classList.remove('show'), ms)
}

const dogCanvas = $<HTMLCanvasElement>('[data-dog]')
const dogPoint = () => {
  const r = dogCanvas.getBoundingClientRect()
  return [r.left + r.width / 2 + scrollX, r.top + r.height * 0.32 + scrollY] as const
}
dogCanvas.addEventListener('dblclick', () => openPet('double_click'))

import('./ui/three/mascot')
  .then(({ createMascot }) => {
    dog = createMascot(dogCanvas, { reducedMotion })
    dog.onPet(() => track('froid_pet'))
    dog.onMood((m) => {
      // "curious" fires on every hover, too often to be worth counting.
      if (m !== 'curious') track('froid_mood', { mood: m })
      const [x, y] = dogPoint()
      if (m === 'happy') {
        burst(x, y, ['💛', '🤍', '💛'], 7)
        say(t.moodHappy[Math.floor(Math.random() * t.moodHappy.length)]!)
      }
      if (m === 'zoomies') {
        burst(x, y, ['✨', '💨', '⭐'], 12)
        say(t.moodZoomies, 2000)
      }
      if (m === 'curious') say('?', 900)
      if (m === 'sleepy') say(t.moodSleepy, 4000)
      dogCanvas.dataset.mood = m
    })
    document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('.download')) dog?.trigger({ type: 'pet' })
    })
  })
  .catch(() => document.documentElement.classList.add('no-webgl'))

// Secret words: "auau" or "woof" for zoomies, his name for the secret file.
let typed = ''
addEventListener('keydown', (e) => {
  if (e.key.length !== 1) return
  typed = (typed + e.key.toLowerCase()).slice(-20)
  if (typed.endsWith(petName.toLowerCase())) {
    typed = ''
    openPet('typed_name')
  } else if (typed.endsWith('auau') || typed.endsWith('woof')) {
    typed = ''
    track('froid_zoomies', { via: 'typed_word' })
    dog?.trigger({ type: 'zoomies' })
  }
})

document.addEventListener('click', (e) => {
  if (!(e.target as Element).closest('.download')) return
  const ev = e as MouseEvent
  burst(ev.pageX, ev.pageY, ['🦴', '📄', '🦴'], 9)
})

// Tiny touches.
console.log(`%c${t.console(petName)}`, 'font: 600 14px sans-serif; color: #e3a857')
