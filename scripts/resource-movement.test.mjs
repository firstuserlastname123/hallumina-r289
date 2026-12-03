import assert from 'node:assert/strict';
import test from 'node:test';
import {nativeEventMovement} from './lib/resource-movement.mjs';
const previous={tick:504,location:{x:3090,z:3250,level:0}},location={x:2008,z:4764,level:0};
const row={tick:505,from:previous.location,to:location,source:'macro_event_mime.rs2',aborted:false};
test('native Mime arrival is attributable before the next controller scan',()=>assert(nativeEventMovement({4:{teleports:[row]}},4,previous,location,505)));
test('Mime return retains its native entry name after a shared chat procedure',()=>assert(nativeEventMovement({4:{teleports:[{...row,source:'chat.rs2',script:'[label,mime_random_emote]'}]}},4,previous,location,505)));
test('unobserved and other-character jumps stay refused',()=>{assert(!nativeEventMovement({},4,previous,location,505));assert(!nativeEventMovement({3:{teleports:[row]}},4,previous,location,505));});
test('old, unrelated, aborted and wrong-destination receipts cannot excuse movement',()=>{
 for(const change of [{tick:503},{source:'woodcutting.rs2'},{aborted:true},{to:{...location,x:2500}},{from:{...previous.location,x:3200}}])assert(!nativeEventMovement({4:{teleports:[{...row,...change}]}},4,previous,location,505));
});
