import type {AddressBook,CalendarEvent,CalendarSource,Contact,DavConnectionConfig} from '../types'
import {deleteDavResource,saveDavContact,saveDavEvent} from './dav'

type Change =
  | {kind:'calendar', item:CalendarEvent, remove?:boolean}
  | {kind:'contacts', item:Contact, remove?:boolean}

export function accountKey(c:DavConnectionConfig) {
  return JSON.stringify([c.serverUrl.replace(/\/+$/,''), c.username])
}
const prefix=(c:DavConnectionConfig)=>'calva-outbox:'+accountKey(c)+':'
export function pending(c:DavConnectionConfig) {
  const keys:string[]=[]
  for(let i=0;i<localStorage.length;i++){
    const key=localStorage.key(i)
    if(key?.startsWith(prefix(c))) keys.push(key)
  }
  return keys
}

export function enqueue(c:DavConnectionConfig, change:Change) {
  const collection=change.kind==='calendar'?change.item.calendarId:change.item.addressBookId
  const key=prefix(c)+JSON.stringify([change.kind,collection,change.item.id])
  if(change.remove && !change.item.url) localStorage.removeItem(key)
  else localStorage.setItem(key,JSON.stringify(change))
  window.dispatchEvent(new Event('calva-pending'))
}

export async function flush(c:DavConnectionConfig, calendars:CalendarSource[], books:AddressBook[]) {
  for(const key of pending(c)) {
    const raw=localStorage.getItem(key)
    if(!raw) continue
    const op:Change=JSON.parse(raw)
    const target=op.kind==='calendar'?calendars.find(x=>x.id===op.item.calendarId):books.find(x=>x.id===op.item.addressBookId)
    if(!target?.url || (op.item.url && !op.item.url.startsWith(target.url.replace(/\/+$/,'')+'/')))
      throw new Error('The original collection is unavailable. Pending changes retained.')
    if(op.remove) {
      if(op.item.url) await deleteDavResource(c,op.item.url,op.item.etag)
    } else if(op.kind==='calendar') {
      await saveDavEvent(c,target as CalendarSource,op.item)
    } else {
      await saveDavContact(c,target,op.item)
    }
    if(localStorage.getItem(key)!==raw) throw new Error('Another tab edited this record. Review pending changes.')
    localStorage.removeItem(key)
    window.dispatchEvent(new Event('calva-pending'))
  }
}
