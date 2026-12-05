import assert from 'node:assert/strict';
import test from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {lazyWorkspace} from '../dist/admin/lazy-workspace.js';

const root = () => ({hidden:true,setAttribute(){},removeAttribute(){}});

test('loads only on demand and a delayed response cannot reopen a view after leaving it', async () => {
  let release,loads=0;
  const pending=new Promise(resolve=>release=resolve),renders=[];
  const workspace=lazyWorkspace({root:root(),views:['calendar','analytics'],load:()=>{loads++;return pending;},onError:error=>{throw error;}});
  workspace.render('all');await setImmediate();assert.equal(loads,0);
  workspace.render('calendar');await setImmediate();assert.equal(loads,1);
  workspace.hide();release({render:view=>renders.push(view),hide(){}});await setImmediate();assert.deepEqual(renders,[]);
  workspace.render('analytics');assert.deepEqual(renders,['analytics']);assert.equal(loads,1);
});

test('uses the latest requested view and retries a failed module load', async () => {
  let loads=0;const failures=[],renders=[];
  const workspace=lazyWorkspace({root:root(),views:['calendar','analytics'],load:async()=>{
    if(++loads===1)throw new Error('Temporary network error');return {render:view=>renders.push(view),hide(){}};
  },onError:error=>failures.push(error.message)});
  workspace.render('calendar');await setImmediate();assert.equal(failures.length,1);
  workspace.render('calendar');workspace.render('analytics');await setImmediate();
  assert.deepEqual(renders,['analytics']);assert.equal(loads,2);
});
