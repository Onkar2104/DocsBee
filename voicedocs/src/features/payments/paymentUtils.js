export function toPaise(value){
 const s=String(value)
 if(!/^\d+(\.\d{1,2})?$/.test(s))return 0
 const [whole,fraction='']=s.split('.')
 return Number(whole)*100+Number(fraction.padEnd(2,'0'))
}

export function hasPaymentInput(form){
 const data=new FormData(form)
 return ['initial_amount','initial_advance_amount','initial_installment','initial_notes','initial_advance_notes'].some(name=>String(data.get(name)||'').trim()!=='')||data.getAll('initial_custom_amount').some(value=>String(value).trim()!=='')
}

export function validatePaymentFields(form){
 const data=new FormData(form),value=name=>String(data.get('initial_'+name)||'').trim()
 const amount=value('amount'),received=value('advance_amount'),schedule=value('schedule')||'once',installment=value('installment')
 const validMoney=v=>/^\d+(?:\.\d{1,2})?$/.test(v)&&Number.isFinite(Number(v))&&Number(v)>=0&&toPaise(v)<=99999999999999
 if(amount&&!validMoney(amount))return {field:'amount',message:'Enter legal fees as a valid amount with up to two decimal places.'}
 if(received&&(!validMoney(received)||Number(received)<=0))return {field:'advance_amount',message:'Enter the amount received as a positive amount with up to two decimal places.'}
 if(received&&!value('date'))return {field:'date',message:'Enter a valid payment date in DD-MM-YYYY format.'};if(received&&value('date')>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'}))return {field:'date',message:'Payment date cannot be in the future.'}
 if(received&&!value('method'))return {field:'method',message:'Select a payment method for the amount received.'}
 if(amount&&['once','monthly'].includes(schedule)&&!value('due'))return {field:'due',message:'Enter the first due date for the fee schedule.'}
 if(['monthly','hearing_fixed','hearing_additional'].includes(schedule)&&amount&&(!installment||!validMoney(installment)||Number(installment)<=0))return {field:'installment',message:'Enter a valid installment amount.'}
 if(schedule==='custom'&&amount){const amounts=data.getAll('initial_custom_amount').map(String);const dates=data.getAll('initial_custom_date').map(String);if(!amounts.length||amounts.some((x,i)=>!validMoney(x)||Number(x)<=0||!dates[i]))return {field:'custom',message:'Complete each custom installment amount and due date.'};if(amounts.reduce((sum,x)=>sum+toPaise(x),0)!==toPaise(amount))return {field:'custom',message:'Custom installments must add up to the agreed legal fees.'}}
 return ''
}

export function initialPaymentPayload(form,{alwaysOpen=false}={}){
 const f=new FormData(form),v=k=>String(f.get('initial_'+k)||'').trim()
 const amount=v('amount'),received=v('advance_amount')
 if(!alwaysOpen&&!f.has('initial_enabled'))return {}
 if(alwaysOpen&&!amount&&!received)return {}
 const schedule=v('schedule')||'once'
 const fee=amount?{title:v('title')||'Legal fees',agreed_amount:amount,payment_schedule:schedule,first_due_date:v('due')||null,installment_amount:v('installment')||null,custom_installments:schedule==='custom'?f.getAll('initial_custom_amount').map((value,index)=>({amount:value,due_date:f.getAll('initial_custom_date')[index]})).filter(row=>row.amount&&row.due_date):[],notes:v('notes')||null}:null
 const advance=received?{amount:received,payment_method:v('method'),payment_date:v('date'),transaction_reference:v('reference')||null,idempotency_key:v('key')||crypto.randomUUID(),notes:v('advance_notes')||null}:null
 return fee||advance?{payment_details:{fee,advance}}:{}
}
