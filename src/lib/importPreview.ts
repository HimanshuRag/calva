import type { Contact } from '../types'

export function contactKeys(c: Contact) {
  const emails=c.emails.map(e=>e.value.trim().toLowerCase()).filter(Boolean)
  const phones=c.phones.map(p=>p.value.replace(/\D/g,'')).filter(n=>n.length>=7)
  return ['id:'+c.id,...emails.map(v=>'email:'+v),...phones.map(v=>'phone:'+v)]
}

export function possibleDuplicates(contacts:Contact[]) {
  const seen=new Map<string,Contact>()
  const matches=new Set<Contact>()
  for(const c of contacts) {
    for(const key of contactKeys(c)) {
      const prior=seen.get(key)
      if(prior && prior!==c){ matches.add(prior); matches.add(c) }
      seen.set(key,c)
    }
  }
  return matches
}

export function preview<T>(existing:T[], incoming:T[], keys:(item:T)=>string[]) {
  const seen=new Set(existing.flatMap(keys))
  return incoming.filter(item=>{
    const ids=keys(item)
    if(ids.some(key=>seen.has(key))) return false
    ids.forEach(key=>seen.add(key))
    return true
  })
}
