// A controller counter can lag a native script's teleport by one world turn.
// Require an observed event-script receipt, matching time and both endpoints.
export function nativeEventMovement(receipts,character,previous,location,tick){
 const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
 return (receipts[character]?.teleports??[]).some(r=>
  !r.aborted&&/(?:macro|random|mime|maze)/i.test((r.script??'')+' '+(r.source??''))&&
  r.tick>=previous.tick&&r.tick<=tick&&
  r.from.level===previous.location.level&&r.to.level===location.level&&
  distance(r.from,previous.location)<=2*(r.tick-previous.tick+1)&&
  distance(r.to,location)<=2*(tick-r.tick+1));
}
