// Node 18+. Reads a private CSV locally. No network or package dependencies.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const columns = 'case_id,category,run,client,source,result,first_frame_seconds,video,audio,english,playback_mode,failure_stage,notes'.split(',')

function parseCsv(text) {
  const rows = []
  let row = [], field = '', quoted = false, closed = false
  const input = text.replace(/^\uFEFF/, '') + '\n'
  for (let i = 0; i < input.length; i++) {
    const c = input[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (input[i+1] === '"') { field += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (c === ',' || c === '\n' || c === '\r') {
      row.push(field.trim())
      field = ''
      closed = false
      if (c !== ',') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else if (closed) throw Error('Unexpected character after a quoted CSV field')
    else if (c === '"' && field === '') quoted = true
    else if (c === '"') throw Error('Unexpected quote in CSV')
    else field += c
  }
  if (quoted) throw Error('Unclosed CSV quote')
  return rows
}

export const score = (text, baseline) => {
  const rows = parseCsv(text)
  if (rows.shift()?.join(',') !== columns.join(',')) throw Error('Use the TRIALS.csv header and column order')
  const sources = new Map()
  for (const [i, row] of rows.entries()) {
    function invalid(msg) { throw Error('Record ' + (i+2) + ' — ' + msg) }
    if (row.length !== columns.length) invalid('Expected ' + columns.length + ' fields')
    const [id, , run, client, source, outcome, seconds, , , , , failure] = row
    if (!id || !run || !client || !source) invalid('Missing case_id, run, client or source')
    baseline ??= source
    const key = JSON.stringify([id, run, client])
    if (!sources.has(source)) sources.set(source, new Map())
    const data = sources.get(source)
    if (data.has(key)) invalid('Duplicate case, run, client and source')
    const result = outcome.toLowerCase()
    if (!['pass','fail',''].includes(result)) invalid('Expected pass, fail or blank')
    if (result === 'pass' && failure) invalid('Pass with a failure stage')
    if (seconds && (!Number.isFinite(Number(seconds)) || Number(seconds) <= 0)) invalid('Use positive seconds with a decimal point')
    data.set(key, { result, time: seconds ? Number(seconds) : null, failure: failure || 'unspecified' })
  }
  const reference = sources.get(baseline)
  if (!reference) throw Error('Baseline not found. Supply a source name as the second argument.')
  const summary = [], failures = []
  for (const [source, data] of sources) {
    let tested = 0, passed = 0, paired = 0, gains = 0, losses = 0
    const times = [], stages = new Map()
    for (const [key, entry] of data) {
      if (!entry.result) continue
      tested++
      const pass = entry.result === 'pass'
      if (pass) {
        passed++
        if (entry.time !== null) times.push(entry.time)
      } else stages.set(entry.failure, (stages.get(entry.failure) || 0) + 1)
      const other = reference.get(key)?.result
      if (other && source !== baseline) {
        paired++
        if (pass && other === 'fail') gains++
        if (!pass && other === 'pass') losses++
      }
    }
    times.sort((a,b) => a-b)
    summary.push({ source, tested, pending: data.size-tested, passed,
      success: tested ? (passed*100/tested).toFixed(1)+'%' : '—',
      timedPasses: times.length, p95seconds: times[Math.ceil(times.length*0.95)-1] ?? '—',
      paired, gains: paired ? gains : '—', losses: paired ? losses : '—' })
    for (const [stage, count] of stages) failures.push({ source, stage, count })
  }
  return { summary, failures }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const defaultFile = existsSync('TRIALS.csv') ? 'TRIALS.csv' : 'TRIALS.example.csv'
    const [file = defaultFile, baseline] = process.argv.slice(2)
    const { summary, failures } = score(readFileSync(file, 'utf8'), baseline)
    const referenceName = baseline ?? summary[0].source
    console.log('Paired gains and losses against ' + referenceName + ' (same case, run and client)')
    console.table(summary)
    if (failures.length) console.table(failures)
    if (summary.some(r => r.timedPasses < 20)) console.log('Fewer than 20 timed passes for at least one source. Treat tail latency as preliminary.')
  } catch (err) {
    console.error(err.message)
    process.exitCode = 1
  }
}
