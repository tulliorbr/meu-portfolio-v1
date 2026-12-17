import { safeHttpsUrl } from '../lib/url'

type Child = Node | string | null | undefined | false
type Attrs = Record<string, string | number | boolean | undefined>

/** Builds elements with text nodes only. Untrusted strings can never become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Child | Child[])[]) {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (/^on/i.test(k)) throw new Error('Atributos de evento não são permitidos')
    if (k === 'href' || k === 'src') throw new Error('Use link() para URLs')
    if (k === 'style') throw new Error('Use el.style: atributos style são bloqueados pela CSP')
    if (v === undefined || v === false) continue
    el.setAttribute(k, v === true ? '' : String(v))
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue
    el.append(typeof c === 'string' ? document.createTextNode(c) : c)
  }
  return el
}

/** External https link opened in a new tab, or null when the URL is not safe. */
export function link(url: unknown, ...children: (Child | Child[])[]): HTMLAnchorElement | null {
  const href = safeHttpsUrl(url)
  if (!href) return null
  const a = h('a', { target: '_blank', rel: 'noopener noreferrer' }, ...children)
  a.setAttribute('href', href)
  return a
}

/** Link to a file served by this same site (relative path only). */
export function localLink(path: string, attrs: Attrs, ...children: (Child | Child[])[]): HTMLAnchorElement {
  if (!/^(\.?\/)?[\w./-]+$/.test(path) || path.includes('..') || path.startsWith('//')) throw new Error('Caminho local inválido')
  const a = h('a', attrs, ...children)
  a.setAttribute('href', path)
  return a
}

/** Image served by this same site, e.g. the synced profile photo. */
export function localImage(path: string, alt: string, attrs: Attrs = {}): HTMLImageElement {
  if (!/^\.\/(?:[\w-]+\/)?[\w-]+\.(jpe?g|png|svg|webp)(\?v=[a-f0-9]+)?$/.test(path)) throw new Error('Imagem local inválida')
  const img = h('img', { alt, loading: 'lazy', decoding: 'async', ...attrs })
  img.setAttribute('src', path)
  return img
}

/** Text with LinkedIn's **bold** as <strong>. Every piece stays a text node. */
function inline(text: string): (Node | string)[] {
  return text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? h('strong', {}, part) : part)).filter((p) => p !== '')
}

/** Turns multi line text into paragraphs and bullet lists. */
export function richText(text: string, className: string): HTMLElement {
  const wrap = h('div', { class: className })
  let list: HTMLUListElement | null = null
  for (const line of text.split('\n')) {
    const bullet = /^\s*[•*·▪●-]\s+(.*)$/.exec(line)
    if (bullet) {
      list ??= wrap.appendChild(h('ul'))
      list.append(h('li', {}, inline(bullet[1]!)))
      continue
    }
    list = null
    if (line.trim()) wrap.append(h('p', {}, inline(line)))
  }
  return wrap
}
