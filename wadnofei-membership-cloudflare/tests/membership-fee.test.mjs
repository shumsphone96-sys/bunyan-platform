import test from 'node:test';
import assert from 'node:assert/strict';
import {addMembershipFeeNotice,polishForms} from '../site-forms.js';
const form='<main><form method="post"><input name="phone"><button>إرسال</button></form></main>';
test('registration displays both amounts before submission without changing fields',()=>{const out=addMembershipFeeNotice(form,'/membership');assert.match(out,/10,000 جنيه سوداني/);assert.match(out,/30,000 جنيه سوداني/);assert.match(out,/href="\/membership\/payment"/);assert.ok(out.indexOf('wdn-membership-fee')<out.indexOf('<form'));assert.ok(out.includes(form.slice(6,-7)));assert.equal(addMembershipFeeNotice(out,'/membership'),out)});
test('payment explains the manual receipt and approval',()=>{const out=addMembershipFeeNotice(form,'/membership/payment');assert.match(out,/30,000/);assert.match(out,/مرجع العملية/);assert.match(out,/لا يُعد إرسال الطلب أو إشعار الدفع اعتماداً/)});
test('success page retains application number and offers payment',()=>{const s='<section class="success-box"><div class="big-no">WDN-REQ-00001</div></section>';const out=addMembershipFeeNotice(s,'/membership');assert.match(out,/WDN-REQ-00001/);assert.match(out,/href="\/membership\/payment"/)});
test('does not alter staff login, tracking or unrelated pages',()=>{for(const p of ['/staff-login','/membership/track','/club-admin'])assert.equal(addMembershipFeeNotice(form,p),form)});
test('integrated form rendering provides one notice and retains input name',()=>{const html='<html><head></head><body>'+form+'</body></html>';const out=polishForms(html,'/membership');assert.equal((out.match(/id="wdn-membership-fee"/g)||[]).length,1);assert.match(out,/name="phone"/)});
