export function toPaise(value){
 const s=String(value)
 if(!/^\d+(\.\d{1,2})?$/.test(s))return 0
 const [whole,fraction='']=s.split('.')
 return Number(whole)*100+Number(fraction.padEnd(2,'0'))
}

export function initialPaymentPayload(form){
 const f=new FormData(form),v=k=>String(f.get('initial_'+k)||'').trim()
 if(!f.has('initial_enabled'))return {}
 const schedule=v('schedule')
 return {payment_details:{fee:{title:v('title'),agreed_amount:v('amount'),payment_schedule:schedule,first_due_date:v('due')||null,installment_amount:v('installment')||null,custom_installments:schedule==='custom'?f.getAll('initial_custom_amount').map((amount,i)=>({amount,due_date:f.getAll('initial_custom_date')[i]})):[],notes:v('notes')||null},advance:f.has('initial_advance')?{amount:v('advance_amount'),payment_method:v('method'),payment_date:v('date'),transaction_reference:v('reference')||null,idempotency_key:v('key')}:null}}
}
