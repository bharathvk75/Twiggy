import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Failure, outputs, type CallTool, type ToolResult } from './contracts.ts'

export async function connect(base:string,token:string,trace:string[]=[]){
  const client=new Client({name:'chaccy-genie',version:'1.0.0'})
  const transport=new StreamableHTTPClientTransport(new URL('/mcp',base),{
    requestInit:{headers:{Authorization:'Bearer '+token},redirect:'error'}
  })
  try { await client.connect(transport,{timeout:5000}) }
  catch { await client.close().catch(()=>{}); throw new Failure('UNAVAILABLE','Ordering service unavailable. Check your orders before retrying.',503) }
  const call:CallTool=async(name,args)=>{
    if(trace.length>=32) throw new Failure('CALL_LIMIT','Please narrow your request.')
    trace.push(name)
    let result
    try {
      result=await client.callTool({name,arguments:args},undefined,{timeout:5000})
    } catch { throw new Failure('TOOL_FAILED','Could not verify the result. Check your orders and cart before retrying.',502) }
    if(result.isError) {
      const first=Array.isArray(result.content)?result.content[0]:undefined
      if(first?.type==='text') {
        try {
          const {code,message}=JSON.parse(first.text)
          if(typeof code==='string'&&typeof message==='string') throw new Failure(code,message)
        } catch (e) { if(e instanceof Failure) throw e }
      }
      throw new Failure('TOOL_FAILED','Tool rejected the request. Check the supplied details.')
    }
    const parsed=outputs[name].safeParse(result.structuredContent)
    if(!parsed.success) throw new Failure('BAD_RESULT','Could not verify tool response. Check current orders before retrying.',502)
    return parsed.data as ToolResult
  }
  return {client,call,close:()=>client.close()}
}

