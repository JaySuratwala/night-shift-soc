#!/usr/bin/env node
/**
 * Hash the plaintext answer key (tools/.answer-key.json, produced by
 * generate-datasets.mjs) into game/src/generated/answers.json.
 *
 * It walks every JSON file under content/, finds each question that references
 * an answer key ({ "answer": "s2.attacker_ip", "mode": "ip" }), and hashes the
 * real value with the same normalization the game uses. Fails loudly if a
 * question references a key the generator doesn't produce.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { answerHash } from '../content/lib/answers.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const keyFile = path.join(ROOT, 'tools', '.answer-key.json')
if (!fs.existsSync(keyFile)) {
  console.error('Missing tools/.answer-key.json - run: node tools/generate-datasets.mjs')
  process.exit(1)
}
const key = JSON.parse(fs.readFileSync(keyFile, 'utf8'))

const refs = new Map() // answerKey -> mode
function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    if (f.isDirectory()) walk(p)
    else if (f.name.endsWith('.json')) visit(JSON.parse(fs.readFileSync(p, 'utf8')), p)
  }
}
function visit(node, file) {
  if (Array.isArray(node)) return node.forEach((n) => visit(n, file))
  if (node && typeof node === 'object') {
    if (typeof node.answer === 'string' && !Array.isArray(node.options)) {
      const mode = node.mode || 'text'
      if (refs.has(node.answer) && refs.get(node.answer) !== mode) {
        throw new Error(`${file}: answer ${node.answer} used with two modes (${refs.get(node.answer)} / ${mode})`)
      }
      refs.set(node.answer, mode)
    }
    Object.values(node).forEach((n) => visit(n, file))
  }
}
walk(path.join(ROOT, 'content'))

const out = {}
const missing = []
for (const [k, mode] of [...refs].sort()) {
  if (!(k in key)) {
    missing.push(k)
    continue
  }
  out[k] = await answerHash(k, key[k], mode)
}
if (missing.length) {
  console.error('Content references unknown answer keys:', missing.join(', '))
  process.exit(1)
}
const dest = path.join(ROOT, 'game', 'src', 'generated', 'answers.json')
fs.mkdirSync(path.dirname(dest), { recursive: true })
fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n')
console.log(`hashed ${Object.keys(out).length} answers -> ${path.relative(ROOT, dest)}`)
