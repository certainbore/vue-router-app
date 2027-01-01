import { describe, expect, it } from 'vitest'
import { DEFAULT_MAX_CACHED_VIEWS } from '../src'

describe('navigation defaults', () => {
  it('defaults to 50 cached views', () => {
    expect(DEFAULT_MAX_CACHED_VIEWS).toBe(50)
  })
})
