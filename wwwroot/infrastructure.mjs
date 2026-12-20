import {endpointPanel} from './endpoint.mjs?v=endpoint-panel-20261220-2'
const polish = {
 Chat: 'Czat', 'Log out': 'Wyloguj', Enable: 'Włącz', Disable: 'Wyłącz',
 Modules: 'Moduły', 'Operation failed': 'Operacja nie powiodła się'
}
const text = (value, language) => language === 'pl' ? polish[value] ?? value : value

function node(parent, tag, content = '', className = '') {
 const item = document.createElement(tag)
 item.textContent = content
 item.className = className
 parent.append(item)
 return item
}

function tools(language, report) {
 const t = value => text(value, language)
 const perform = (fn, control) => async event => {
  event?.preventDefault()
  if(control?.disabled) return
  if(control) control.disabled = true
  try { await fn() }
  catch(e) { if(e.name !== 'AbortError') report(t(e.ui ?? 'Operation failed')) }
  finally { if(control) control.disabled = false }
 }
 const button = (parent, label, fn, className = '', raw = false) => {
  const b = node(parent, 'button', raw ? label : t(label), className)
  b.type = 'button'
  b.onclick = perform(fn, b)
  return b
 }
 return {t, button, perform, report:message=>report(t(message))}
}

export function moduleControls(parent, endpoint, language, change) {
 const {t, button} = tools(language, message => window.alert(message))
 const card = node(parent, 'section', '', 'card')
 node(card, 'h3', 'Endpoint')
 button(card, endpoint.enabled ? 'Disable' : 'Enable', () => change(!endpoint.enabled))
}
export function infrastructureShell({language, logout, report}) {
 const host = document.querySelector('#infrastructure')
 const chat = document.querySelector('main')
 const header = document.querySelector('header')
 const nav = node(header, 'nav')
 nav.id = 'infra-tabs'
 nav.hidden = true
 header.insertBefore(nav, document.querySelector('#status'))
 let selected = 'chat', flags = {}, active, stop, signedIn = false, previousLanguage
 function renderNav() {
  const ui = tools(language(), report)
  nav.hidden = !signedIn || !flags.endpoint
  nav.setAttribute('aria-label', ui.t('Modules'))
  nav.replaceChildren()
  for(const [id, label] of [['chat','Chat'],['endpoint','Endpoint']]) {
   if(id !== 'chat' && !flags[id]) continue
   const tab = ui.button(nav, label, () => open(id), id === selected ? 'selected' : '')
   if(id === selected) tab.setAttribute('aria-current','page')
  }
  if(selected !== 'chat') ui.button(nav,'Log out',logout)
 }
 function open(id, force = false) {
  if(id === selected && !force) return
  active?.abort()
  stop?.()
  stop = undefined
  selected = id
  renderNav()
  host.replaceChildren()
  host.hidden = id === 'chat'
  chat.hidden = id !== 'chat'
  if(id === 'chat') return
  active = new AbortController()
  const signal = active.signal
  const ui = tools(language(), message=>{if(!signal.aborted) report(message)})
  const container = node(host,'div','','card')
  if(id === 'endpoint') endpointPanel(container, {language:language(), report:ui.report, signal})
  else { active.abort(); selected='chat'; renderNav(); host.replaceChildren(); host.hidden=true; chat.hidden=false }
 }
 return {
  ready(){signedIn=true;renderNav()},
  update(value){
   const next=value || {}
   const changed=next.endpoint!==flags.endpoint || previousLanguage!==language()
   const translationChanged=previousLanguage!==language()
   previousLanguage=language()
   flags=next
   if(selected!=='chat' && !flags[selected]) open('chat')
   else if(selected!=='chat' && translationChanged) open(selected,true)
   else if(changed) renderNav()
  }
 }
}
