// Run with Node. One profile, one episode, one active playback session at a time.
import assert from 'node:assert/strict'

// The phone's write passed an earlier check before the TV took over.
// On the TV the viewer then watched to 120 seconds and rewound to 30.
const phone = { session: 1, seq: 8, seconds: 180 }
const start = { session: 2, seq: 0, seconds: 0 }
const watch = { session: 2, seq: 1, seconds: 120 }
const rewind = { session: 2, seq: 2, seconds: 30 }
const requests = { phone, watch, rewind }

// Each TV request must read before writing. Requests may arrive out of order.
function* schedules(pending, prefix = []) {
  if (pending.length === 0) yield prefix
  for (const event of pending) {
    const [action, key] = event.split(' ')
    if (action === 'write' && pending.includes('read ' + key)) continue
    yield* schedules(pending.filter(e => e !== event), [...prefix, event])
  }
}

const eligible = (row, incoming) =>
  row.session === incoming.session && row.seq < incoming.seq

function check(schedule, accept) {
  let row = start
  const approved = new Set(['phone'])
  const delivered = new Set()
  for (const [index, event] of schedule.entries()) {
    const [action, key] = event.split(' ')
    const incoming = requests[key]
    if (action === 'read') {
      if (eligible(row, incoming)) approved.add(key)
      continue
    }
    if (accept(row, incoming, approved.has(key))) row = incoming
    delivered.add(key)

    // Independent specification for this story. The phone may never regain control.
    // Once the rewind arrives, no delayed older message may move the viewer forward.
    let expected = start
    if (delivered.has('watch')) expected = watch
    if (delivered.has('rewind')) expected = rewind
    if (row !== expected) {
      return { steps: schedule.slice(0, index + 1), expected, actual: row }
    }
  }
}

const orders = [...schedules(['read watch', 'read rewind', 'write watch', 'write rewind', 'write phone'])]
assert.equal(orders.length, 30) // 5! divided by two independent read-before-write constraints

const policies = {
  'furthest position within session': (row, incoming) =>
    row.session === incoming.session && row.seconds < incoming.seconds,
  'check then write separately': (_row, _incoming, approved) => approved,
  'session checked at write, sequence only at read': (row, incoming, approved) =>
    row.session === incoming.session && approved,
  'atomic sequence check only': (row, incoming) => row.seq < incoming.seq,
  'atomic session and sequence check': eligible
}

for (const [name, accept] of Object.entries(policies)) {
  const failures = orders.map(order => check(order, accept)).filter(Boolean)
  console.log(name, failures.length, 'of', orders.length, 'schedules violated the rule')
  if (failures.length) console.log('  Example:', failures[0])
  if (accept === eligible) assert.deepEqual(failures, [])
  else assert.ok(failures.length > 0, 'The model should catch each deliberately broken policy')
}
