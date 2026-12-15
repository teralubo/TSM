import {generate,unlock,fp,seal,open,sealFile,openFile} from './keys.mjs'
const $=q=>document.querySelector(q),area=$('article')
let state,groups=[],stage,typingAt=0,typingTimer,me,priv,users=[],online=[],view='settings',seq=0,timer,conn,identity
function error(e){
 $('#error').textContent=e.message||'Operacja nie powiodła się'
 clearTimeout(timer);timer=setTimeout(()=>$('#error').textContent='',6000)
}
const run=fn=>async()=>{try{await fn()}catch(e){error(e)}}
async function api(op,data={}){
 const r=await fetch('/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 if(r.status===401)location.reload()
 if(r.status===421){
 const {rpOrigin}=await r.json()
 const box=$('#login')
 box.querySelector('.rp-link')?.remove()
 const a=el('a',rpOrigin.startsWith('https://localhost:')?'Otwórz na komputerze serwera · '+rpOrigin:'Otwórz właściwy adres · '+rpOrigin,box,'primary rp-link')
 a.href=rpOrigin
 throw Error('Ten adres nie pasuje do WebAuthn. Otwórz wskazany adres i zaloguj się ponownie.')
 }
 if(!r.ok&&op==='webauthn')throw Error('Uwierzytelnianie nie powiodło się.')
 if(r.status===428)throw Error('Ustaw pierwszy PIN lokalnie przez tsm.cmd pin')
 if(!r.ok)throw Error(r.status===403?'Brak dostępu, błędny klucz lub PIN':r.status===429?'Odczekaj przed ponowną próbą.':'Odrzucono operację. Sprawdź dane i uprawnienia.')
 const body=await r.text();return body?JSON.parse(body):null
}
function el(tag,text,parent,cls){
 const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;parent.append(n);return n
}
function button(parent,text,fn,cls){const b=el('button',text,parent,cls);b.onclick=run(fn);return b}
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
 conn=new signalR.HubConnectionBuilder().withUrl(new URL('/updates',location.origin).href,{transport:signalR.HttpTransportType.WebSockets,skipNegotiation:true}).configureLogging(signalR.LogLevel.None).withAutomaticReconnect({nextRetryDelayInMilliseconds:()=>3000}).build()
 conn.on('typing',({room,uid})=>{
 if(room===view&&$('#typing')){clearTimeout(typingTimer);$('#typing').textContent=(users.find(u=>u.id===uid)?.name||'…')+' pisze…';typingTimer=setTimeout(()=>{if($('#typing'))$('#typing').textContent=''},2600)}
 })
 conn.on('refresh',run(refresh))
 conn.onreconnecting(()=>{$('#status').textContent='Łączenie…';run(refresh)()})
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
 state=s;groups=s.groups;users=s.users;online=s.online;me=users.find(u=>u.id===s.me)
 if(me.id!==identity||me.pgp!==btoa(String.fromCharCode(...priv.toPublic().write()))||await fp(me)!==me.fingerprint){await api('logout');location.reload();return}
 if(ticket!==seq)return
 $('#admin').hidden=me.role!=='Admin'
 $('#status').textContent=me.name+' · '+(conn?.state==='Connected'?'online':'łączenie')
 const list=$('#list');list.replaceChildren()
 const item=(id,title,cls='')=>button(list,title+(s.unread[id]?'  • '+s.unread[id]:''),()=>show(id),cls+(view===id?' selected':''))
 item('global','◎ Global Chat')
 el('h3','Prywatne · online '+online.length,list)
 for(const u of users.filter(u=>u.id!==me.id&&u.status==='Active').sort((a,b)=>Number(online.includes(b.id))-Number(online.includes(a.id)))){
 const on=online.includes(u.id)
 const n=item(u.id,(on?'● ':'○ ')+u.name,on?'on':'')
 n.dataset.user=u.name.toLowerCase();n.title='Rozpocznij prywatną rozmowę';n.setAttribute('aria-label','Rozpocznij prywatną rozmowę z '+u.name);n.hidden=!n.dataset.user.includes($('#search').value.toLowerCase());el('small',on?'online':'offline · '+(s.last[u.id]?new Date(s.last[u.id]*1000).toLocaleString('pl'):'brak aktywności'),n)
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
 const card=el('section','',area,'card');el('h3',me.name,card);info(me,card)
 el('p','Porównaj fingerprint z rozmówcą niezależnym kanałem.',card)
 button(card,'Wyczyść potwierdzenia',()=>{for(const k of Object.keys(localStorage))if(k.startsWith('tsm.'+identity+'.'))localStorage.removeItem(k)})
 securitySettings()
 const form=el('form','',area);form.id='change';form.dataset.name=me.name
 const inputs=['Obecny PIN','Nowy PIN · 6–12 cyfr'].map(t=>{const n=el('input','',form);n.type='password';n.placeholder=t;n.pattern='[0-9]{6,12}';n.required=true;return n})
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
 area.replaceChildren();el('h2',peer.name,area)
 if(group)groupControls(group,area)
 for(const u of unknown){
 el('h3',(localStorage.getItem(pin(u))?'Uwaga! Zmiana klucza · ':'Zweryfikuj klucz · ')+u.name,area);info(u,area)
 }
 el('p','Porównaj fingerprinty niezależnym kanałem przed otwarciem czatu.',area)
 button(area,'Potwierdzam zgodność',()=>{for(const u of unknown)localStorage.setItem(pin(u),u.fingerprint);return refresh()},'primary');return
 }
 const stamp=JSON.stringify([peer.name,group,audience.map(u=>u.fingerprint)])
 if($('#feed')?.dataset.stamp!==stamp){
 const draft=$('textarea')?.value||''
 area.replaceChildren()
 if(group)groupControls(group,area)
 else{const d=el('details','',area);el('summary',peer.name+' · E2EE',d);for(const u of audience){el('h3',u.name,d);info(u,d)}}
 const feed=el('div','',area);feed.id='feed';feed.dataset.stamp=stamp
 el('div','',area).id='typing'
 const foot=el('footer','',area),input=el('textarea','',foot);input.placeholder='Wiadomość…';input.maxLength=3000;input.value=draft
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
 if(multi)el('small',person(row.sender),bubble)
 el('div',text,bubble);if(row.size)fileButton(bubble,row,from,peer)
 const others=Object.entries(row.acks).filter(([id])=>id!==row.sender)
 const status=others.map(([id,n])=>(multi?person(id)+' ':'')+['wysłano','dostarczono','odczytano'][n]).join(' · ')
 el('time',new Date(row.ts*1000).toLocaleTimeString('pl')+(mine||multi?' · '+(status||'wysłano'):''),bubble)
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
 const d=el('details','',parent);el('summary','# '+g.name+' · E2EE · '+g.members.length,d)
 const change=async(action,member,name)=>{await api('group',{id:g.id,action,member,name});await refresh()}
 const manage=me.role==='Admin'||g.owner===me.id
 for(const id of g.members){
 const row=el('div','',d,'row');el('p',person(id)+(id===g.owner?' · właściciel':' · członek'),row)
 if(manage&&id!==me.id)button(row,'Usuń z grupy',()=>change('remove',id))
 }
 if(manage){
 const row=el('div','',d,'row'),select=el('select','',row)
 for(const u of users.filter(u=>u.status==='Active'&&!g.members.includes(u.id)))el('option',u.name,select).value=u.id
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
 area.replaceChildren();el('h2','Administracja',area)
 const row=el('div','',area,'row'),name=el('input','',row);name.placeholder='Nazwa użytkownika';name.maxLength=48;name.value=draft
 button(row,'Utwórz i pobierz klucz',()=>issue(name.value.trim()),'primary')
 el('p',stats.accounts+' aktywnych kont · '+stats.count+' wiadomości · '+stats.sessions.length+' sesji',area)
 const details=el('details','',area);el('summary','TLS i aktywne sesje',details)
 el('p','TLS do '+new Date(stats.certs.tls).toLocaleString()+' · Root CA do '+new Date(stats.ca).toLocaleString(),details)
 el('code',stats.sha,details)
 button(details,'Pobierz TSM Root CA',async()=>{
 const r=await fetch('/root',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
 if(!r.ok)throw Error('Brak dostępu')
 const a=document.createElement('a');a.download='TSM-Root.cer';a.href=URL.createObjectURL(await r.blob());a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 })
 for(const v of stats.sessions)el('p',person(v.id)+' · do '+new Date(v.until).toLocaleString(),details)
 for(const g of groups)groupControls(g,area)

 networkPanel(stats,area)
 for(const u of users){
 const card=el('section','',area,'card');el('h3',u.name,card);info(u,card);policyButton(card,stats,u.id,u.name)
 const actions=el('div','',card,'row')
 for(const [label,action] of [['Reset PIN','reset'],['Wyloguj','kick'],['Zmień nazwę','rename'],['Zmień rolę','role'],[u.status==='Blocked'?'Odblokuj':'Blokuj',u.status==='Blocked'?'unblock':'block'],['Wymień klucz','rotate'],['Unieważnij','revoke'],['Usuń','delete']]){
 if(u.status==='Revoked'&&['revoke','block'].includes(action))continue
 button(actions,label,async()=>{
 const data={id:u.id,action}
 if(action==='rename'){data.name=prompt('Nowa nazwa',u.name)?.trim();if(!data.name)return}
 else if(!confirm(label+' — '+u.name+'?'+(action==='rotate'?' Stara historia stanie się niedostępna.':'')))return
 if(action==='rotate')return issue(u.name,u.id)
 if(action==='role')data.role=u.role==='Admin'?'User':'Admin'
 const result=await api('manage',data);if(result?.temp)alert('Nowy tymczasowy PIN: '+result.temp);await refresh()
 })
 }
 }
 el('h3','Dziennik operacji',area);for(const line of audit)el('code',line,area)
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
 no(Error('Uwierzytelnianie nie powiodło się.'))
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
 el('p',k.name+' · dodano '+new Date(k.created*1000).toLocaleString()+' · użyto '+(k.used?new Date(k.used*1000).toLocaleString():'—'),box)
 if(state.credentials.length>1)button(box,'Usuń '+k.name,()=>start('remove',k.id))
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
 label.textContent=title+'…'
 const source=route==='upload'?req.upload:req
 source.onprogress=e=>{label.textContent=title+' '+(e.lengthComputable?Math.floor(100*e.loaded/e.total)+'%':Math.round(e.loaded/1024)+' KB')}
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
 progress.hidden=false;label.textContent='Szyfrowanie…'
 const row=await sealFile(priv,me,peer,file,multi?audience:undefined)
 if(!foot.isConnected)throw Error('Zmieniono rozmowę. Ponów wysyłkę.')
 progress.hidden=true;label.textContent='Zaszyfrowano · 100%'
 await transfer('upload',{id:peer.id,mid:row.id,sv:row.sv,rv:row.rv,cipher:row.cipher,roster:row.roster},label)
 label.textContent='Wysłano';await refresh()
 }catch(e){label.textContent='Przerwano';throw e}finally{progress.hidden=true;attach.disabled=false}
 })
}
function fileButton(bubble,row,from,peer){
 const label=el('small','',bubble)
 button(bubble,'Pobierz i zweryfikuj',async()=>{
 if(!from||from.version!==row.sv||from.id!==me.id&&localStorage.getItem('tsm.'+me.id+'.'+from.id)!==from.fingerprint)throw Error('Sprawdź klucz nadawcy')
 const cipher=await transfer('download',{id:peer.id,mid:row.id},label)
 label.textContent='Weryfikacja…'
 const file=await openFile(priv,from,{...row,cipher},state.maxMB*1048576)
 if(!bubble.isConnected)throw Error('Rozmowa zmieniła się. Pobierz ponownie.')
 const a=document.createElement('a')
 a.download=file.name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e]/g,'_')+'.download'
 a.href=URL.createObjectURL(new Blob([file.content],{type:'application/octet-stream'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 label.textContent='Zweryfikowano'
 await api('ack',{action:'read',id:peer.id,ids:[row.id]})
 })
}
function networkPanel(stats,parent){
 const d=el('details','',parent);el('summary','LAN, TLS i WebAuthn',d)
 const n=stats.network,t=stats.certs
 el('p','Pośredni CA do '+t.issuer+' · odnowienie '+new Date(t.next).toLocaleString(),d)
 el('p',t.error||'TLS aktywny · '+t.leaf,d)
 button(d,'Odnów TLS',async()=>{await api('renew');alert('Zlecono odnowienie. Odśwież panel za chwilę.')})
 for(const i of stats.interfaces)el('small',i.name+' · '+i.ip+'/'+i.prefix+' ',d)
 const row=el('div','',d,'row'),mode=el('select','',row)
 for(const name of ['Localhost','LAN'])el('option',name,mode)
 mode.value=n.mode
 const ip=el('input','',row),dns=el('input','',row);ip.value=n.ip;dns.value=n.dns;dns.placeholder='DNS (opcjonalna)'
 button(row,'Zapisz konfigurację',async()=>{await api('network',{action:mode.value,id:ip.value,name:dns.value});alert('Zapisano. Przed restartem sprawdź RP ID, DNS i odnów TLS.')})
 el('p','RP ID · '+n.rp+' · zmiany wymagają restartu',d)
 policyButton(d,stats,'*','wszyscy')
}
function policyButton(parent,stats,id,name){
 const required=stats.policies.includes(id)
 button(parent,(required?'Wyłącz wymóg WebAuthn':'Wymagaj WebAuthn')+' · '+name,async()=>{
 if(confirm('Zmiana wyloguje objęte konta. Sprawdź najpierw dostęp przez '+stats.network.rp+'.')){await api('policy',{id,action:required?'optional':'require'});await refresh()}
 })
}
