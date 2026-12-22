import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import {initial,key,processRequest,valid,type Snapshot} from './store.ts';

const bucket='oz-site-appearance';
const headers={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Cache-Control':'no-store',
};
const answer=(status:number,data:unknown={})=>Response.json(data,{status,headers});
Deno.serve(async (req)=>{
  if(req.method==='OPTIONS')return new Response(null,{headers});
  if(req.method!=='POST')return answer(405);
  if(Number(req.headers.get('content-length'))>2048)return answer(413);
  const raw=await req.text();
  if(raw.length>2048)return answer(413);
  let input:unknown;
  try{input=JSON.parse(raw)}catch{return answer(400)}
  try{
    const url=Deno.env.get('SUPABASE_URL')!;
    const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{
      auth:{persistSession:false,autoRefreshToken:false},
    });
    const files=service.storage.from(bucket);
    async function admin(){
      const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
      if(!token)return false;
      const {data,error}=await service.auth.getUser(token);
      if(error||!data.user)return false;
      const role=await service.from('user_roles').select('role').eq('user_id',data.user.id).eq('role','admin').maybeSingle();
      return !role.error && role.data?.role==='admin';
    }
    async function read():Promise<Snapshot>{
      const list=await files.list('versions',{limit:1,sortBy:{column:'name',order:'desc'}});
      if(list.error){
        if(/^bucket not found$/i.test(list.error.message))return {revision:0,settings:initial};
        throw list.error;
      }
      if(!list.data?.length)return {revision:0,settings:initial};
      const filename=list.data[0].name;
      if(!/^\d{12}\.json$/.test(filename))throw Error('Unexpected revision');
      const file=await files.download('versions/'+filename);
      if(file.error||!file.data)throw Error('Read error');
      const record=JSON.parse(await file.data.text());
      if(!Number.isSafeInteger(record?.revision)||key(record.revision)!==filename||!valid(record.settings)) throw Error('Invalid data');
      return {revision:record.revision,settings:record.settings};
    }
    async function append(next:Snapshot){
      if(next.revision===1){
        const {data,error}=await service.storage.getBucket(bucket);
        if(error||!data){
          const created=await service.storage.createBucket(bucket,{public:false,fileSizeLimit:2048,allowedMimeTypes:['application/json']});
          if(created.error && !(await service.storage.getBucket(bucket)).data)throw created.error;
        }
      }
      const saved=await files.upload('versions/'+key(next.revision), JSON.stringify(next),{
        upsert:false,contentType:'application/json',cacheControl:'0',
      });
      if(!saved.error)return true;
      if((await read()).revision>=next.revision)return false;
      throw saved.error;
    }
    const result=await processRequest(input,{admin,read,append});
    return answer(result.status,result.data);
  }catch{return answer(503,{error:'Appearance storage unavailable'})}
});
