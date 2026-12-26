import {header,footer,sharedCss} from './site-ui.js';

const MEMBERSHIP_FEE_PATHS=new Set(['/membership','/membership/join','/membership/payment']);
export function addMembershipFeeNotice(html,path){
 if(!MEMBERSHIP_FEE_PATHS.has(path)||html.includes('id="wdn-membership-fee"'))return html;
 const payment=path==='/membership/payment';
 const notice='<section id="wdn-membership-fee" aria-label="رسوم العضوية" style="margin:16px 0;padding:16px 20px;background:#eef4ff;color:#102746;border:1px solid #b6c8e5;border-inline-start:5px solid #d4af37;border-radius:14px;line-height:1.8">'+
  '<h2 style="margin:0 0 6px;font-size:1.15rem;color:#102746">رسوم العضوية الجديدة</h2>'+
  '<p style="margin:0">الاشتراك الشهري: <strong>10,000 جنيه سوداني</strong><br>السداد المقدم لثلاثة أشهر: <strong>30,000 جنيه سوداني</strong></p>'+
  '<p style="margin:8px 0 0">'+(payment?'عند إرسال إثبات سداد العضوية الجديدة، أدخل رقم الطلب والهاتف والمبلغ ومرجع العملية وأرفق الإيصال إن توفر.':'قدّم طلبك واحتفظ برقمه، ثم أرسل إثبات السداد من <a href="/membership/payment" style="color:#123d91;text-decoration:underline">بوابة إشعار الدفع</a>.')+'</p>'+
  '<p style="margin:8px 0 0;font-size:.9rem">لا يُعد إرسال الطلب أو إشعار الدفع اعتماداً للعضوية؛ تتم مراجعة السداد والطلب من إدارة النادي.</p></section>';
 if(/<form\b/i.test(html))return html.replace(/<form\b/i,notice+'<form');
 if(!payment&&/<section\s+class="success-box">/i.test(html))return html.replace(/(<div class="big-no">[^<]*<\/div>)/i,'$1'+notice);
 return html;
}

export const FORM_PATHS=new Set(['/membership','/membership/join','/membership/track','/membership/payment','/track-membership','/staff-login','/login','/staff-recover','/forgot-account']);
export function polishForms(html,path){
 html=html.replace(/<header\b[^>]*>[\s\S]*?<\/header>/i,'').replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/i,'');
 html=html.replace(/<body([^>]*)>/i,'<body$1>'+header(path)).replace('</body>',footer()+'</body>');
 html=html.replace(/<main([^>]*)>/i,(_,attrs)=>'<main id="wdn-main" tabindex="-1"'+String(attrs||'').replace(/\s(?:id|tabindex)=("[^"]*"|'[^']*'|[^\s>]+)/gi,'')+'>');
 if(['/membership','/membership/join'].includes(path)){
  html=html.replace(/<section\b[^>]*><h2[^>]*>متابعة إجراءات العضوية<\/h2>[\s\S]*?<\/section>/g,'');
  html=html.replace(/<section class="wdn71-public">[\s\S]*?<\/section>/g,'');
  html=html.replace('إشعارات الطلب تلقائية','احتفظ برقم طلبك').replace('بعد إرسال الطلب، ستتابع الإدارة حالته وسيصل أي تحديث إلى رقم الهاتف المسجل دون أي خطوة إضافية منك.','بعد إرسال الطلب، يمكنك متابعة حالته برقم الطلب والهاتف المسجل من صفحة المتابعة.');
 }
 if(['/login','/staff-login'].includes(path)){
  html=html.replace(/<p[^>]*>\s*<a href="\/forgot-account">[^<]*<\/a>\s*<\/p>/g,'');
  html=html.replace('<h2>حساب الصلاحيات</h2>','<h2>دخول المسؤولين</h2>');
 }
 html=html.replaceAll('href="/club"','href="/"');
 const css=sharedCss+'html,body{margin:0!important;padding:0!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow-x:clip!important}html{position:static!important;inset:auto!important;transform:none!important}body{display:block!important;position:static!important;inset:auto!important;top:auto!important;right:auto!important;bottom:auto!important;left:auto!important;transform:none!important;translate:none!important;scale:none!important;rotate:none!important;width:100%!important;max-width:100%!important;min-width:0!important;overflow-x:clip!important;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial;line-height:1.8}.wdn-header,.wdn-footer{width:100%;max-width:100%;box-sizing:border-box}main{min-width:0}input:not([type=checkbox]):not([type=radio]),textarea,select,button{width:100%!important;max-width:100%!important;min-width:0!important;box-sizing:border-box!important;margin-inline:0!important;left:auto!important;right:auto!important;transform:none!important}input:not([type=checkbox]):not([type=radio]),textarea,select{font-size:16px}button{min-height:44px}.grid2>*{min-width:0}main img{max-width:100%}@media(max-width:620px){.grid2,.form .grid2{grid-template-columns:1fr!important}main{width:calc(100% - 28px)!important;margin:24px auto!important}.form-card{padding:20px!important}.hero.compact h1{font-size:29px}.sub-actions{display:flex;flex-wrap:wrap;gap:14px}}';
 html=addMembershipFeeNotice(html,path);
 return html.replace('</head>','<style id="wdn-site-ui">'+css+'</style></head>');
}
