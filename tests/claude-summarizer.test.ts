import Anthropic from '@anthropic-ai/sdk'
import { describe, expect, it, vi } from 'vitest'
import { createClaudeGenerator, MODEL } from '../src/lib/resume/claude'
import type { SummaryRequest } from '../src/lib/resume/autosummary'

const req: SummaryRequest = {
  about: null,
  examples: [],
  experiences: [
    { id: 'e0', company: 'Nova', title: 'Dev', employmentType: 'Full-time', period: '2026-11 até hoje', current: true, description: 'Faço APIs.', skills: [] },
  ],
}
const answer = { about: null, experiences: [{ id: 'e0', pt: 'Faço APIs.', en: 'I build APIs.' }] }

function fakeClient(result: unknown) {
  const parse = vi.fn(async (_params: Record<string, any>) => result)
  return { client: { beta: { messages: { parse } } } as unknown as Anthropic, parse }
}

describe('createClaudeGenerator', () => {
  it('asks Claude Opus 5.5 for structured output with server side fallback', async () => {
    const { client, parse } = fakeClient({ stop_reason: 'end_turn', parsed_output: answer })
    await expect(createClaudeGenerator(client)(req)).resolves.toEqual(answer)
    expect(MODEL).toBe('claude-opus-5-5')
    const params = parse.mock.calls[0]![0]
    expect(params.model).toBe('claude-opus-5-5')
    expect(params.fallbacks).toBe('default')
    expect(params.betas).toContain('server-side-fallback-2026-07-01')
    expect(params.output_config.format.type).toBe('json_schema')
    expect(params.output_config.effort).toBeDefined()
    expect(params.system).toBeTruthy()
    expect(JSON.stringify(params.messages)).toContain('Faço APIs.')
  })

  it('fails when Claude declines', async () => {
    const { client } = fakeClient({ stop_reason: 'refusal', parsed_output: null, stop_details: { category: 'cyber' } })
    await expect(createClaudeGenerator(client)(req)).rejects.toThrow(/recusou/i)
  })

  it('fails when the answer was cut or could not be parsed', async () => {
    await expect(createClaudeGenerator(fakeClient({ stop_reason: 'max_tokens', parsed_output: null }).client)(req)).rejects.toThrow()
    await expect(createClaudeGenerator(fakeClient({ stop_reason: 'end_turn', parsed_output: null }).client)(req)).rejects.toThrow()
  })

  it('never puts the API key or the response body in the error', async () => {
    const secret = 'sk-ant-api03-SEGREDO'
    const parse = vi.fn(async () => {
      throw new Anthropic.AuthenticationError(401, { error: { message: `invalid x-api-key ${secret}` } }, `401 invalid ${secret}`, new Headers())
    })
    const client = { beta: { messages: { parse } } } as unknown as Anthropic
    const err = await createClaudeGenerator(client)(req).catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toMatch(/401/)
    expect((err as Error).message).not.toContain(secret)
  })

  it('reports network failures without details', async () => {
    const parse = vi.fn(async () => {
      throw new Anthropic.APIConnectionError({ message: 'socket hang up at 10.0.0.1' })
    })
    const client = { beta: { messages: { parse } } } as unknown as Anthropic
    await expect(createClaudeGenerator(client)(req)).rejects.toThrow(/conex/i)
  })
})
