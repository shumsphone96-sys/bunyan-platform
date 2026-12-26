// All approval routes use this transaction. Existing member numbers and expiry dates are preserved.
export const INITIAL_FEE_SDG = 30000;
export const INITIAL_TERM_MONTHS = 3;
const PAYMENT_REQUIRED = 'اعتماد العضوية الجديدة يتطلب إثبات سداد معتمداً بقيمة 30,000 جنيه سوداني على الأقل.';
const paidForApplication = `EXISTS(SELECT 1 FROM club_payment_submissions p
  WHERE p.application_id=a.id AND p.application_no=a.application_no
    AND p.phone=a.phone AND p.status='approved' AND p.currency='SDG'
    AND typeof(p.amount) IN ('real','integer') AND p.amount>=${INITIAL_FEE_SDG}
    AND NULLIF(TRIM(p.reviewed_by),'') IS NOT NULL
    AND NULLIF(TRIM(p.reviewed_at),'') IS NOT NULL)`;
// A single verified receipt is required: never add duplicate submissions or convert foreign currency implicitly.
const eligible = `EXISTS(SELECT 1 FROM applications a WHERE a.id=? AND
  (a.status='approved' OR (a.status='pending' AND ${paidForApplication})))`;

export function firstTermExpiry(now) {
  const date = new Date(now);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()+INITIAL_TERM_MONTHS);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,0)).getUTCDate();
  date.setUTCDate(Math.min(day,lastDay));
  return date.toISOString();
}

export async function approveMembership(db, id, actor, note='') {
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('INVALID_APPLICATION');
  const appCols = await columns(db,'applications');
  const memberCols = await columns(db,'members');
  const requiredApp=['member_id','review_stage','admin_note','decided_at','updated_at','reviewed_at'];
  const requiredMember=['application_id','qr_token','approved_at','created_at','membership_expires_at','card_issued_at'];
  if(requiredApp.some(name=>!appCols.has(name))||requiredMember.some(name=>!memberCols.has(name))){
    throw new Error('MEMBERSHIP_SCHEMA_OUTDATED');
  }
  const indexes=(await db.prepare("PRAGMA index_list(members)").all()).results.map(x=>x.name);
  if(!indexes.includes('wdn_one_member_per_application'))throw new Error('MEMBERSHIP_CONSTRAINT_MISSING');
  const ap = await db.prepare('SELECT * FROM applications WHERE id=?').bind(id).first();
  if (!ap) return {status:404, error:'طلب العضوية غير موجود.'};
  if (!['pending','approved'].includes(ap.status)) return {status:409,error:'لا يمكن اعتماد طلب مرفوض من مسار إصدار البطاقة.'};
  const linked = (await db.prepare('SELECT * FROM members WHERE application_id=? OR id=?').bind(id,Number(ap.member_id || 0)).all()).results;
  if (linked.length > 1 || (linked[0]?.application_id && Number(linked[0].application_id)!==id)) return {status:409,error:'توجد روابط عضوية متعارضة؛ يلزم مراجعتها دون حذف أي سجل.'};
  if (ap.status === 'approved' && !linked.length) return {status:409,error:'طلب معتمد دون سجل عضوية مرتبط؛ يلزم مراجعته قبل إصدار رقم آخر.'};
  if (ap.status === 'pending') {
    const payment = await db.prepare(`SELECT 1 ok FROM applications a WHERE a.id=? AND ${paidForApplication}`).bind(id).first();
    if (!payment) return {status:409,error:PAYMENT_REQUIRED};
  }
  // Re-check eligibility inside the atomic batch: a payment may be withdrawn after the preflight.
  // Existing duplicates stop approval. Never delete or merge personal data automatically.
  const token = crypto.randomUUID().replaceAll('-','');
  const temporary = 'WDN-TMP-' + token;
  const now = new Date().toISOString();
  const expiry = firstTermExpiry(now);
  const values = {
    member_no:temporary, full_name:ap.full_name, phone:ap.phone || '',
    birth_date:ap.birth_date || ap.dob || '', address:ap.address || '',
    occupation:ap.occupation || ap.job || '', membership_type:ap.membership_type || ap.member_type || '',
    status:'active', joined_at:now, application_id:id, qr_token:token,
    approved_at:now, created_at:now, membership_expires_at:expiry, card_issued_at:now,
    name:ap.full_name, dob:ap.birth_date || ap.dob || '', job:ap.occupation || ap.job || '',
    member_type:ap.membership_type || ap.member_type || '', photo_key:ap.photo_key || null, notes:ap.notes || ''
  };
  const names = Object.keys(values).filter(name=>memberCols.has(name));
  const statements = [
    db.prepare(`UPDATE members SET application_id=? WHERE id=? AND (application_id IS NULL OR application_id=?) AND ${eligible}`).bind(id,Number(ap.member_id||0),id,id),
    db.prepare(`INSERT INTO members(${names.join(',')}) SELECT ${names.map(()=>'?').join(',')} FROM applications a WHERE a.id=? AND a.status='pending' AND ${paidForApplication} AND NOT EXISTS(SELECT 1 FROM members WHERE application_id=a.id)`)
      .bind(...names.map(name=>values[name]),id),
    db.prepare(`UPDATE members SET member_no='WDN-'||printf('%05d',id) WHERE member_no=? AND application_id=? AND ${eligible}`).bind(temporary,id,id),
    db.prepare(`UPDATE members SET qr_token=COALESCE(NULLIF(qr_token,''),?),approved_at=COALESCE(approved_at,?),card_issued_at=COALESCE(card_issued_at,?) WHERE application_id=? AND ${eligible}`).bind(token,now,now,id,id),
    db.prepare(`UPDATE applications SET member_id=(SELECT id FROM members WHERE application_id=?),status='approved',review_stage='approved',admin_note=?,decided_at=COALESCE(decided_at,?),reviewed_at=COALESCE(reviewed_at,?),updated_at=? WHERE id=? AND status IN ('pending','approved') AND EXISTS(SELECT 1 FROM members WHERE application_id=?) AND ${eligible}`).bind(id,note,now,now,now,id,id,id),
    db.prepare(`INSERT INTO club_audit_log(actor,action,entity_type,entity_id,details) SELECT ?,'approve','application',?,'Membership linked; member number preserved' WHERE EXISTS(SELECT 1 FROM applications WHERE id=? AND status='approved') AND NOT EXISTS(SELECT 1 FROM club_audit_log WHERE action='approve' AND entity_type='application' AND entity_id=?)`).bind(actor.username,String(id),id,String(id))
  ];
  await db.batch(statements);
  const outcome = await db.prepare('SELECT status FROM applications WHERE id=?').bind(id).first();
  if (outcome?.status !== 'approved') return {status:409,error:PAYMENT_REQUIRED};
  const member = await db.prepare('SELECT id,member_no,qr_token,status,membership_expires_at FROM members WHERE application_id=?').bind(id).first();
  if (!member?.qr_token) throw new Error('APPROVAL_NOT_COMMITTED');
  return {status:200, member, changed:ap.status!=='approved'};
}
async function columns(db,table) {
  return new Set((await db.prepare(`PRAGMA table_info(${table})`).all()).results.map(x=>x.name));
}

