// Explicitly configured, private service identities. No redirects or public storage URLs.
export function serviceConfig(url:string|undefined,token:string|undefined){
 if(!url||!token||token.length<32)throw new Error('Private service unavailable');
 const endpoint=new URL(url);
 if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash)throw new Error('Invalid private service endpoint');
 return {endpoint,token};
}
export async function serviceFetch(endpoint:URL,token:string,init:RequestInit={}){
 const headers=new Headers(init.headers);headers.set('Authorization','Bearer '+token);
 return fetch(endpoint,{...init,headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
}
export async function boundedBody(response:Response,max:number){
 if(!response.ok||!response.body)throw new Error('Private service request failed');
 const length=response.headers.get('content-length');
 if(length!==null&&(!/^\d+$/.test(length)||Number(length)>max))throw new Error('Response size limit');
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw new Error('Response size limit');}chunks.push(value);}
 }finally{reader.releaseLock();}
 return Buffer.concat(chunks);
}
