import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detect,full,homography,movement,valid,type Quad} from '../src/components/scanner/vision.ts';

const sheet:Quad=[{x:.17,y:.08},{x:.82,y:.17},{x:.92,y:.86},{x:.08,y:.94}];
function picture(q:Quad,shadow=false) {
  const w=310,h=380, data=new Uint8ClampedArray(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const inside=q.every((p,i)=>{
      const b=q[(i+1)%4];
      return (b.x-p.x)*(y/h-p.y)-(b.y-p.y)*(x/w-p.x)>=0;
    });
    const ink=inside && x>85 && x<213 && y>88 && y<311 && y%18<3;
    const value=ink ? 38 : inside ? 238-(shadow?110*x/w:0) : 56+((x+y)%7);
    data.fill(value,4*(y*w+x),4*(y*w+x)+3);
  }
  return detect(data,w,h);
}
test('sheet corners with text and a shadow, sufficiently framed for automatic capture',()=>{
  for(const shadow of [true,false]){
    const result=picture(sheet,shadow);
    assert.ok(result?.stableCandidate);
    assert.ok(movement(result.quad,sheet)<.017);
  }
});
test('a blank frame and a full-bleed scan should not trigger a shutter',()=>{
  assert.equal(detect(new Uint8ClampedArray(100*100*4),100,100),null);
  assert.ok(!picture(full)?.stableCandidate);
});
test('small or cropped documents need manual capture',()=>{
  assert.ok(!picture(sheet.map(p=>({x:p.x*.46,y:p.y*.46})) as Quad)?.stableCandidate);
  assert.ok(!picture([{x:0,y:.05},...sheet.slice(1)] as Quad)?.stableCandidate);
});
test('perspective transform matches all four source corners and diagonal intersection',()=>{
  const [a,b,c,d,e,f,g,h]=homography(sheet,1,1);
  function project(x:number,y:number){
    return {x:(a*x+b*y+c)/(g*x+h*y+1),y:(d*x+e*y+f)/(g*x+h*y+1)};
  }
  assert.ok(movement(full.map(p=>project(p.x,p.y)) as Quad,sheet)<1e-8);
  const m=project(.5,.5);
  for(let i=0;i<2;i++){
    const p=sheet[i],q=sheet[i+2];
    assert.ok(Math.abs((q.x-p.x)*(m.y-p.y)-(q.y-p.y)*(m.x-p.x))<1e-8);
  }
});
test('crossed handles and zero-area crops are rejected',()=>{
  assert.equal(valid([sheet[0],sheet[2],sheet[1],sheet[3]]),false);
  assert.throws(()=>homography([sheet[0],sheet[0],sheet[1],sheet[2]],600,800));
});
