import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {endpointPanel} from '../wwwroot/endpoint.mjs'

class Element {
 constructor(tag = 'div') { this.tag = tag; this.children = []; this._text = ''; this.value = ''; this.hidden = false }
 append(...items) { this.children.push(...items) }
 replaceChildren(...items) { this.children = [...items] }
 setAttribute() {}
 click() {}
 querySelectorAll() { return [] }
 set textContent(value) { this._text = String(value ?? '') }
 get textContent() { return this._text + this.children.map(item => item.textContent ?? '').join('') }
}

globalThis.document = {createElement: tag => new Element(tag), createTextNode: text => ({textContent: text})}
globalThis.window = {confirm: () => false, prompt: () => null}

async function render(panel) {
 globalThis.fetch = async () => new Response(JSON.stringify(panel), {status: 200, headers: {'Content-Type': 'application/json'}})
 const root = new Element('root')
 const errors = []
 endpointPanel(root, {language: 'en', report: error => errors.push(error), signal: new AbortController().signal})
 await new Promise(resolve => setTimeout(resolve, 10))
 assert.deepEqual(errors, [])
 return root.textContent
}

assert.match(await render({devices: [], policies: [], history: []}), /No registered devices/)
const source = await readFile(new URL('../Endpoint.cs', import.meta.url), 'utf8')
const policies = [...source.matchAll(/new\("([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)"/g)]
 .map(([, id, category, label, type]) => ({id, category, label, type, minApi: 23, destructive: type === 'destructive'}))
assert.equal(policies.length, 81)
assert.match(await render({
 devices: [{id: 'device-fixture', online: true, seen: 1, inventory: {name: 'Fixture', owner: true, admin: true,
  screenCaptureDisabled: false, capabilities: policies.map(policy => policy.id), observed: {}, users: [], policies: {}},
  policies: {}, commands: []}], policies, history: []
}), /Fixture/)
console.log(`PASS Endpoint panel renders empty and populated inventories with ${policies.length} policy definitions`)
