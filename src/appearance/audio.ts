export function cue(name:'touch'|'celebrate'|'done',volume=.32) {
  const note=new Audio('/appearance/'+name+'.mp3');
  note.volume=volume;
  void note.play().catch(()=>{});
}
