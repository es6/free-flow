import { expect, test } from '@playwright/test'
import { planSchema } from '../src/playbackPlan'

const plan = {
  primary: '/fixture/primary.mp4',
  backup: '/fixture/backup.mp4',
  englishCaptions: '/umbra.en.vtt',
}

test('the preview plan is accepted', () => {
  expect(planSchema.safeParse(plan).success).toBe(true)
})

for (const [flaw, invalid] of [
  ['repeats a source', { ...plan, backup: plan.primary }],
  ['escapes the fixture directory', { ...plan, backup: '/fixture/../other.mp4' }],
  ['points video off-site', { ...plan, primary: 'https://example.invalid/wrong.mp4' }],
  ['points captions off-site', { ...plan, englishCaptions: '//example.invalid/umbra.en.vtt' }],
] as const) {
  test(`a plan that ${flaw} is rejected`, () => {
    expect(planSchema.safeParse(invalid).success).toBe(false)
  })
}
