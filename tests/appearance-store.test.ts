import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,key,processRequest,valid,type Snapshot} from '../supabase/functions/site-appearance/store.ts';
import {original,designs,seasons,effects,withSeason} from '../src/appearance/model.ts';
test('server accepts all combinations and rejects arbitrary fields or URLs',()=>{
  assert.deepEqual(initial,original);
  for(const design of designs)for(const season of seasons)for(const effect of effects)
    assert.ok(valid({...withSeason({...original,design},season),effect}));
  for(const invalid of [null,{}, {...original,css:'extra'}, {...original,design:'url'}, {...original,season:null},
    {...original,effect:'fog'}, {...original,holiday:true},{...original,density:0},{...original,music:true}])
    assert.equal(valid(invalid),false);
});
test('anonymous reads, server role checks, first save, concurrent admin edits and restoring original',async()=>{
  const versions=new Map<string,Snapshot>();
  const server={
    admin:async()=>false,
    read:async()=>versions.get(key(versions.size))??{revision:0,settings:initial},
    append:async(s:Snapshot)=>{const path=key(s.revision);if(versions.has(path))return false;versions.set(path,s);return true}
  };
  const read=()=>processRequest({action:'read'},server);
  const save={action:'save',revision:0,settings:{...initial,effect:'snow'}};
  assert.deepEqual((await read()).data,{revision:0,settings:initial});
  assert.equal((await processRequest({...save,admin:true},server)).status,403);
  assert.equal((await processRequest({action:'check'},server)).status,403);
  assert.equal(versions.size,0);
  server.admin=async()=>true;
  assert.equal((await processRequest({action:'check'},server)).status,200);
  assert.equal((await processRequest({...save,revision:-1},server)).status,400);
  assert.equal((await processRequest({...save,settings:{...initial,extra:true}},server)).status,400);
  const replies=await Promise.all([processRequest(save,server),processRequest(save,server)]);
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
  assert.equal((await processRequest(save,server)).status,409);
  assert.deepEqual((await read()).data,{revision:1,settings:save.settings});
  assert.equal((await processRequest({...save,revision:1,settings:initial},server)).status,200);
  assert.deepEqual((await read()).data,{revision:2,settings:initial});
});
