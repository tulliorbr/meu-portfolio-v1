// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { richText } from '../src/ui/dom'

describe('richText', () => {
  it('turns **bold** from LinkedIn into <strong>, in paragraphs and list items', () => {
    const el = richText('**Key Achievements:**\n\n**Cost Reduction:** Eliminated contractors.\n- **Front-end:** Vue 3', 'role-desc')
    const ps = el.querySelectorAll('p')
    expect(ps[0]!.innerHTML).toBe('<strong>Key Achievements:</strong>')
    expect(ps[1]!.innerHTML).toBe('<strong>Cost Reduction:</strong> Eliminated contractors.')
    expect(el.querySelector('li')!.innerHTML).toBe('<strong>Front-end:</strong> Vue 3')
    expect(el.textContent).not.toContain('*')
  })

  it('keeps plain text and lone asterisks as they are', () => {
    const el = richText('Nota 5* no app\n* item', 'x')
    expect(el.querySelector('p')!.textContent).toBe('Nota 5* no app')
    expect(el.querySelector('li')!.textContent).toBe('item')
    expect(el.querySelector('strong')).toBeNull()
  })

  it('never turns the bold text into markup (security)', () => {
    const el = richText('**<img src=x onerror=alert(1)>** e <script>alert(2)</script>', 'x')
    expect(el.querySelector('img, script')).toBeNull()
    expect(el.querySelector('strong')!.textContent).toBe('<img src=x onerror=alert(1)>')
    expect(el.textContent).toContain('<script>alert(2)</script>')
  })
})
