import {expect,it} from 'vitest'
import {parseIcsDate,parseIcsEvents,serializeEventToIcs,expandEventOccurrences} from '../ics'
import {parseVCards,serializeContactToVCard} from '../vcard'

const raw = [
 'BEGIN:VCALENDAR','VERSION:2.0','BEGIN:VEVENT','UID:a','SUMMARY:Call',
 'DTSTART;TZID=Europe/London:20260328T090000','DTEND;TZID=Europe/London:20260328T100000',
 'RRULE:FREQ=DAILY;COUNT=3','ATTENDEE:mailto:a@example.org',
 'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Reminder','END:VALARM','END:VEVENT','END:VCALENDAR'
].join('\r\n')
it('interprets Indian wall time independently of device location',()=>{
 expect(parseIcsDate('20260701T090000',{TZID:'Asia/Kolkata'}).date.toISOString()).toBe('2026-07-01T03:30:00.000Z')
})
it('keeps a London series at nine across spring DST',()=>{
 const [event]=parseIcsEvents(raw,'a')
 expect(expandEventOccurrences(event,new Date('2026-03-27'),new Date('2026-04-01')).map(o=>o.start.getUTCHours())).toEqual([9,8,8])
})
it('preserves guests and nested alarms on rename',()=>{
 const [e]=parseIcsEvents(raw,'a')
 expect(e.description).toBeUndefined()
 const result=serializeEventToIcs({...e,title:'Changed'})
 for(const line of ['SUMMARY:Changed','ATTENDEE:mailto:a@example.org','DESCRIPTION:Reminder','DTSTART;TZID=Europe/London:20260328T090000']) expect(result).toContain(line)
})
it('keeps photos, extensions and version in the right vCard',()=>{
 const [c]=parseVCards('BEGIN:VCARD\nVERSION:4.0\nUID:c\nFN:A\nPHOTO:https://example.org/a\nX-APP:test\nEND:VCARD\nBEGIN:VCARD\nFN:B\nEND:VCARD','b')
 const out=serializeContactToVCard({...c,fullName:'Updated'})
 for(const line of ['FN:Updated','PHOTO:https://example.org/a','X-APP:test','VERSION:4.0']) expect(out).toContain(line)
 expect(out).not.toContain('FN:B')
})
import {editInstance} from '../ics'
import {saveDavEvent} from '../dav'
import {vi,afterEach} from 'vitest'
afterEach(()=>vi.unstubAllGlobals())
const cfg={mode:'dav' as const,serverUrl:'https://example.org',username:'test',password:'temporary'}
const cal={id:'a',url:'https://example.org/cal/',name:'Work',visible:true,color:'#000'}
it('saves a moved occurrence with the original series in a single conditional request',async()=>{
 const [master]=parseIcsEvents(raw,'a','https://example.org/cal/a.ics','v1')
 const original=new Date('2026-03-29T08:00:00Z')
 const updated=editInstance(master,original,{...master,title:'Moved',start:'2026-03-29T10:00:00Z',end:'2026-03-29T11:00:00Z'})
 const request=vi.fn(async (_url:string,_init:RequestInit)=>({ok:true,json:async()=>({status:204,headers:{etag:'"v2"'}})}))
 vi.stubGlobal('fetch',request)
 const saved=await saveDavEvent(cfg,cal,updated)
 expect(request).toHaveBeenCalledTimes(1)
 const payload=JSON.parse(String(request.mock.calls[0][1].body))
 expect(payload.headers['If-Match']).toBe('"v1"')
 expect(payload.body).toContain('RECURRENCE-ID;TZID=Europe/London:20260329T090000')
 const [parent,override]=parseIcsEvents(payload.body,'a')
 expect(override.id).toBe(parent.id)
 expect(override.title).toBe('Moved')
 expect(expandEventOccurrences(parent,new Date('2026-03-27'),new Date('2026-04-01'))).toHaveLength(2)
 expect(saved.etag).toBe('v2')
 const removed=editInstance(parent,original)
 const records=parseIcsEvents(serializeEventToIcs(removed),'a')
 expect(records).toHaveLength(1)
 expect(records[0].exdates).toContain(original.toISOString())
})
it('blocks stale writes without retrying over the newer version',async()=>{
 const request=vi.fn(async()=>({ok:true,json:async()=>({status:412})}))
 vi.stubGlobal('fetch',request)
 const [e]=parseIcsEvents(raw,'a',cal.url+'a.ics','old')
 await expect(saveDavEvent(cfg,cal,e)).rejects.toThrow('Server version changed')
 expect(request).toHaveBeenCalledTimes(1)
})
it('does not send a request with missing credentials or an unversioned update',async()=>{
 const request=vi.fn()
 vi.stubGlobal('fetch',request)
 const [e]=parseIcsEvents(raw,'a',cal.url+'a.ics')
 await expect(saveDavEvent(cfg,cal,e)).rejects.toThrow('Missing version')
 await expect(saveDavEvent({...cfg,password:''},cal,{...e,etag:'v'})).rejects.toThrow('Reconnect')
 expect(request).not.toHaveBeenCalled()
})
import {possibleDuplicates,preview,contactKeys} from '../importPreview'
import {parseMultistatusXml} from '../dav'
it('finds shared emails and phone numbers without merging contacts',()=>{
 const [a,b,c]=['EMAIL:A@example.org','EMAIL:a@example.org\nTEL:123-4567','TEL:1234567'].map((v,i)=>parseVCards('BEGIN:VCARD\nUID:'+i+'\nFN:Contact\n'+v+'\nEND:VCARD','book')[0])
 expect(possibleDuplicates([a,b,c]).size).toBe(3)
 expect(preview([a],[b,c,c],contactKeys)).toEqual([c])
})
it('rejects malformed XML instead of interpreting it as an empty address book',()=>{
 expect(()=>parseMultistatusXml('<html>Failure</html>',cfg.serverUrl)).toThrow()
})
it('keeps a Unicode title through folding and repeated edits',()=>{
 const [e]=parseIcsEvents(raw,'a')
 const title='नमस्ते 👋 '.repeat(20)+'Done'
 const out=serializeEventToIcs({...e,title})
 expect(parseIcsEvents(out,'a')[0].title).toBe(title)
 for(const line of out.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
})
it('keeps Indian time stable across the autumn London clock change',()=>{
 const [e]=parseIcsEvents(raw.replaceAll('20260328','20261024'),'a')
 expect(expandEventOccurrences(e,new Date('2026-10-23'),new Date('2026-10-27')).map(o=>o.start.getUTCHours())).toEqual([8,9,9])
})
