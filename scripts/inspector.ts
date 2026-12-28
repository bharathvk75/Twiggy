import {spawn} from 'node:child_process'
import {existsSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {start} from '../backend/server.ts'
import {inputs} from '../backend/contracts.ts'

const cli='./.runtime/inspector/node_modules/@modelcontextprotocol/inspector/clients/cli/build/index.js'
assert.ok(existsSync(cli),'Install the optional Inspector CLI as documented in README.md.')
const app=await start()
const storage=resolve('.runtime/inspector/storage')
mkdirSync(storage,{recursive:true})
try {
  const r=await fetch(app.base+'/api/eval/token',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({city:'Bengaluru',allergens:[],diet:'veg',budget:500})})
  const {token}=await r.json() as {token:string}
  async function inspect(args:string[]){
    // Keep temporary credentials out of command lines, config files and console output.
    const launch="process.argv.push('--header','Authorization: Bearer '+process.env.TEST_AUTH);delete process.env.TEST_AUTH;const cli=process.argv.splice(1,1,'inspector')[0];const {runCli}=await import(cli);await runCli(process.argv)"
    const child=spawn(process.execPath,['--input-type=module','-e',launch,cli,'--server-url',app.base+'/mcp',
      '--transport','http','--format','json','--stored-auth-only',...args],
      {env:{...process.env,TEST_AUTH:token,MCP_INSPECTOR_SECRET_STORE:'memory',MCP_STORAGE_DIR:storage,
        MCP_INSPECTOR_OAUTH_STATE_PATH:resolve(storage,'oauth.json')},windowsHide:true,timeout:20000})
    let stdout='',stderr=''
    child.stdout.on('data',d=>{stdout+=d})
    child.stderr.on('data',d=>{stderr+=d})
    const code=await new Promise(resolve=>child.once('close',resolve))
    if(code!==0||stderr.trim()) console.log('Inspector diagnostics:',stderr.replaceAll(token,'[redacted]').slice(0,1200))
    assert.equal(code,0)
    return JSON.parse(stdout).result
  }
  const listed=await inspect(['--method','tools/list','--strict'])
  assert.deepEqual(listed.tools.map((t:{name:string})=>t.name).sort(),Object.keys(inputs).sort())
  const menu=await inspect(['--method','tools/call','--tool-name','get_menu','--tool-args-json',JSON.stringify({restaurant_id:'R001'})])
  assert.equal(menu.structuredContent.dishes.length,25)
  assert.equal(menu.structuredContent.dishes[0].id,'D0001')
  console.log('Inspector CLI passed: eight tools discovered, R001 returned 25 dishes starting at D0001.')
} finally {await app.close()}
