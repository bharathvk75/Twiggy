import {spawn} from 'node:child_process'
import {start} from '../backend/server.ts'

const app=await start()
try {
  const child=spawn(process.env.PYTHON??'python',['scripts/browser.py'],{
    stdio:'inherit',env:{...process.env,PORT:new URL(app.base).port}
  })
  process.exitCode=await new Promise<number>((resolve,reject)=>{
    child.once('exit',code=>resolve(code??1))
    child.once('error',reject)
  })
} finally { await app.close() }
