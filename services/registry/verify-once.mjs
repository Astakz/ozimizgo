// One release check only. No accounts, phone numbers, browser sessions or real IDs.
// No response body, URL parameters, request values or response values are printed.
import {requestLookup, requestStats} from './supabase/functions/debtor-registry/tekser.ts';
async function check(label, probe){
  let status = 0, json = false;
  try {
    await probe(async (url, options)=>{
      const res = await fetch(url,options);
      status=res.status;json=(res.headers.get('content-type')||'').includes('json');
      return res;
    });
    console.log('REGISTRY_SMOKE',label,status,json,'schema-valid');
  } catch(e) {
    const code=e?.cause?.code;
    console.log('REGISTRY_SMOKE',label,status,json,/^[A-Z0-9_]{1,50}$/.test(code)?code:e?.name==='TimeoutError'?'timeout':'invalid-or-unavailable');
  }
}
await Promise.all([
  check('national',send=>requestStats(send)),
  check('SR14',send=>requestLookup('1'.padStart(12,'0'),send)),
]);
