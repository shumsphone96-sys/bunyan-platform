import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixture.mjs';
import {firstTermExpiry} from '../membership-lifecycle.js';

const route='/applications/1/approve';
const attempts=[
  {name:'unreviewed', status:'pending'},
  {name:'rejected',status:'rejected'},
  {name:'underpaid',amount:29999},
  {name:'foreign currency',currency:'USD'},
  {name:'wrong phone',phone:'249900000000'},
  {name:'wrong reference to application',application_no:'WDN-REQ-99999'},
  {name:'missing reviewer',reviewed_by:''},
  {name:'missing review date',reviewed_at:''}
];
async function receiptFixture(t){
  const f=await fixture(t);const {cookie}=f.staff();
  assert.equal((await f.call('/membership',{method:'POST',body:f.join})).res.status,201);
  const ap=f.sql.prepare('SELECT * FROM applications').get();
  function receipt(overrides={}){
    const p={application_id:ap.id,application_no:ap.application_no,phone:ap.phone,payment_method:'bankak',currency:'SDG',amount:30000,status:'approved',reviewed_by:'finance-fixture',reviewed_at:new Date().toISOString(),...overrides};
    return f.sql.prepare(`INSERT INTO club_payment_submissions(${Object.keys(p).join(',')}) VALUES(${Object.keys(p).map(()=>'?').join(',')})`).run(...Object.values(p));
  }
  return {...f,cookie,receipt,approve:()=>f.call(route,{method:'POST',cookie,body:{}})};
}
for(const {name,...fields} of attempts)test('no membership approval: '+name,async t=>{
  const f=await receiptFixture(t);f.receipt(fields);
  assert.equal((await f.approve()).res.status,409);
  assert.equal(f.sql.prepare('SELECT COUNT(*) c FROM members').get().c,0);
  assert.equal(f.sql.prepare('SELECT status FROM applications').get().status,'pending');
});
test('duplicate insufficient receipts do not add up to first subscription',async t=>{
  const f=await receiptFixture(t);f.receipt({amount:15000});f.receipt({amount:15000});
  assert.equal((await f.approve()).res.status,409);
});
test('approved old membership stays valid without a receipt and retains same expiry and card',async t=>{
  const f=await receiptFixture(t);f.receipt();
  assert.equal((await f.approve()).res.status,303);
  const original=f.sql.prepare('SELECT * FROM members').get();
  f.sql.exec("DELETE FROM club_payment_submissions; UPDATE members SET membership_expires_at='2027-12-31T00:00:00.000Z'");
  assert.equal((await f.approve()).res.status,303);
  const after=f.sql.prepare('SELECT * FROM members').get();
  assert.equal(after.member_no,original.member_no);
  assert.equal(after.qr_token,original.qr_token);
  assert.equal(after.membership_expires_at,'2027-12-31T00:00:00.000Z');
  assert.equal(f.sql.prepare('SELECT COUNT(*) c FROM members').get().c,1);
});
test('payment withdrawn between preflight and batch prevents all membership changes',async t=>{
  const f=await receiptFixture(t);f.receipt();
  const batch=f.db.batch.bind(f.db);
  f.db.batch=async statements=>{
    if(statements.some(s=>s.q?.includes('Membership linked'))){
      f.sql.exec("UPDATE club_payment_submissions SET status='rejected'");
    }
    return batch(statements);
  };
  assert.equal((await f.approve()).res.status,409);
  assert.equal(f.sql.prepare('SELECT COUNT(*) c FROM members').get().c,0);
  assert.equal(f.sql.prepare("SELECT COUNT(*) c FROM club_audit_log WHERE action='approve'").get().c,0);
});
test('three calendar months clamp to the last day of the destination month',()=>{
  assert.equal(firstTermExpiry('2026-11-30T12:00:00.000Z'),'2027-02-28T12:00:00.000Z');
  assert.equal(firstTermExpiry('2027-11-30T12:00:00.000Z'),'2028-02-29T12:00:00.000Z');
});
