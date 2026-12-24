import {it,expect,vi,afterEach} from 'vitest'
import {enqueue,pending,flush} from '../outbox'
import {parseIcsEvents,expandEventOccurrences,serializeEventToIcs} from '../ics'
import {parseMultistatusXml} from '../dav'

const cfg={mode:'dav' as const,username:'amy',serverUrl:'https://test.example/',password:'session-only'}
const url=cfg.serverUrl+'work/'
const cal={id:url,url,name:'Work',color:'#fff',visible:true}
const event={id:'a',calendarId:url,title:'Draft',start:'2026-01-01T09:00:00Z',end:'2026-01-01T10:00:00Z',allDay:false}
afterEach(()=>{localStorage.clear();vi.unstubAllGlobals()})

it('coalesces drafts, isolates accounts and replays once with session credentials',async()=>{
  enqueue(cfg,{kind:'calendar',item:event})
  enqueue(cfg,{kind:'calendar',item:{...event,title:'Revised'}})
  expect(pending(cfg)).toHaveLength(1)
  expect(pending({...cfg,username:'other'})).toHaveLength(0)
  expect(localStorage.getItem(pending(cfg)[0])).not.toContain(cfg.password)
  const request=vi.fn(async(_url:string,_init:RequestInit)=>({ok:true,json:async()=>({status:201,headers:{etag:'"1"'}})}))
  vi.stubGlobal('fetch',request)
  await flush(cfg,[cal],[])
  await flush(cfg,[cal],[])
  expect(request).toHaveBeenCalledTimes(1)
  expect(JSON.parse(String(request.mock.calls[0][1].body)).body).toContain('SUMMARY:Revised')
  expect(pending(cfg)).toHaveLength(0)
})
it('retains a delete on conflict',async()=>{
  enqueue(cfg,{kind:'calendar',item:{...event,url:url+'a.ics',etag:'v1'},remove:true})
  vi.stubGlobal('fetch',async()=>({ok:true,json:async()=>({status:412})}))
  await expect(flush(cfg,[cal],[])).rejects.toThrow('Server version changed')
  expect(pending(cfg)).toHaveLength(1)
})
it('cancels a new offline contact deleted before upload',()=>{
  const item={id:'b',addressBookId:'work',fullName:'Test',emails:[],phones:[],groups:[]}
  enqueue(cfg,{kind:'contacts',item})
  enqueue(cfg,{kind:'contacts',item,remove:true})
  expect(pending(cfg)).toHaveLength(0)
})
it.each([['FREQ=MONTHLY;BYDAY=-1FR','2026-01-30'],['FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1','2026-01-30'],['FREQ=YEARLY;BYMONTH=2;BYDAY=2MO','2026-02-09']])('expands %s',(rule,date)=>{
  const input=serializeEventToIcs(event).replace('END:VEVENT','RRULE:'+rule+'\r\nEND:VEVENT')
  const [e]=parseIcsEvents(input,url)
  const [occ]=expandEventOccurrences(e,new Date('2026-01-01'),new Date('2026-03-01'))
  expect(occ.start.toISOString().slice(0,10)).toEqual(date)
})
it('refuses cross-origin collection links',()=>{
  expect(()=>parseMultistatusXml('<multistatus><response><href>https://other.example/</href></response></multistatus>',url)).toThrow('different origin')
})

it('resolves an embedded calendar alias to its named location',()=>{
  const [e]=parseIcsEvents('BEGIN:VCALENDAR\nBEGIN:VTIMEZONE\nTZID:Custom\nX-LIC-LOCATION:Asia/Kolkata\nEND:VTIMEZONE\nBEGIN:VEVENT\nUID:one\nDTSTART;TZID=Custom:20260101T090000\nEND:VEVENT\nEND:VCALENDAR','work')
  expect(e.start).toBe('2026-01-01T03:30:00.000Z')
})
