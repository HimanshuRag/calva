import { cleanup,fireEvent,render,screen } from '@testing-library/react'
import {afterEach,expect,it} from 'vitest'
import App from '../App'
afterEach(()=>{cleanup();localStorage.clear()})
it('clears a legacy password and asks to reconnect',()=>{
 const key='calva_dav_config_v1'
 localStorage.setItem(key,JSON.stringify({mode:'dav',serverUrl:'https://example.org',username:'demo',password:'legacy-test'}))
 render(<App/>)
 expect(localStorage.getItem(key)).not.toContain('legacy-test')
 expect(screen.getByText(/Reconnect to sync/)).toBeInTheDocument()
})
it('allows calendar shortcuts and ignores them while typing',()=>{
 render(<App/>)
 fireEvent.keyDown(window,{key:'a'})
 expect(screen.getAllByText('Upcoming Agenda').length).toBeGreaterThan(0)
 fireEvent.keyDown(window,{key:'/'})
 const input=screen.getByPlaceholderText(/Filter events/)
 expect(input).toHaveFocus()
 fireEvent.keyDown(input,{key:'m'})
 expect(screen.getAllByText('Upcoming Agenda').length).toBeGreaterThan(0)
})
