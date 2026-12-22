import test from 'node:test';
import assert from 'node:assert/strict';
import { appearanceAttrs, designs, effects, original, readRevision, sameLook, scene, seasons, withSeason } from '../src/appearance/model.ts';

test('default adds no styling and snow can be used independently',()=>{
  for(const effect of ['none','snow'] as const) {
    const a={...original,effect};
    assert.equal(scene(a),null);
    assert.ok(Object.values(appearanceAttrs(a)).every(v=>v===undefined));
  }
});
test('all styles can mix with all scenes and effects without editing the saved object',()=>{
  for(const design of designs) for(const season of seasons) for(const effect of effects) {
    const saved={...original,design};
    const draft={...withSeason(saved,season),effect};
    assert.equal(readRevision({revision:2,settings:draft}).settings.design,design);
    assert.equal(saved.effect,'none');
    assert.equal(draft.holiday,season==='winter');
    assert.ok(sameLook(draft,{...draft}));
    if(season!=='none')assert.equal(scene(draft),season);
  }
  assert.equal(scene({...withSeason(original,'winter'),holiday:false}),'park');
  assert.equal(withSeason(withSeason(original,'summer'),'none').music,false);
});
test('malformed themes never become CSS or resource paths',()=>{
  for(const settings of [null,{...original,season:'../../test'},{...original,density:7},{...original,holiday:true}])
    assert.throws(()=>readRevision({revision:0,settings}));
});
