const KEY='controleCartoes_v1';
const today=()=>new Date().toISOString().slice(0,10);
const monthNow=()=>new Date().toISOString().slice(0,7);
let db=load();
function load(){try{return JSON.parse(localStorage.getItem(KEY))||{people:[],cards:[],purchases:[],payments:[],invoices:[]}}catch{return {people:[],cards:[],purchases:[],payments:[],invoices:[]}}}
function save(){localStorage.setItem(KEY,JSON.stringify(db));render()}
function id(){return crypto.randomUUID?crypto.randomUUID():String(Date.now()+Math.random())}
function money(v){return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function val(id){return document.getElementById(id).value}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function personName(pid){return db.people.find(x=>x.id===pid)?.name||'Pessoa removida'}
function cardName(cid){return db.cards.find(x=>x.id===cid)?.name||'Cartão removido'}
function sum(arr,fn){return arr.reduce((a,x)=>a+Number(fn(x)||0),0)}
function installmentValue(p){
  const count=Math.max(1,Number(p.installments)||1);
  return Math.floor((Number(p.amount)*100)/count)/100;
}
function installmentForMonth(p,month){
  const count=Math.max(1,Number(p.installments)||1),start=p.firstMonth||p.date?.slice(0,7);
  if(!start||!month)return 0;
  const [sy,sm]=start.split('-').map(Number),[y,m]=month.split('-').map(Number);
  const offset=(y-sy)*12+(m-sm);
  if(offset<0||offset>=count)return 0;
  const cents=Math.round(Number(p.amount)*100),base=Math.floor(cents/count),remainder=cents-base*count;
  return (base+(offset<remainder?1:0))/100;
}
function purchasesForPerson(pid){return sum(db.purchases.filter(x=>x.personId===pid),x=>x.amount)}
function paymentsForPerson(pid){return sum(db.payments.filter(x=>x.personId===pid),x=>x.amount)}
function debt(pid){return purchasesForPerson(pid)-paymentsForPerson(pid)}
function cardPurchases(cid,month){
  return sum(db.purchases.filter(x=>x.cardId===cid),p=>month?installmentForMonth(p,month):Number(p.amount));
}
function personMonthlyByCard(pid,month){
  return db.cards.map(c=>({card:c,amount:sum(db.purchases.filter(p=>p.personId===pid&&p.cardId===c.id),p=>installmentForMonth(p,month))}))
    .filter(x=>x.amount>0);
}
function renderMonthlyPerson(){
  const search=(document.getElementById('monthlyPersonSearch').value||'').trim().toLocaleLowerCase('pt-BR');
  const month=document.getElementById('monthlyDueMonth').value||monthNow();
  const target=db.people.find(p=>p.name.toLocaleLowerCase('pt-BR')===search)
    || (search ? db.people.find(p=>p.name.toLocaleLowerCase('pt-BR').includes(search)) : null);
  const result=document.getElementById('monthlyPersonResult');
  if(!search){result.innerHTML='<p class="muted">Digite o nome de uma pessoa para consultar quanto ela deve neste mês.</p>';return}
  if(!target){result.innerHTML='<p class="muted">Nenhuma pessoa encontrada com esse nome.</p>';return}
  const entries=db.purchases.filter(p=>p.personId===target.id)
    .map(p=>{
      const amount=installmentForMonth(p,month);
      const count=Math.max(1,Number(p.installments)||1);
      const start=p.firstMonth||p.date?.slice(0,7);
      const [sy,sm]=String(start||'').split('-').map(Number),[y,m]=month.split('-').map(Number);
      const installmentNumber=(y-sy)*12+(m-sm)+1;
      return {purchase:p,amount,count,installmentNumber};
    }).filter(x=>x.amount>0);
  const total=sum(entries,x=>x.amount);
  const byCard=db.cards.map(c=>({card:c,amount:sum(entries.filter(x=>x.purchase.cardId===c.id),x=>x.amount)})).filter(x=>x.amount>0);
  result.innerHTML=`
    <div class="monthly-total">
      <span>${esc(target.name)} · ${esc(month)}</span>
      <strong>${money(total)}</strong>
      <small>Valor que vence neste mês, somando as parcelas de todos os cartões.</small>
    </div>
    <div class="monthly-breakdown">
      <h4>Parcelas e compras previstas neste mês</h4>
      <div class="table-wrap monthly-table"><table><thead><tr><th>Compra</th><th>Cartão</th><th>Parcela</th><th>Valor no mês</th></tr></thead>
      <tbody>${entries.map(x=>`<tr><td>${esc(x.purchase.description)}</td><td>${esc(cardName(x.purchase.cardId))}</td><td>${x.installmentNumber}/${x.count}</td><td>${money(x.amount)}</td></tr>`).join('')||'<tr><td colspan="4">Nenhuma parcela ou compra prevista neste mês.</td></tr>'}
      <tr class="total-row"><td colspan="3"><b>Total a pagar no mês</b></td><td><b>${money(total)}</b></td></tr></tbody></table></div>
    </div>
    <div class="monthly-breakdown">
      <h4>Total por cartão</h4>
      <div class="table-wrap monthly-table"><table><thead><tr><th>Cartão</th><th>Valor no mês</th></tr></thead>
      <tbody>${byCard.map(x=>`<tr><td>${esc(x.card.name)}</td><td>${money(x.amount)}</td></tr>`).join('')||'<tr><td colspan="2">Sem valores neste mês.</td></tr>'}
      <tr class="total-row"><td><b>Total</b></td><td><b>${money(total)}</b></td></tr></tbody></table></div>
    </div>
    <div class="monthly-foot">Saldo devedor acumulado de todas as compras (todos os meses, menos pagamentos registrados): <b>${money(debt(target.id))}</b></div>`;
}
function invoiceFor(cid,month){return db.invoices.find(x=>x.cardId===cid&&x.month===month)}
function fillSelect(id,items,placeholder){const s=document.getElementById(id);const old=s.value;s.innerHTML=`<option value="">${placeholder}</option>`+items.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('');if(items.some(x=>x.id===old))s.value=old}
function render(){
  const datalist=document.getElementById('monthlyPeopleOptions');
  if(datalist)datalist.innerHTML=db.people.map(p=>`<option value="${esc(p.name)}"></option>`).join('');
  fillSelect('purchasePerson',db.people,'Selecione a pessoa');fillSelect('paymentPerson',db.people,'Selecione a pessoa');fillSelect('purchaseCard',db.cards,'Selecione o cartão');
  const totalPurchases=sum(db.purchases,x=>x.amount),totalPaid=sum(db.payments,x=>x.amount),totalInvoices=sum(db.invoices,x=>x.amount);
  document.getElementById('statPurchases').textContent=money(totalPurchases);
  document.getElementById('statInvoices').textContent=money(totalInvoices);
  document.getElementById('statPaid').textContent=money(totalPaid);
  document.getElementById('statDebt').textContent=money(sum(db.people,x=>Math.max(0,debt(x.id))));
  document.getElementById('peopleSummary').innerHTML=db.people.map(p=>`<tr><td>${esc(p.name)}</td><td>${money(purchasesForPerson(p.id))}</td><td>${money(paymentsForPerson(p.id))}</td><td class="${debt(p.id)>0?'negative':'positive'}">${money(debt(p.id))}</td></tr>`).join('')||empty(4);
  document.getElementById('cardSummary').innerHTML=db.cards.map(c=>{let bought=cardPurchases(c.id),inv=sum(db.invoices.filter(i=>i.cardId===c.id),i=>i.amount);return `<tr><td>${esc(c.name)}</td><td>${money(bought)}</td><td>${money(inv)}</td><td>${money(inv-bought)}</td></tr>`}).join('')||empty(4);
  document.getElementById('invoiceChecks').innerHTML=db.invoices.map(i=>{let c=cardName(i.cardId),b=cardPurchases(i.cardId,i.month),d=Number(i.amount)-b,ok=Math.abs(d)<.005;return `<div class="check ${ok?'ok':'warn'}"><strong>${esc(c)} · ${esc(i.month)}</strong><span>Fatura: ${money(i.amount)}</span><br><span>Compras: ${money(b)}</span><br><span>Diferença: <b>${money(d)}</b></span><br><small>${ok?'Conferido':'Verificar lançamentos'}</small></div>`}).join('')||'<p class="muted">Cadastre uma fatura para iniciar a conferência.</p>';
  renderPurchases();renderCards();renderPeople();renderPayments();
  if(document.getElementById('monthlyDueMonth')&&!document.getElementById('monthlyDueMonth').value)document.getElementById('monthlyDueMonth').value=monthNow();
  renderMonthlyPerson();
}
function empty(n){return `<tr><td colspan="${n}" class="muted">Nenhum registro cadastrado.</td></tr>`}
function renderPurchases(){
  let q=(val('purchaseSearch')||'').toLowerCase();
  let rows=db.purchases.filter(x=>(personName(x.personId)+' '+cardName(x.cardId)+' '+x.description).toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date));
  document.getElementById('purchaseTable').innerHTML=rows.map(x=>{
    const count=Math.max(1,Number(x.installments)||1),start=x.firstMonth||x.date?.slice(0,7);
    return `<tr><td>${x.date}</td><td>${esc(personName(x.personId))}</td><td>${esc(cardName(x.cardId))}</td><td>${esc(x.description)}</td><td>${money(x.amount)}</td><td>${count}x de ${money(installmentValue(x))}<br><small>Início: ${esc(start||'—')}</small></td><td><button class="action" onclick="removeItem('purchases','${x.id}')">Excluir</button></td></tr>`;
  }).join('')||empty(7)
}
function renderCards(){document.getElementById('cardsTable').innerHTML=db.cards.map(c=>{let bought=cardPurchases(c.id),invTotal=sum(db.invoices.filter(i=>i.cardId===c.id),i=>i.amount);return `<tr><td>${esc(c.name)}</td><td>${c.due||'—'}</td><td>${c.limit?money(c.limit):'—'}</td><td>${money(bought)}</td><td>${money(invTotal)}</td><td>${money(invTotal-bought)}</td><td><div class="row-actions"><button class="edit-action" onclick="editCard('${c.id}')">Editar cartão</button><button class="edit-action" onclick="editInvoice('${c.id}')">Editar fatura</button><button class="action" onclick="removeCard('${c.id}')">Excluir</button></div></td></tr>`}).join('')||empty(7)}
function renderPeople(){
  const yearSelect=document.getElementById('peopleYear');
  const currentYear=new Date().getFullYear();
  const years=new Set([currentYear]);
  db.purchases.forEach(p=>{
    const first=p.firstMonth||p.date?.slice(0,7);
    if(first){
      const startYear=Number(first.slice(0,4)),startMonth=Number(first.slice(5,7));
      const count=Math.max(1,Number(p.installments)||1);
      for(let n=0;n<count;n++){
        const d=new Date(startYear,startMonth-1+n,1);
        years.add(d.getFullYear());
      }
    }
  });
  const sorted=[...years].sort((a,b)=>a-b);
  const selected=yearSelect.value||String(currentYear);
  yearSelect.innerHTML=sorted.map(y=>`<option value="${y}">${y}</option>`).join('');
  yearSelect.value=sorted.includes(Number(selected))?selected:String(currentYear);
  const year=Number(yearSelect.value);
  const months=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
  document.getElementById('peopleYearHead').innerHTML=`<tr><th>Pessoa</th>${months.map(m=>`<th class="month-col">${m}</th>`).join('')}<th>Total do ano</th><th>Saldo devedor</th><th>Ação</th></tr>`;
  document.getElementById('peopleYearBody').innerHTML=db.people.map(p=>{
    const values=months.map((m,i)=>sum(db.purchases.filter(x=>x.personId===p.id),x=>installmentForMonth(x,`${year}-${String(i+1).padStart(2,'0')}`)));
    const annual=sum(values,x=>x);
    return `<tr><td><b>${esc(p.name)}</b></td>${values.map(v=>`<td class="num">${v>0?money(v):'—'}</td>`).join('')}<td class="num"><b>${money(annual)}</b></td><td class="num ${debt(p.id)>0?'negative':'positive'}">${money(debt(p.id))}</td><td><button class="action" onclick="removePerson('${p.id}')">Excluir</button></td></tr>`;
  }).join('')||`<tr><td colspan="16" class="muted">Nenhuma pessoa cadastrada.</td></tr>`;
}
function renderPayments(){document.getElementById('paymentsTable').innerHTML=db.payments.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(x=>`<tr><td>${x.date}</td><td>${esc(personName(x.personId))}</td><td>${esc(x.note||'—')}</td><td>${money(x.amount)}</td><td><button class="action" onclick="removeItem('payments','${x.id}')">Excluir</button></td></tr>`).join('')||empty(5)}
document.getElementById('personForm').addEventListener('submit',e=>{e.preventDefault();let name=val('personName').trim();if(!name)return;if(db.people.some(p=>p.name.toLowerCase()===name.toLowerCase()))return alert('Essa pessoa já está cadastrada.');db.people.push({id:id(),name});e.target.reset();save()});
document.getElementById('cardForm').addEventListener('submit',e=>{e.preventDefault();let name=val('cardName').trim(),month=val('invoiceMonth'),amount=Number(val('invoiceAmount'));let c=db.cards.find(x=>x.name.toLowerCase()===name.toLowerCase());if(!c){c={id:id(),name,limit:Number(val('cardLimit'))||0,due:Number(val('cardDue'))||0};db.cards.push(c)}else{c.limit=Number(val('cardLimit'))||c.limit;c.due=Number(val('cardDue'))||c.due}let old=invoiceFor(c.id,month);if(old)old.amount=amount;else db.invoices.push({id:id(),cardId:c.id,month,amount});e.target.reset();document.getElementById('invoiceMonth').value=monthNow();save()});
document.getElementById('purchaseForm').addEventListener('submit',e=>{
  e.preventDefault();
  if(!db.people.length||!db.cards.length)return alert('Cadastre pelo menos uma pessoa e um cartão.');
  const amount=Number(val('purchaseAmount')),installments=Number(val('purchaseInstallments')),firstMonth=val('firstInstallmentMonth');
  if(!Number.isInteger(installments)||installments<1||installments>120)return alert('Informe de 1 a 120 parcelas.');
  if(!firstMonth)return alert('Informe o mês da primeira fatura.');
  db.purchases.push({id:id(),personId:val('purchasePerson'),cardId:val('purchaseCard'),description:val('purchaseDescription').trim(),date:val('purchaseDate'),amount,installments,firstMonth});
  e.target.reset();
  document.getElementById('purchaseDate').value=today();
  document.getElementById('purchaseInstallments').value=1;
  document.getElementById('firstInstallmentMonth').value=monthNow();
  save()
});
document.getElementById('paymentForm').addEventListener('submit',e=>{e.preventDefault();let pid=val('paymentPerson'),amount=Number(val('paymentAmount'));if(amount>debt(pid)+0.005&&!confirm('O pagamento é maior que a dívida atual desta pessoa. Deseja registrar mesmo assim?'))return;db.payments.push({id:id(),personId:pid,date:val('paymentDate'),amount,note:val('paymentNote').trim()});e.target.reset();document.getElementById('paymentDate').value=today();save()});
document.getElementById('purchaseSearch').addEventListener('input',renderPurchases);
document.getElementById('peopleYear').addEventListener('change',renderPeople);
document.getElementById('monthlyPersonSearch').addEventListener('input',renderMonthlyPerson);
document.getElementById('monthlyDueMonth').addEventListener('change',renderMonthlyPerson);
function removeItem(group,itemId){if(confirm('Excluir este registro?')){db[group]=db[group].filter(x=>x.id!==itemId);save()}}
function editInvoice(cid){
  const card=db.cards.find(x=>x.id===cid);
  if(!card)return;
  const available=db.invoices.filter(x=>x.cardId===cid);
  if(!available.length)return alert('Este cartão ainda não possui faturas cadastradas.');
  const months=available.map(x=>x.month).sort();
  const month=prompt('Informe o mês da fatura que deseja editar (AAAA-MM):\\n'+months.join(' | '),months[months.length-1]);
  if(month===null)return;
  const invoice=available.find(x=>x.month===month.trim());
  if(!invoice)return alert('Não foi encontrada uma fatura desse cartão para o mês informado.');
  const amountText=prompt('Novo valor da fatura (R$):',Number(invoice.amount).toFixed(2).replace('.',','));
  if(amountText===null)return;
  const amount=Number(amountText.trim().replace(/\\./g,'').replace(',','.'));
  if(!Number.isFinite(amount)||amount<0)return alert('Informe um valor de fatura válido.');
  invoice.amount=amount;
  save();
}
function editCard(cid){
  const card=db.cards.find(x=>x.id===cid);
  if(!card)return;
  const name=prompt('Nome do cartão:',card.name);
  if(name===null)return;
  if(!name.trim())return alert('Informe o nome do cartão.');
  const limitText=prompt('Limite do cartão (R$):',card.limit||'');
  if(limitText===null)return;
  const dueText=prompt('Dia de vencimento (1 a 31):',card.due||'');
  if(dueText===null)return;
  const limit=limitText.trim()===''?0:Number(limitText.replace(',','.'));
  const due=dueText.trim()===''?0:Number(dueText);
  if(!Number.isFinite(limit)||limit<0)return alert('Informe um limite válido.');
  if(!Number.isInteger(due)||due<0||due>31)return alert('O vencimento deve ser um dia entre 1 e 31, ou ficar em branco.');
  const duplicate=db.cards.some(x=>x.id!==cid&&x.name.trim().toLocaleLowerCase('pt-BR')===name.trim().toLocaleLowerCase('pt-BR'));
  if(duplicate)return alert('Já existe outro cartão com esse nome.');
  card.name=name.trim();card.limit=limit;card.due=due;
  save();
}
function removeCard(cid){if(!confirm('Excluir cartão? Compras e faturas vinculadas também serão excluídas.'))return;db.cards=db.cards.filter(x=>x.id!==cid);db.purchases=db.purchases.filter(x=>x.cardId!==cid);db.invoices=db.invoices.filter(x=>x.cardId!==cid);save()}
function removePerson(pid){if(!confirm('Excluir pessoa? Compras e pagamentos vinculados também serão excluídos.'))return;db.people=db.people.filter(x=>x.id!==pid);db.purchases=db.purchases.filter(x=>x.personId!==pid);db.payments=db.payments.filter(x=>x.personId!==pid);save()}
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.tab,.panel').forEach(x=>x.classList.remove('active'));b.classList.add('active');document.getElementById(b.dataset.tab).classList.add('active')}));
document.getElementById('exportBtn').addEventListener('click',()=>{let blob=new Blob([JSON.stringify(db,null,2)],{type:'application/json'}),a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='backup-controle-cartoes.json';a.click();URL.revokeObjectURL(a.href)});
document.getElementById('purchaseDate').value=today();document.getElementById('paymentDate').value=today();document.getElementById('invoiceMonth').value=monthNow();document.getElementById('firstInstallmentMonth').value=monthNow();render();
