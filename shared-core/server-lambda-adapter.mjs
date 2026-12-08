// Runs an existing event-style handler as a modern Netlify function.
// Lambda compatibility mode caps the function environment at 4 KB; the modern runtime has no such cap.
// The handler, its checks and its responses stay unchanged; only the transport shape is converted.
export function asModernFunction(handler){
 return async request=>{
  const url=new URL(request.url);
  const headers={};
  request.headers.forEach((value,key)=>{headers[key]=value;});
  const queryStringParameters={};
  url.searchParams.forEach((value,key)=>{queryStringParameters[key]=value;});
  const text=request.method==='GET'||request.method==='HEAD'?'':await request.text();
  const result=await handler({httpMethod:request.method,path:url.pathname,rawUrl:request.url,headers,
   queryStringParameters,body:text===''?null:text,isBase64Encoded:false});
  const out=new Headers();
  for(const [key,value] of Object.entries(result?.headers||{}))if(value!=null)out.set(key,String(value));
  for(const [key,values] of Object.entries(result?.multiValueHeaders||{}))for(const value of values||[])out.append(key,String(value));
  const status=result?.statusCode||200;
  const body=status===204||status===304||result?.body==null?null:
   result.isBase64Encoded?Buffer.from(result.body,'base64'):result.body;
  return new Response(body,{status,headers:out});
 };
}
