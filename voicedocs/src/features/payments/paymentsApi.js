import { get, post, patch } from '../clients/clientsApi'
export const paymentSummary = ({clientId,caseId}={}) => get(caseId ? '/cases/'+caseId+'/payments' : clientId ? '/clients/'+clientId+'/payments' : '/payments/summary')
export const createFee = data => post('/payments/fees',data)
export const recordPayment = data => post('/payments/transactions',data)
export const paymentHistory = (clientId,page=1,caseId) => get('/payments/transactions',{client_id:clientId,...(caseId?{case_id:caseId}:{}),page,page_size:10})
export const createExpense = data => post('/payments/expenses',data)
export const expenseHistory = ({clientId,caseId,page=1}) => get(caseId ? '/cases/'+caseId+'/expenses' : '/clients/'+clientId+'/expenses',{page})
export const reversePayment = (id,reason) => post('/payments/transactions/'+id+'/reverse',{reason})
export const allocateCredit = (id,data) => post('/payments/transactions/'+id+'/allocate-credit',data)
export const adjustFee = data => post('/payments/adjustments',data)
export const hearingHistory = (caseId,page=1) => get('/cases/'+caseId+'/hearings',{page})
export const createHearing = (caseId,data) => post('/cases/'+caseId+'/hearings',data)
export const updateHearing = (caseId,id,data) => patch('/cases/'+caseId+'/hearings/'+id,data)
export const confirmCompletion = caseId => post('/cases/'+caseId+'/payments/confirm-completion',{})

export const paymentTargets = ({clientId,caseId,kind,page=1,allFees=false}) => get('/payments/targets',{client_id:clientId,case_id:caseId,kind,...(allFees?{all_fees:true}:{page})})

export const financialReport = (kind,page=1,days=30) => get('/payments/'+kind,{page,...(kind==='upcoming'?{days}:{})})

export const adjustmentHistory = (id,page=1) => get('/payments/adjustments',{fee_agreement_id:id,page})
