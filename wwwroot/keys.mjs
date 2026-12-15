import * as p from './openpgp.min.mjs'
const s=crypto.subtle, bytes=x=>new TextEncoder().encode(x)
const b=x=>btoa(String.fromCharCode(...new Uint8Array(x)))
const raw=x=>Uint8Array.from(atob(x),c=>c.charCodeAt(0))
export async function fp({auth,pgp}){
 return Array.from(new Uint8Array(await s.digest('SHA-256',bytes(auth+'.'+pgp))),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
}
export async function generate(id=crypto.randomUUID()){
 const a=await s.generateKey('Ed25519',true,['sign','verify'])
 const k=await p.generateKey({type:'curve25519',userIDs:[{name:id}],format:'binary',config:{v6Keys:true}})
 const pub={id,auth:b(await s.exportKey('raw',a.publicKey)),pgp:b(k.publicKey)}
 return {pub,key:{id,secret:b(await s.exportKey('pkcs8',a.privateKey)),privateKey:b(k.privateKey)}}
}
export async function unlock(key,nonce){
 const a=await s.importKey('pkcs8',raw(key.secret),'Ed25519',false,['sign'])
 const priv=await p.readPrivateKey({binaryKey:raw(key.privateKey)})
 return {priv,signature:b(await s.sign('Ed25519',a,bytes(nonce)))}
}
async function read(user){
 if(await fp(user)!==user.fingerprint)throw Error('Niezgodny fingerprint')
 const k=await p.readKey({binaryKey:raw(user.pgp)})
 if(k.isPrivate()||k.keyPacket.version!==6||k.getAlgorithmInfo().algorithm!=='ed25519'||(await k.getEncryptionKey()).getAlgorithmInfo().algorithm!=='x25519')throw Error('Nieobsługiwany klucz')
 return k
}
export async function seal(priv,me,to,text,audience){
 const data={sender:me.id,recipient:to.id,sv:me.version,rv:to.version??0,id:crypto.randomUUID()}
 if(audience)data.roster=audience.map(u=>u.id+":"+u.version+":"+u.fingerprint).join(",")
 const message=await p.createMessage({text:JSON.stringify({...data,text})})
 return {...data,cipher:await p.encrypt({message,encryptionKeys:await Promise.all((audience??[me,to]).map(read)),signingKeys:priv,format:'armored',config:{aeadProtect:true}})}
}
export async function open(priv,from,row){
 const {data,signatures}=await p.decrypt({message:await p.readMessage({armoredMessage:row.cipher}),verificationKeys:await read(from),decryptionKeys:priv,expectSigned:true})
 await signatures[0].verified
 const obj=JSON.parse(data)
 for(const k of ['id','sender','recipient','sv','rv'])if(obj[k]!==row[k])throw Error('Błędna koperta')
 if((obj.roster??"")!==(row.roster??""))throw Error("Zmieniona lista")
 return obj.text
}



export async function sealFile(priv,me,to,file,audience){
 const data={sender:me.id,recipient:to.id,sv:me.version,rv:to.version??0,id:crypto.randomUUID()}
 if(audience)data.roster=audience.map(u=>u.id+":"+u.version+":"+u.fingerprint).join(",")
 const header=bytes(JSON.stringify({...data,name:file.name,type:file.type,length:file.size}))
 const bin=new Uint8Array(4+header.length+file.size)
 new DataView(bin.buffer).setUint32(0,header.length)
 bin.set(header,4);bin.set(new Uint8Array(await file.arrayBuffer()),4+header.length)
 const message=await p.createMessage({binary:bin})
 const cipher=await p.encrypt({message,encryptionKeys:await Promise.all((audience??[me,to]).map(read)),signingKeys:priv,format:'armored',config:{aeadProtect:true,preferredCompressionAlgorithm:p.enums.compression.uncompressed}})
 return {...data,cipher}
}
export async function openFile(priv,from,row,limit){
 const {data,signatures}=await p.decrypt({message:await p.readMessage({armoredMessage:row.cipher}),verificationKeys:await read(from),decryptionKeys:priv,expectSigned:true,format:'binary',config:{maxDecompressedMessageSize:limit+65536}})
 await signatures[0].verified
 const end=new DataView(data.buffer,data.byteOffset).getUint32(0)+4
 if(end>65536)throw Error('Błędny nagłówek')
 const obj=JSON.parse(new TextDecoder().decode(data.subarray(4,end)))
 for(const k of ['id','sender','recipient','sv','rv'])if(obj[k]!==row[k])throw Error('Błędna koperta')
 if((obj.roster??'')!==row.roster||obj.length!==data.length-end||obj.length>limit)throw Error('Błędny plik')
 return {name:obj.name,type:obj.type,content:data.subarray(end)}
}
