import {generate,unlock,fp,seal,open,sealFile,openFile} from './keys.mjs'
import {infrastructureShell, moduleControls} from './infrastructure.mjs?v=endpoint-panel-20261220-2'
const $=q=>document.querySelector(q),area=$('article')
let language='en'
const words=[
['Local','Lokalnie'],['Choose your .tsmkey file to open your conversations.','Wybierz swój plik .tsmkey, aby otworzyć rozmowy.'],['Import key','Importuj klucz'],['Your private key stays on this device.','Klucz prywatny pozostaje na tym urządzeniu.'],['Confirm PIN','Potwierdź PIN'],['New PIN · 6–12 digits','Nowy PIN · 6–12 cyfr'],['Log in','Zaloguj'],['Session expires in 2 minutes.','Sesja wygasa po 2 minutach.'],['Back','Wróć'],['Settings','Ustawienia'],['Admin','Admin'],['Log out','Wyloguj'],['Conversations','Rozmowy'],['Search users','Szukaj użytkownika'],['Operation failed','Operacja nie powiodła się'],['Open on the server computer · ','Otwórz na komputerze serwera · '],['Open the correct address · ','Otwórz właściwy adres · '],['This address does not match WebAuthn. Open the suggested address and sign in again.','Ten adres nie pasuje do WebAuthn. Otwórz wskazany adres i zaloguj się ponownie.'],['Authentication failed.','Uwierzytelnianie nie powiodło się.'],['Set the first PIN locally with tsm.cmd pin','Ustaw pierwszy PIN lokalnie przez tsm.cmd pin'],['Access denied, incorrect key or PIN','Brak dostępu, błędny klucz lub PIN'],['Wait before trying again.','Odczekaj przed ponowną próbą.'],['Operation rejected. Check your data and permissions.','Odrzucono operację. Sprawdź dane i uprawnienia.'],['Invalid file','Nieprawidłowy plik'],['Required key belongs to a different account','Wymagany klucz tego samego konta'],['Connecting…','Łączenie…'],['online','online'],['offline · ','offline · '],['no activity','brak aktywności'],['Start a private conversation','Rozpocznij prywatną rozmowę'],['Start a private conversation with ','Rozpocznij prywatną rozmowę z '],['Private · online ','Prywatne · online '],['Groups','Grupy'],['New group','Nowa grupa'],['Group name','Nazwa grupy'],['Compare the fingerprint with your contact through an independent channel.','Porównaj fingerprint z rozmówcą niezależnym kanałem.'],['Public keys','Klucze publiczne'],['Clear confirmations','Wyczyść potwierdzenia'],['Current PIN','Obecny PIN'],['New PIN · 6–12 digits','Nowy PIN · 6–12 cyfr'],['Change PIN and log out','Zmień PIN i wyloguj'],['Fingerprint mismatch','Niezgodny fingerprint'],['Warning! Key changed · ','Uwaga! Zmiana klucza · '],['Verify key · ','Zweryfikuj klucz · '],['Compare fingerprints through an independent channel before opening the chat.','Porównaj fingerprinty niezależnym kanałem przed otwarciem czatu.'],['I confirm they match','Potwierdzam zgodność'],['Message…','Wiadomość…'],['Send','Wyślij'],['Check the keys','Sprawdź klucze'],['Unable to verify or decrypt this message','Nie można zweryfikować lub odszyfrować wiadomości'],['Encrypted attachment','Zaszyfrowany załącznik'],['sent','wysłano'],['delivered','dostarczono'],['read','odczytano'],['Owner','właściciel'],['member','członek'],['Remove from group','Usuń z grupy'],['Add','Dodaj'],['Rename','Zmień nazwę'],['Delete group?','Usunąć grupę?'],['Leave group','Opuść grupę'],['Leave group? The owner role will pass to the next member.','Opuścić grupę? Właściciel przekazuje rolę kolejnemu członkowi.'],['Temporary PIN (share separately): ','Tymczasowy PIN (przekaż osobno): '],['Username','Nazwa użytkownika'],['Create and download key','Utwórz i pobierz klucz'],[' active accounts · ',' aktywnych kont · '],[' messages · ',' wiadomości · '],[' sessions',' sesji'],['TLS and active sessions','TLS i aktywne sesje'],['TLS until ','TLS do '],[' · Root CA until ',' · Root CA do '],['Download TSM Root CA','Pobierz TSM Root CA'],['Access denied','Brak dostępu'],['Reset PIN','Reset PIN'],['Change role','Zmień rolę'],['Unblock','Odblokuj'],['Block','Blokuj'],['Rotate key','Wymień klucz'],['Revoke','Unieważnij'],['Delete','Usuń'],['New name','Nowa nazwa'],['Old history will become unavailable.','Stara historia stanie się niedostępna.'],['New temporary PIN: ','Nowy tymczasowy PIN: '],['Audit log','Dziennik operacji'],['Register a key or passkey','Zarejestruj klucz lub passkey'],['Confirm sign-in with a key or passkey','Potwierdź logowanie kluczem lub passkey'],['Register','Zarejestruj'],['Confirm','Potwierdź'],['Credentials changed. Sign in again.','Zmieniono poświadczenia. Zaloguj się ponownie.'],['Open TSM at ','Otwórz TSM przez '],['Import your key again and confirm sign-in to change credentials.','Ponownie zaimportuj klucz i potwierdź logowanie, aby zmienić poświadczenia.'],[' · added ',' · dodano '],[' · used ',' · użyto '],['To remove the last key, add another one first. ','Aby usunąć ostatni klucz, najpierw dodaj drugi. '],['Add a key or passkey','Dodaj klucz lub passkey'],['Credential name','Nazwa poświadczenia'],['Uploading','Wysyłanie'],['Downloading','Pobieranie'],['Transfer rejected · ','Transfer odrzucony · '],['Transfer interrupted','Transfer przerwany'],['Attachment limit: ','Limit '],[' MB',' MB'],['Encrypting…','Szyfrowanie…'],['Conversation changed. Try sending again.','Zmieniono rozmowę. Ponów wysyłkę.'],['Encrypted · 100%','Zaszyfrowano · 100%'],['Sent','Wysłano'],['Canceled','Przerwano'],['Check the sender key','Sprawdź klucz nadawcy'],['Verifying…','Weryfikacja…'],['Conversation changed. Download again.','Rozmowa zmieniła się. Pobierz ponownie.'],['Verified','Zweryfikowano'],['LAN, TLS and WebAuthn','LAN, TLS i WebAuthn'],['Intermediate CA until ','Pośredni CA do '],[' · renewal ',' · odnowienie '],['TLS active · ','TLS aktywny · '],['Renew TLS','Odnów TLS'],['DNS (optional)','DNS (opcjonalna)'],['Save configuration','Zapisz konfigurację'],['Saved. Check RP ID, DNS and renew TLS before restarting.','Zapisano. Przed restartem sprawdź RP ID, DNS i odnów TLS.'],['RP ID · ','RP ID · '],[' · changes require restart',' · zmiany wymagają restartu'],['Disable WebAuthn requirement','Wyłącz wymóg WebAuthn'],['Require WebAuthn','Wymagaj WebAuthn'],['Everyone','wszyscy'],['The change will sign out affected accounts. First check access through ','Zmiana wyloguje objęte konta. Sprawdź najpierw dostęp przez '],['Renewal requested. Refresh this panel shortly.','Zlecono odnowienie. Odśwież panel za chwilę.']
,['Language','Język'],['Global Chat','Czat globalny'],['writing…','pisze…'],['Member','członek'],['Administration','Administracja'],['Security Keys & Passkeys','Klucze bezpieczeństwa i passkey'],['required','wymagane'],['＋ File','＋ Plik'],['Download and verify','Pobierz i zweryfikuj'],['DNS (optional)','DNS (opcjonalna)'],['Transfer rejected · ','Transfer odrzucony · '],['Transfer interrupted','Transfer przerwany'],['User','Użytkownik'],['Active','Aktywne'],['Blocked','Zablokowane'],['Revoked','Unieważnione'],['Deleted','Usunięte'],['Account','Konto'],['Added','Dodano'],['Used','Użyto'],['until','do']
]
function tr(value){let s=String(value);for(const [en,pl] of [...words].sort((a,b)=>(language==='pl'?b[0].length-a[0].length:b[1].length-a[1].length))){const from=language==='pl'?en:pl,to=language==='pl'?pl:en;if(from)s=s.replaceAll(from,to)}return s}
function applyLanguage(value){language=value==='pl'?'pl':'en';document.documentElement.lang=language;$('#settings').textContent=tr('Settings');$('#admin').textContent=tr('Admin');$('#exit').textContent=tr('Log out');$('#search').placeholder=tr('Search users');document.querySelector('aside h3').textContent=tr('Conversations');document.title=tr('TSM · T4r4L Secure Messenger')}
try{const r=await fetch('/locale');if(r.ok){const v=await r.json();language=v.language==='pl'?'pl':'en'}}catch{}
document.documentElement.lang=language
document.title=tr(document.title)
const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(walk.nextNode())walk.currentNode.nodeValue=tr(walk.currentNode.nodeValue)
for(const n of document.querySelectorAll('[placeholder],[aria-label],[title]'))for(const a of ['placeholder','aria-label','title'])if(n.hasAttribute(a))n.setAttribute(a,tr(n.getAttribute(a)))
const nativePrompt=window.prompt.bind(window),nativeAlert=window.alert.bind(window),nativeConfirm=window.confirm.bind(window)
window.prompt=(s,v)=>nativePrompt(tr(s),v);window.alert=s=>nativeAlert(tr(s));window.confirm=s=>nativeConfirm(tr(s))
let state,groups=[],stage,typingAt=0,typingTimer,me,priv,users=[],online=[],view='settings',seq=0,timer,conn,identity
function error(e){
 $('#error').textContent=tr(e.message||'Operacja nie powiodła się')
 clearTimeout(timer);timer=setTimeout(()=>$('#error').textContent='',6000)
}
const run=fn=>async()=>{try{await fn()}catch(e){error(e)}}
const infra=infrastructureShell({language:()=>language, logout:()=>$('#exit').click(), report:message=>{
 $('#error').textContent=message
 clearTimeout(timer);timer=setTimeout(()=>$('#error').textContent='',6000)
}})
async function api(op,data={}){
 const r=await fetch('/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(r.status===401)location.reload()
 if(r.status===421){
 const {rpOrigin}=await r.json()
 const box=$('#login')
 box.querySelector('.rp-link')?.remove()
 const a=el('a',rpOrigin.startsWith('https://localhost:')?'Otwórz na komputerze serwera · '+rpOrigin:'Otwórz właściwy adres · '+rpOrigin,box,'primary rp-link')
 a.href=rpOrigin
  throw Error(language==='pl'?'Istniejący klucz FIDO2 wymaga logowania przez wskazany adres.':'Your existing FIDO2 key requires sign-in at the linked address.')
 }
 if(!r.ok&&op==='webauthn')throw Error(language==='pl'?'Nie udało się potwierdzić klucza FIDO2. Użyj adresu logowania wskazanego na ekranie.':'FIDO2 verification failed. Use the sign-in address shown on screen.')
 if(r.status===428)throw Error('Ustaw pierwszy PIN lokalnie przez tsm.cmd pin')
 if(!r.ok)throw Error(r.status===403?'Brak dostępu, błędny klucz lub PIN':r.status===429?'Odczekaj przed ponowną próbą.':'Odrzucono operację. Sprawdź dane i uprawnienia.')
 const body=await r.text();return body?JSON.parse(body):null
}
function el(tag,text,parent,cls,raw=false){
 const n=document.createElement(tag);n.textContent=raw?text:tr(text);if(cls)n.className=cls;parent.append(n);return n
}
function button(parent,text,fn,cls,raw=false){const b=el('button',text,parent,cls,raw);b.onclick=run(fn);return b}
$('#file').onchange=run(async()=>{
 const f=$('#file').files[0];$('#file').value=''
 if(!f||f.size>16384)throw Error('Nieprawidłowy plik')
 const key=JSON.parse(await f.text()),id=key.id
 const {nonce}=await api('challenge',{id})
 const result=await unlock(key,nonce)
 const {ticket,temporary}=await api('login',{id,nonce,signature:result.signature})
 stage={ticket,id,priv:result.priv};$('#login').hidden=true;$('#pin').hidden=false
 $('#next').hidden=!temporary;$('#next').required=temporary;$('#code').focus()
})
$('#back').onclick=()=>{sessionStorage.removeItem('reauth');location.reload()}
 $('#search').oninput=()=>{for(const n of document.querySelectorAll('[data-user]'))n.hidden=!n.dataset.user.includes($('#search').value.toLowerCase())}
$('#pin form').onsubmit=e=>{
 e.preventDefault()
 run(async()=>{
 if(!stage)return
 const {ticket,id,priv:key}=stage;stage=null
 const pin=$('#code').value,next=$('#next').value
 e.target.reset()
 try{
 const purpose=JSON.parse(sessionStorage.getItem('reauth')||'{}')
 sessionStorage.removeItem('reauth')
 if(purpose.id&&purpose.id!==id)throw Error('Wymagany klucz tego samego konta')
 if(!await finishAuth(await api('pin',{...purpose,ticket,id,pin,next}),id))return
 }catch(err){$('#pin form').hidden=false;$('#security').replaceChildren();$('#pin').hidden=true;$('#login').hidden=false;throw err}
 priv=key;identity=id
 await refresh()
 $('#pin').hidden=true;$('main').hidden=false
 infra.ready()
 conn=new signalR.HubConnectionBuilder().withUrl(new URL('/updates',location.origin).href,{transport:signalR.HttpTransportType.WebSockets,skipNegotiation:true}).configureLogging(signalR.LogLevel.None).withAutomaticReconnect({nextRetryDelayInMilliseconds:()=>3000}).build()
 conn.on('typing',({room,uid})=>{
 if(room===view&&$('#typing')){clearTimeout(typingTimer);$('#typing').textContent=(users.find(u=>u.id===uid)?.name||'…')+' '+tr('pisze…');typingTimer=setTimeout(()=>{if($('#typing'))$('#typing').textContent=''},2600)}
 })
 conn.on('refresh',run(refresh))
 conn.onreconnecting(()=>{$('#status').textContent=tr('Łączenie…');run(refresh)()})
 conn.onreconnected(run(refresh))
 conn.onclose(()=>{run(refresh)();setTimeout(connect,2500)})
 async function connect(){try{await api('state');await conn.start();await refresh()}catch{if(conn.state==='Disconnected')setTimeout(connect,3000)}}
 await connect()
 })()
}
$('#exit').onclick=run(async()=>{await api('logout');location.reload()})
$('#admin').onclick=run(()=>show('admin'))
$('#settings').onclick=run(()=>show('settings'))
function show(id){view=id;area.replaceChildren();return refresh()}
function info(u,parent){
 el('small',u.role+' · '+u.status+' · v'+u.version,parent)
 el('code',u.fingerprint,parent)
 const d=el('details','',parent);el('summary','Klucze publiczne',d)
 el('code','Ed25519 · '+u.auth,d);el('code','OpenPGP · '+u.pgp,d)
}
async function refresh(){
 const ticket=++seq,s=await api('state')
 if(ticket!==seq)return
 if(s.language&&s.language!==language){applyLanguage(s.language);area.replaceChildren()}
 state=s;groups=s.groups;users=s.users;online=s.online;me=users.find(u=>u.id===s.me)
 if(me.id!==identity||me.pgp!==btoa(String.fromCharCode(...priv.toPublic().write()))||await fp(me)!==me.fingerprint){await api('logout');location.reload();return}
 if(ticket!==seq)return
 $('#admin').hidden=me.role!=='Admin'
 infra.update({endpoint:s.endpoint})
 $('#status').textContent=me.name+' · '+(conn?.state==='Connected'?'online':tr('Łączenie…'))
 const list=$('#list');list.replaceChildren()
 const item=(id,title,cls='')=>button(list,title+(s.unread[id]?'  • '+s.unread[id]:''),()=>show(id),cls+(view===id?' selected':''),true)
 item('global','◎ '+tr('Global Chat'))
 el('h3','Prywatne · online '+online.length,list)
 for(const u of users.filter(u=>u.id!==me.id&&u.status==='Active').sort((a,b)=>Number(online.includes(b.id))-Number(online.includes(a.id)))){
 const on=online.includes(u.id)
 const n=item(u.id,(on?'● ':'○ ')+u.name,on?'on':'')
 n.dataset.user=u.name.toLowerCase();n.title=tr('Rozpocznij prywatną rozmowę');n.setAttribute('aria-label',tr('Rozpocznij prywatną rozmowę z ')+u.name);n.hidden=!n.dataset.user.includes($('#search').value.toLowerCase());el('small',on?'online':'offline · '+(s.last[u.id]?new Date(s.last[u.id]*1000).toLocaleString(language==='pl'?'pl-PL':'en-US'):tr('brak aktywności')),n)
 }
 el('h3','Grupy',list)
 for(const g of groups.filter(g=>g.members.includes(me.id)))item(g.id,'# '+g.name)
 button(list,'＋ Nowa grupa',async()=>{
 const name=prompt('Nazwa grupy')?.trim();if(!name)return
 const {id}=await api('group',{action:'create',name});await show(id)
 })
 for(const id of Object.keys(s.unread))if(id!==view&&users.concat(groups,[{id:'global'}]).some(u=>u.id===id&&(!u.status||u.status==='Active')))receive(id).catch(()=>{})

 if(view==='admin'&&me.role==='Admin')return admin(ticket)
 const group=groups.find(g=>g.id===view&&g.members.includes(me.id))
 const multi=view==='global'||!!group
 const peer=multi?{id:view,name:group?.name??'Global Chat'}:users.find(u=>u.id===view&&u.status==='Active')
 if(!peer){
 view='settings'
 if($('#change')?.dataset.name===me.name)return
 area.replaceChildren();el('h2','Ustawienia',area)
 const card=el('section','',area,'card');el('h3',me.name,card,undefined,true);info(me,card)
 el('p','Porównaj fingerprint z rozmówcą niezależnym kanałem.',card)
 button(card,'Wyczyść potwierdzenia',()=>{for(const k of Object.keys(localStorage))if(k.startsWith('tsm.'+identity+'.'))localStorage.removeItem(k)})
 securitySettings()
 const form=el('form','',area);form.id='change';form.dataset.name=me.name
 const inputs=['Obecny PIN','Nowy PIN · 6–12 cyfr'].map(t=>{const n=el('input','',form);n.type='password';n.placeholder=tr(t);n.pattern='[0-9]{6,12}';n.required=true;return n})
 el('button','Zmień PIN i wyloguj',form)
 form.onsubmit=e=>{e.preventDefault();run(async()=>{await api('change',{pin:inputs[0].value,next:inputs[1].value});location.reload()})()}
 return
 }
 const audience=users.filter(u=>u.status==='Active'&&(multi?(!group||group.members.includes(u.id)):u.id===me.id||u.id===peer.id)).sort((a,b)=>a.id<b.id?-1:1)
 const pin=u=>'tsm.'+me.id+'.'+u.id
 const unknown=audience.filter(u=>u.id!==me.id&&localStorage.getItem(pin(u))!==u.fingerprint)
 for(const u of audience)if(await fp(u)!==u.fingerprint)throw Error('Niezgodny fingerprint')
 if(ticket!==seq)return
 if(unknown.length){
 if(s.unread[peer.id])receive(peer.id).catch(()=>{})
 area.replaceChildren();el('h2',peer.name,area,undefined,true)
 if(group)groupControls(group,area)
 for(const u of unknown){
 el('h3',tr(localStorage.getItem(pin(u))?'Uwaga! Zmiana klucza · ':'Zweryfikuj klucz · ')+u.name,area,undefined,true);info(u,area)
 }
 el('p','Porównaj fingerprinty niezależnym kanałem przed otwarciem czatu.',area)
 button(area,'Potwierdzam zgodność',()=>{for(const u of unknown)localStorage.setItem(pin(u),u.fingerprint);return refresh()},'primary');return
 }
 const stamp=JSON.stringify([peer.name,group,audience.map(u=>u.fingerprint)])
 if($('#feed')?.dataset.stamp!==stamp){
 const draft=$('textarea')?.value||''
 area.replaceChildren()
 if(group)groupControls(group,area)
 else{const d=el('details','',area);el('summary',peer.name+' · E2EE',d,undefined,true);for(const u of audience){el('h3',u.name,d,undefined,true);info(u,d)}}
 const feed=el('div','',area);feed.id='feed';feed.dataset.stamp=stamp
 el('div','',area).id='typing'
 const foot=el('footer','',area),input=el('textarea','',foot);input.placeholder=tr('Wiadomość…');input.maxLength=3000;input.value=draft
 input.oninput=()=>{if(Date.now()-typingAt>1600){typingAt=Date.now();api('typing',{id:peer.id}).catch(()=>{})}}
 addFile(foot,peer,audience,multi,pin)
 const send=button(foot,'Wyślij',async()=>{
 if(!input.value.trim())return
 send.disabled=true
 try{
 if(audience.some(u=>u.id!==me.id&&localStorage.getItem(pin(u))!==u.fingerprint))throw Error('Sprawdź klucze')
 const row=await seal(priv,me,peer,input.value,multi?audience:undefined)
 await api('send',{id:peer.id,mid:row.id,sv:row.sv,rv:row.rv,cipher:row.cipher,roster:row.roster})
 input.value='';await refresh()
 }finally{send.disabled=false}
 },'primary')
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send.click()}}
 }
 const rows=await api('history',{id:peer.id}),frag=document.createDocumentFragment(),seen=[]
 for(const row of rows){
 if(ticket!==seq)return
 const mine=row.sender===me.id,from=users.find(u=>u.id===row.sender)
 let text='Nie można zweryfikować lub odszyfrować wiadomości',valid=false
 if(row.size)text="Zaszyfrowany załącznik"
 else if(from&&row.sv===from.version&&(multi||row.rv===(mine?peer:me).version)&&
 (mine||localStorage.getItem(pin(from))===from.fingerprint)){
 try{text=await open(priv,from,row);valid=true}catch{}
 }
 const bubble=el('div','',frag,'msg'+(mine?' mine':''))
 if(multi)el('small',person(row.sender),bubble,undefined,true)
 el('div',text,bubble,undefined,true);if(row.size)fileButton(bubble,row,from,peer)
 const others=Object.entries(row.acks).filter(([id])=>id!==row.sender)
 const status=others.map(([id,n])=>(multi?person(id)+' ':'')+tr(['wysłano','dostarczono','odczytano'][n])).join(' · ')
 el('time',new Date(row.ts*1000).toLocaleTimeString(language==='pl'?'pl-PL':'en-US')+(mine||multi?' · '+(status||tr('wysłano')):''),bubble,undefined,true)
 if(!mine&&row.acks[me.id]<2&&valid)seen.push([row.id,bubble])
 }
 if(ticket!==seq)return
 const feed=$('#feed'),bottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<45
 feed.replaceChildren(frag);if(bottom)feed.scrollTop=feed.scrollHeight
 await receive(peer.id,rows)
 if(ticket!==seq)return
 const mark=()=>{
 if(!feed.isConnected||!document.hasFocus()||document.hidden)return
 const rect=feed.getBoundingClientRect()
 const ids=seen.filter(([,n])=>{const b=n.getBoundingClientRect();return b.top<rect.bottom&&b.bottom>rect.top}).map(([id])=>id)
 if(ids.length)api('ack',{action:'read',id:peer.id,ids:ids.slice(0,500)}).catch(error)
 }
 feed.onscroll=mark;window.onfocus=mark;document.onvisibilitychange=mark;requestAnimationFrame(mark)
}
async function receive(id,rows){
 rows??=await api('history',{id})
 const ids=rows.filter(r=>!r.size&&r.acks[identity]===0).map(r=>r.id)
 if(ids.length)await api('ack',{id,ids:ids.slice(0,500),action:'received'})
}
function person(id){return users.find(u=>u.id===id)?.name??id}
function groupControls(g,parent){
 const d=el('details','',parent);el('summary','# '+g.name+' · E2EE · '+g.members.length,d,undefined,true)
 const change=async(action,member,name)=>{await api('group',{id:g.id,action,member,name});await refresh()}
 const manage=me.role==='Admin'||g.owner===me.id
 for(const id of g.members){
 const row=el('div','',d,'row');el('p',person(id)+(id===g.owner?' · '+tr('Owner'):' · '+tr('member')),row,undefined,true)
 if(manage&&id!==me.id)button(row,'Usuń z grupy',()=>change('remove',id))
 }
 if(manage){
 const row=el('div','',d,'row'),select=el('select','',row)
 for(const u of users.filter(u=>u.status==='Active'&&!g.members.includes(u.id)))el('option',u.name,select,undefined,true).value=u.id
 if(select.value)button(row,'Dodaj',()=>change('add',select.value))
 button(row,'Zmień nazwę',()=>{const name=prompt('Nazwa grupy',g.name);if(name)return change('rename',undefined,name)})
 button(row,'Usuń grupę',()=>{if(confirm('Usunąć grupę?'))return change('delete')})
 }
 if(g.members.includes(me.id))button(d,'Opuść grupę',()=>{if(confirm('Opuścić grupę? Właściciel przekazuje rolę kolejnemu członkowi.'))return change('leave')})
}

async function issue(name,id){
 const {key,pub}=await generate(id)
 const {temp}=await api('manage',{action:id?'rotate':'create',name,...pub})
 const a=document.createElement('a');a.download=pub.id+'.tsmkey'
 a.href=URL.createObjectURL(new Blob([JSON.stringify(key)],{type:'application/octet-stream'}));a.click()
 if(temp)alert("Tymczasowy PIN (przekaż osobno): "+temp)
 setTimeout(()=>URL.revokeObjectURL(a.href),30000);await refresh()
}
async function admin(ticket){
 const stats=await api('stats'),audit=await api('audit');if(ticket!==seq)return
 const draft=$('article input')?.value||''
 area.replaceChildren();el('h2','Administration',area)
 const row=el('div','',area,'row'),name=el('input','',row);name.placeholder=tr('Nazwa użytkownika');name.maxLength=48;name.value=draft
 button(row,'Utwórz i pobierz klucz',()=>issue(name.value.trim()),'primary')
 el('p',stats.accounts+' aktywnych kont · '+stats.count+' wiadomości · '+stats.sessions.length+' sesji',area)
 const details=el('details','',area);el('summary','TLS i aktywne sesje',details)
 el('p','TLS do '+new Date(stats.certs.tls).toLocaleString(language==='pl'?'pl-PL':'en-US')+' · Root CA do '+new Date(stats.ca).toLocaleString(language==='pl'?'pl-PL':'en-US'),details)
 el('code',stats.sha,details)
 button(details,'Pobierz TSM Root CA',async()=>{
 const r=await fetch('/root',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 if(!r.ok)throw Error('Brak dostępu')
 const a=document.createElement('a');a.download='TSM-Root.cer';a.href=URL.createObjectURL(await r.blob());a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 })
 for(const v of stats.sessions)el('p',person(v.id)+' · '+tr('until')+' '+new Date(v.until).toLocaleString(language==='pl'?'pl-PL':'en-US'),details,undefined,true)
 for(const g of groups)groupControls(g,area)

 networkPanel(stats,area)
 if(stats.network.endpoint)moduleControls(area,stats.network.endpoint,language,async enabled=>{
 await api('modules',{action:enabled?'on':'off',name:'endpoint'})
 await refresh()
 })
 for(const u of users){
 const card=el('section','',area,'card');el('h3',u.name,card,undefined,true);info(u,card);policyButton(card,stats,u.id,u.name)
 const actions=el('div','',card,'row')
 for(const [label,action] of [['Reset PIN','reset'],['Wyloguj','kick'],['Zmień nazwę','rename'],['Zmień rolę','role'],[u.status==='Blocked'?'Odblokuj':'Blokuj',u.status==='Blocked'?'unblock':'block'],['Wymień klucz','rotate'],['Unieważnij','revoke'],['Usuń','delete']]){
 if(u.status==='Revoked'&&['revoke','block'].includes(action))continue
 button(actions,label,async()=>{
 const data={id:u.id,action}
 if(action==='rename'){data.name=prompt('Nowa nazwa',u.name)?.trim();if(!data.name)return}
 else if(!nativeConfirm(tr(label)+' — '+u.name+'?'+(action==='rotate'?' '+tr('Stara historia stanie się niedostępna.'):'')))return
 if(action==='rotate')return issue(u.name,u.id)
 if(action==='role')data.role=u.role==='Admin'?'User':'Admin'
 const result=await api('manage',data);if(result?.temp)alert('Nowy tymczasowy PIN: '+result.temp);await refresh()
 })
 }
 }
 el('h3','Audit log',area);for(const line of audit)el('code',line,area,undefined,true)
}

async function finishAuth(result,id){
 while(result.kind){
 const create=result.kind==='create'
 $('#pin form').hidden=true
 const box=$('#security');box.replaceChildren()
 el('h3',create?'Zarejestruj klucz lub passkey':'Potwierdź logowanie kluczem lub passkey',box)
 const response=await new Promise((ok,no)=>button(box,create?'Zarejestruj':'Potwierdź',async()=>{
 box.querySelector('button').disabled=true
 try{
 const publicKey=create
 ?PublicKeyCredential.parseCreationOptionsFromJSON(result.options)
 :PublicKeyCredential.parseRequestOptionsFromJSON(result.options)
 ok((await navigator.credentials[create?'create':'get']({publicKey})).toJSON())
  }catch(error){
 api('webauthn',{id,ticket:result.ticket,action:'browser-error',name:error.name}).catch(()=>{})
   no(Error(language==='pl'?'Przeglądarka nie zaakceptowała klucza FIDO2. Otwórz wskazany adres logowania i spróbuj ponownie.':'The browser did not accept the FIDO2 key. Open the sign-in address shown and try again.'))
 }
 },'primary'))
 result=await api('webauthn',{id,ticket:result.ticket,response})
 }
 if(result.restart){alert('Zmieniono poświadczenia. Zaloguj się ponownie.');location.reload();return false}
 return true
}
function securitySettings(){
 const box=el('section','',area,'card')
 el('h3','Security Keys & Passkeys',box)
 el('p','RP ID · '+state.rp+(state.required?' · wymagane':''),box)
 function start(action,member,name){
 if(location.hostname!==state.rp)throw Error('Otwórz TSM przez '+state.rp)
 if(!confirm('Ponownie zaimportuj klucz i potwierdź logowanie, aby zmienić poświadczenia.'))return
 sessionStorage.setItem('reauth',JSON.stringify({action,member,name,id:me.id}));location.reload()
 }
 for(const k of state.credentials){
 el('p',k.name+tr(' · added ')+new Date(k.created*1000).toLocaleString(language==='pl'?'pl-PL':'en-US')+tr(' · used ')+(k.used?new Date(k.used*1000).toLocaleString(language==='pl'?'pl-PL':'en-US'):'—'),box,undefined,true)
 if(state.credentials.length>1)button(box,tr('Delete')+' '+k.name,()=>start('remove',k.id),undefined,true)
 }
 if(state.credentials.length===1)el('small','Aby usunąć ostatni klucz, najpierw dodaj drugi. ',box)
 button(box,'Dodaj klucz lub passkey',()=>{const name=prompt('Nazwa poświadczenia')?.trim();if(name)start('add','',name)})
}
function transfer(route,body,label){
 return new Promise((ok,no)=>{
 const req=new XMLHttpRequest()
 req.open('POST','/'+route)
 req.setRequestHeader('Content-Type','application/json')
 const title=route==='upload'?'Wysyłanie':'Pobieranie'
 label.textContent=tr(title+'…')
 const source=route==='upload'?req.upload:req
 source.onprogress=e=>{label.textContent=tr(title)+' '+(e.lengthComputable?Math.floor(100*e.loaded/e.total)+'%':Math.round(e.loaded/1024)+' KB')}
 req.onload=()=>req.status===200?ok(req.responseText):no(Error('Transfer odrzucony · '+req.status))
 req.onerror=req.onabort=()=>no(Error('Transfer przerwany'))
 req.send(JSON.stringify(body))
 })
}
function addFile(foot,peer,audience,multi,pin){
 const input=el('input','',foot);input.type='file';input.hidden=true
 const label=el('small','',foot),progress=el('progress','',foot);progress.hidden=true
 const attach=button(foot,'＋ Plik',()=>input.click())
 input.onchange=run(async()=>{
 const file=input.files[0];input.value='';if(!file)return
 if(file.size>state.maxMB*1048576)throw Error('Limit '+state.maxMB+' MB')
 if(audience.some(u=>u.id!==me.id&&localStorage.getItem(pin(u))!==u.fingerprint))throw Error('Sprawdź klucze')
 attach.disabled=true
 try{
 progress.hidden=false;label.textContent=tr('Szyfrowanie…')
 const row=await sealFile(priv,me,peer,file,multi?audience:undefined)
 if(!foot.isConnected)throw Error('Zmieniono rozmowę. Ponów wysyłkę.')
 progress.hidden=true;label.textContent=tr('Zaszyfrowano · 100%')
 await transfer('upload',{id:peer.id,mid:row.id,sv:row.sv,rv:row.rv,cipher:row.cipher,roster:row.roster},label)
 label.textContent=tr('Wysłano');await refresh()
 }catch(e){label.textContent=tr('Przerwano');throw e}finally{progress.hidden=true;attach.disabled=false}
 })
}
function fileButton(bubble,row,from,peer){
 const label=el('small','',bubble)
 button(bubble,'Pobierz i zweryfikuj',async()=>{
 if(!from||from.version!==row.sv||from.id!==me.id&&localStorage.getItem('tsm.'+me.id+'.'+from.id)!==from.fingerprint)throw Error('Sprawdź klucz nadawcy')
 const cipher=await transfer('download',{id:peer.id,mid:row.id},label)
 label.textContent=tr('Weryfikacja…')
 const file=await openFile(priv,from,{...row,cipher},state.maxMB*1048576)
 if(!bubble.isConnected)throw Error('Rozmowa zmieniła się. Pobierz ponownie.')
 const a=document.createElement('a')
 a.download=file.name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e]/g,'_')+'.download'
 a.href=URL.createObjectURL(new Blob([file.content],{type:'application/octet-stream'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 label.textContent=tr('Zweryfikowano')
 await api('ack',{action:'read',id:peer.id,ids:[row.id]})
 })
}
function networkPanel(stats,parent){
 const d=el('details','',parent);el('summary','LAN, TLS i WebAuthn',d)
 const n=stats.network,t=stats.certs
 const langRow=el('div','',d,'row'),langLabel=el('label','Language',langRow),lang=el('select','',langRow);langLabel.htmlFor='instance-language';lang.id='instance-language'
 for(const [code,label] of [['en','English'],['pl','Polski']])el('option',label,lang).value=code
 lang.value=language
 lang.onchange=run(async()=>{await api('network',{action:'language',id:lang.value});applyLanguage(lang.value);await show('admin')})
 el('p','Intermediate CA until '+t.issuer+' · renewal '+new Date(t.next).toLocaleString(language==='pl'?'pl-PL':'en-US'),d)
 el('p',t.error||'TLS aktywny · '+t.leaf,d)
 button(d,'Odnów TLS',async()=>{await api('renew');alert('Zlecono odnowienie. Odśwież panel za chwilę.')})
 for(const i of stats.interfaces)el('small',i.name+' · '+i.ip+'/'+i.prefix+' ',d,undefined,true)
 const row=el('div','',d,'row'),mode=el('select','',row)
 for(const name of ['Localhost','LAN'])el('option',name,mode)
 mode.value=n.mode
 const ip=el('input','',row),dns=el('input','',row);ip.value=n.ip;dns.value=n.dns;dns.placeholder=tr('DNS (opcjonalna)')
 button(row,'Zapisz konfigurację',async()=>{await api('network',{action:mode.value,id:ip.value,name:dns.value});alert('Zapisano. Przed restartem sprawdź RP ID, DNS i odnów TLS.')})
 el('p','RP ID · '+n.rp+' · zmiany wymagają restartu',d)
 policyButton(d,stats,'*','wszyscy')
}
function policyButton(parent,stats,id,name){
 const required=stats.policies.includes(id)
 button(parent,(required?tr('Disable WebAuthn requirement'):tr('Require WebAuthn'))+' · '+name,async()=>{
 if(confirm('Zmiana wyloguje objęte konta. Sprawdź najpierw dostęp przez '+stats.network.rp+'.')){await api('policy',{id,action:required?'optional':'require'});await refresh()}
 },undefined,true)
}
