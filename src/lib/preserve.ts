
// Compare editable projections, never rebuild an imported record from just
// the fields in the editor. Keep nested components and unrecognized fields.
export function patchRecord(original:string[], before:string, after:string, kind:string) {
  const key = (s:string) => s.split(/[;:]/,1)[0].replace(/^item\d+\./i,'').toUpperCase()
  const fields = (text:string) => {
    const result = new Map<string,string[]>()
    for (const line of text.split(/\r?\n/)) {
      const k = key(line)
      if (!line || ['BEGIN','END','VERSION','PRODID','CALSCALE'].includes(k)) continue
      result.set(k,[...(result.get(k)||[]),line])
    }
    return result
  }
  const old = fields(before), next = fields(after)
  const changed = new Set([...old.keys(),...next.keys()].filter(k=>
    JSON.stringify(old.get(k)) !== JSON.stringify(next.get(k)) || ['DTSTAMP','REV'].includes(k)))
  if (!original.some(l=>key(l)==='UID')) changed.add('UID')
  if (changed.has('DTEND') && original.some(l=>key(l)==='DURATION')) changed.add('DURATION')
  const out:string[]=[]
  let depth=0
  for(const line of original) {
    const k=key(line)
    if(k==='END') depth--
    if((depth===0 && line.toUpperCase()==='END:'+kind) || (depth===1 && k==='BEGIN')) {
      for(const name of changed) { out.push(...next.get(name)||[]); next.delete(name) }
    }
    if(depth!==1 || !changed.has(k)) out.push(line)
    if(k==='BEGIN') depth++
  }
  return out
}

export function wire(lines:string[]) {
  // Fold by UTF-8 octets, never in the middle of a Unicode character.
  const encoder = new TextEncoder()
  return lines.map(line=>{
    if (/[\r\n]/.test(line)) throw new Error('Unexpected line break in field')
    if (line.length<19) return line
    let result='', size=0
    for(const ch of line) {
      const bytes=encoder.encode(ch).length
      if(size+bytes>75){ result+='\r\n '; size=1 }
      result+=ch
      size+=bytes
    }
    return result
  }).join('\r\n')+'\r\n'
}
