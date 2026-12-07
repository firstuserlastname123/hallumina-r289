// Read-only private intent validation after acknowledged native logout.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
assert.deepEqual(JSON.parse(fs.readFileSync('../playerbot-disposable.json')),{schemaVersion:1});
const at=f=>import(pathToFileURL(`${process.cwd()}/src/hallumina/${f}.ts`));
const {ActivityAssignments}=await at('ActivityAssignments'),{AutonomousPlans}=await at('AutonomousPlans');
const ids=JSON.parse(fs.readFileSync('../resource-test-identities.json')),assignments=new ActivityAssignments(),plans=new AutonomousPlans();
let goals=0,blocked=0,dependencies=0;
for(const id of ids){const assignment=assignments.read(id),plan=plans.read(id);assert(assignment&&plan,'missing_private_intent');if(plan.goal)goals++;if(plan.stage==='blocked')blocked++;dependencies+=plan.dependencies.length;}
console.log(JSON.stringify({result:'PASS',characters:ids.length,validatedActivityAssignments:ids.length,validatedPrivatePlans:ids.length,goals,blocked,dependencies,noWrites:true}));
