'use strict';
// Read-only official result reconciliation after a completed draw.
// The official public endpoint receives only the contest number, never group, games, user or financial data.
let awScope='',awRequest=0,awData=null,awResult=null,awResultSource='',awOnlineCache=new Map();
const awRPC=(s,name,body)=>mgFetch(s,'/rest/v1/rpc/lab763_'+name,'POST',body);
const awScopeKey=()=>mgGroupId+'/'+tpPoolId;
const awCurrent=(s,key,token)=>cloudSession===s&&awScopeKey()===key&&awRequest===token;
const awStatus=t=>$('awStatus').textContent=t;
function awReset(){
 awRequest++;awScope='';awData=null;awResult=null;awResultSource='';awOnlineCache.clear();
 if(!$('awOfficial'))return;
 $('awPublishResult').hidden=true;$('awOfficial').textContent='Aguardando resultado.';$('awMine').textContent='Nenhum recebimento confirmado.';$('awLedger').replaceChildren();$('awEntries').replaceChildren();$('awParticipants').replaceChildren();$('awAdmin').hidden=true;awStatus('');
 for(const id of ['awAmount','awFile','awMember'])$(id).value='';
 $('awDate').value=resDateLimit();$('awDate').max=resDateLimit();$('awKind').value='received';awFileChanged();
}
function awViradaDate(year,date){return Number.isInteger(year)&&date>=year+'-12-31'&&date<=(year+1)+'-01-07'}
function awCounts(actual,result){
 if(!actual||!Lab5.safeGames(actual.games)||!Lab.valid(result.nums))throw Error('Jogos ou resultado inválidos.');
 const detail=Lab5.against(actual.games,result);
 const counts=['quadra','quina','sena'].map(k=>detail.reduce((s,d)=>s+d.prizes[k],0));
 const rates=Array.isArray(result.rates)?result.rates:[null,null,null];
 if(!counts.some(Boolean))return {counts,rates,total:0};
 if(counts.some((c,i)=>c>0&&(!Number.isSafeInteger(rates[i])||rates[i]<=0)))return {counts,rates,total:null};
 const n=counts.reduce((s,c,i)=>s+BigInt(c)*BigInt(Number.isSafeInteger(rates[i])?rates[i]:0),0n);
 return {counts,rates,total:n<=BigInt(Number.MAX_SAFE_INTEGER)?Number(n):null};
}
async function awGetResult(actual,force=false){
 const known=Lab5.targetResult(actual,fullRows,viradaRows);
 const target=Number(actual.target);
 if(actual.kind==='virada'&&!known&&resDateLimit()<target+'-12-31')return {result:null,source:'Aguardando a realização do sorteio.'};
 const contest=known?.contest??(actual.kind==='all'?target:null);
 const key=actual.kind+':'+target+':'+(contest??'ultimo');
 let officialResult=null,error=null;
 try{
  const cache=awOnlineCache.get(key);
  if(!force&&cache&&Date.now()-cache.at<300000)officialResult=cache.result;
  else{officialResult=await official(contest);awOnlineCache.set(key,{at:Date.now(),result:officialResult})}
  if(officialResult.date>resDateLimit())throw Error('Resultado com data futura.');
  if(actual.kind==='virada'&&(!awViradaDate(target,officialResult.date)||(!known&&officialResult.special!==2)))return {result:known||null,source:known?'Base registrada · consulta online não corresponde à edição.':'Resultado da edição ainda indisponível. Após o sorteio, publique o concurso correto se ele não for o mais recente.'};
  if(actual.kind==='all'&&officialResult.contest!==target)throw Error('Concurso divergente.');
  if(known&&!sameOfficial(known,officialResult))return {result:null,source:'O resultado online diverge da base registrada. Aguarde a conferência do administrador.'};
  return {result:officialResult,source:'Resultado oficial consultado online · CAIXA'};
 }catch(e){error=e}
 if(known)return {result:known,source:'Base registrada · consulta online indisponível.'+(known.central?' Revisão '+known.revision+'.':'')};
 return {result:null,source:'Resultado ainda indisponível ou falha na consulta. Utilize Atualizar quando o resultado for publicado.'};
}
function awOfficialHTML(result,source,actual){
 if(!result)return '<strong>Aguardando resultado</strong><p class="hint">'+esc(source)+'</p>';
 const {counts,rates,total}=awCounts(actual,result),tiers=['Quadra','Quina','Sena'];
 const html='<strong>Concurso '+result.contest+' · '+dateFmt(result.date)+'</strong><p class="hint">'+esc(source)+'</p>'+
 '<div class="tablewrap tp-table"><table><thead><tr><th>Faixa</th><th>Ocorrências</th><th>Valor unitário</th></tr></thead><tbody>'+counts.map((c,i)=>'<tr><td>'+tiers[i]+'</td><td>'+intFmt(c)+'</td><td>'+(Number.isSafeInteger(rates[i])?tpFmt(rates[i]):'—')+'</td></tr>').join('')+'</tbody></table></div>'+
 '<p><strong>Apuração matemática: '+(total===null?'Incompleta':tpFmt(total))+'</strong></p><p class="hint">Jogos cadastrados versus resultado encerrado. Não comprova aposta registrada, direito ao prêmio nem recebimento.</p>';
 return html;
}
function awFileChanged(){const f=$('awFile').files[0];$('awFileName').textContent=f?f.name+' · '+Math.ceil(f.size/1024)+' KB':'PDF, JPG ou PNG · até 5 MB · privado'}
function awRender(){
 const d=awData,p=tpSelected(),a=tpActual(),finance=!!d?.can_finance&&tpFinance();
 $('awAdmin').hidden=true;$('awParticipants').replaceChildren();$('awEntries').replaceChildren();
 if(!d||!p||!a){
  $('awLedger').innerHTML='<div class="empty">Registro financeiro da premiação ainda indisponível.</div>';
  const total=p?.shares||0,mine=tpData?.my?.shares||0,pct=total>0?(100*mine/total).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'—';
  $('awMine').innerHTML='<strong>Minhas cotas: '+tpNum(mine)+' de '+tpNum(total)+'</strong><p class="hint">'+pct+' de participação nas cotas atribuídas. Recebimento não consultado.</p>';return;
 }
 $('awLedger').innerHTML=tpMetric('Prêmio recebido (declarado)',tpFmt(d.received),'Conferência manual','wallet')+tpMetric('Distribuído (declarado)',tpFmt(d.distributed),'Registros ativos','receipt')+tpMetric('Saldo da premiação',tpFmt(d.received-d.distributed),'Recebido menos distribuído','calculator');
 const total=d.account?d.total_shares:p.shares,mine=d.account?d.my?.shares||0:tpData.my?.shares||0;
 const pct=total>0?(100*mine/total).toLocaleString('pt-BR',{maximumFractionDigits:2})+'%':'—';
 $('awMine').innerHTML='<div class="tp-mine-grid">'+tpMetric('Minhas cotas',tpNum(mine)+' / '+tpNum(total),pct+' de participação'+(d.account?' · cotas congeladas':''),'ticket')+tpMetric('Valor atribuído',d.account?tpFmt(d.my?.due||0):'Aguardando','Sobre o recebido declarado','wallet')+tpMetric('Já distribuído',tpFmt(d.my?.paid||0),'Registro manual','check-circle')+tpMetric('Saldo individual',d.account?tpFmt(Math.max(0,(d.my?.due||0)-(d.my?.paid||0))):'Aguardando','','clock')+'</div>';
 const central=Lab5.targetResult(a,fullRows,viradaRows);
 const centralReady=!!central?.central&&central.date<=resDateLimit()&&(!d.account||(d.account.contest===central.contest&&d.account.draw_date===central.date&&d.account.result_revision===central.revision));
 $('awAdmin').hidden=!(finance&&tpWritable()&&centralReady);
 const prevUser=$('awMember').value;
 $('awMember').innerHTML='<option value="">Selecione</option>'+d.participants.filter(x=>x.due>x.paid).map(x=>'<option value="'+mgId(x.user_id)+'">'+esc(x.nickname)+' · saldo '+tpFmt(x.due-x.paid)+'</option>').join('');
 if(d.participants.some(x=>x.user_id===prevUser&&x.due>x.paid))$('awMember').value=prevUser;
 if(finance&&d.participants.length){$('awParticipants').innerHTML='<h4>Rateio por integrante (cotas congeladas)</h4><div class="tablewrap tp-table"><table><thead><tr><th>Integrante</th><th>Cotas</th><th>Valor atribuído</th><th>Distribuído</th><th>Saldo</th></tr></thead><tbody>'+d.participants.map(x=>'<tr><td>'+esc(x.nickname)+'</td><td>'+tpNum(x.shares)+'</td><td>'+tpFmt(x.due)+'</td><td>'+tpFmt(x.paid)+'</td><td>'+tpFmt(x.due-x.paid)+'</td></tr>').join('')+'</tbody></table></div><p class="hint">Centavos residuais não são distribuídos automaticamente.</p>'}
 const list=d.entries||[];
 $('awEntries').innerHTML=list.length?'<h4>'+(finance?'Registros financeiros da premiação':'Minhas distribuições')+'</h4><div class="tp-expense-admin-list">'+list.map(e=>{
  const id=mgId(e.id),label=e.kind==='received'?'Prêmio recebido':'Distribuição · '+(d.participants.find(x=>x.user_id===e.user_id)?.nickname||'Minha conta'),allow=finance&&tpWritable()&&!e.voided_at;
  let actions=e.proof_state==='stored'?'<button class="btn secondary" data-aw-action="download" data-aw-id="'+id+'">Baixar comprovante</button>':'';
  if(allow&&e.proof_state==='uploading')actions+='<input type="file" id="awRetry-'+id+'" accept="application/pdf,image/jpeg,image/png" aria-label="Retomar envio"><button class="btn secondary" data-aw-action="upload" data-aw-id="'+id+'">Retomar envio</button><button class="btn secondary" data-aw-action="finalize" data-aw-id="'+id+'">Confirmar arquivo</button><button class="btn secondary" data-aw-action="cancel" data-aw-id="'+id+'">Cancelar envio</button>';
  if(allow&&e.proof_state!=='uploading')actions+='<button class="btn secondary" data-aw-action="void" data-aw-id="'+id+'">Anular registro</button>';
  return '<div class="tp-expense-admin-item"><div class="tp-expense-admin-head"><strong>'+esc(label)+' · '+tpFmt(e.amount_cents)+'</strong><span class="tp-proof-tag">'+esc(e.voided_at?'Anulado':tpProofLabel(e.proof_state))+'</span></div><p class="hint">'+dateFmt(e.entry_date)+(e.voided_at?' · '+esc(e.void_reason||''):'')+'</p>'+(actions?'<div class="tp-actions">'+actions+'</div>':'')+'</div>';
 }).join('')+'</div>':'<div class="empty">Nenhum registro de distribuição disponível.</div>';
 awStatus(finance&&!centralReady?(d.account?'Resultado central revisado ou indisponível; novos registros bloqueados.':'Para registrar valores recebidos, publique primeiro o resultado do concurso na base central.'):'Registros declarados; não representam validação bancária.');
 awTypeChanged();
}
async function awLoad(s,force=false){
 const actual=tpActual(),p=tpSelected();if(!actual||!p)return;
 const key=awScopeKey();if(awScope!==key){awReset();awScope=key}
 const token=++awRequest;
 $('awPublishResult').hidden=true;
 $('awOfficial').textContent='Consultando resultado oficial...';
 // Read own authorized accounting summary; a missing migration must not break the rest of the portal.
 try{const d=await awRPC(s,'award_summary',{p_pool:mgId(p.id)});if(!awCurrent(s,key,token))return;if(!d||typeof d.can_finance!=='boolean'||!Array.isArray(d.entries)||!Array.isArray(d.participants))throw Error('Resposta inválida.');awData=d;awRender()}catch(e){if(!awCurrent(s,key,token))return;awData=null;awRender();awStatus(tpFinance()?'Consulta oficial independente do livro financeiro. Verifique a ativação da migração 7.6.3 ou a conexão.':'Consulta oficial independente do livro financeiro. Registro de recebimentos ainda indisponível.')}
 const info=await awGetResult(actual,force);
 if(!awCurrent(s,key,token))return;
 awResult=info.result;awResultSource=info.source;
 if(info.source.includes('diverge')){$('awAdmin').hidden=true;awStatus('Divergência com o resultado oficial. Confirme a base central antes de registrar.')}
 const central=Lab5.targetResult(actual,fullRows,viradaRows);$('awPublishResult').hidden=!(resCanEdit&&info.result&&info.source.startsWith('Resultado oficial')&&!central?.central);
 try{$('awOfficial').innerHTML=awOfficialHTML(info.result,info.source,actual)}catch(e){$('awOfficial').textContent='Não foi possível conferir o resultado: '+e.message}
}
function awTypeChanged(){
 const allow=!!awData?.account&&awData.received>0;const option=$('awKind').querySelector('[value=distributed]');if(option){option.disabled=!allow;if(!allow)$('awKind').value='received'}
 const distributed=$('awKind').value==='distributed';
 $('awMemberField').hidden=!distributed;
}
$('awKind').onchange=()=>{$('awAmount').value='';awTypeChanged()};
$('awFile').onchange=awFileChanged;
$('awPublishResult').onclick=()=>{
 const actual=tpActual();if(!resCanEdit||!awResult||!actual||!awResultSource.startsWith('Resultado oficial'))return;
 const r={...awResult,year:actual.kind==='virada'?Number(actual.target):null};
 setPage('officialresults');resFill(r);resFromLookup=awResult;resFormState();resStatus('Resultado consultado online. Confira o concurso, o ano e os rateios antes de publicar.');
};
$('awRefresh').onclick=()=>tpAction(async s=>{await resSync(s);await awLoad(s,true)});
function awPath(path,id){const expect=mgId(mgGroupId)+'/'+mgId(tpPoolId)+'/awards/'+mgId(id);if(path!==expect)throw Error('Caminho inválido.');return expect.split('/').map(encodeURIComponent).join('/')}
async function awUpload(s,id,path,file){await mgValidateFile(file);await mgFetch(s,'/storage/v1/object/'+mgBucket+'/'+awPath(path,id),'POST',file,file.type,true);await awRPC(s,'finalize_proof',{p_entry:mgId(id)})}
$('awSave').onclick=()=>tpAction(async s=>{
 const pool=tpCheckFinance(),kind=$('awKind').value,user=kind==='distributed'?mgId($('awMember').value):null,amount=tpCents($('awAmount').value,100000000000000),date=$('awDate').value,file=$('awFile').files[0];
 if(!date||date>resDateLimit())throw Error('Informe a data da movimentação efetiva.');
 if(file)await mgValidateFile(file);
 if(!confirm('Confirma que '+tpFmt(amount)+' '+(kind==='received'?'foi efetivamente recebido pelo grupo':'já foi efetivamente distribuído ao integrante selecionado')+'? Nenhum pagamento será executado.'))return;
 const row=await awRPC(s,'create_entry',{p_pool:pool,p_kind:kind,p_user:user,p_amount:amount,p_date:date,p_mime:file?.type||null});
 mgRequireSession(s);$('awAmount').value='';$('awFile').value='';awFileChanged();
 if(file){try{await awUpload(s,row.id,row.path,file)}catch(e){await awLoad(s);throw Error('Registro preservado, envio pendente. Retome o comprovante. '+e.message)}}
 await awLoad(s);awStatus('Movimentação efetiva registrada no banco.');
});
$('awEntries').addEventListener('click',e=>{
 const b=e.target.closest('[data-aw-action]');if(!b)return;
 const id=mgId(b.dataset.awId),action=b.dataset.awAction;
 void tpAction(async s=>{
  const row=awData?.entries.find(x=>x.id===id);if(!row)throw Error('Registro indisponível.');
  if(action==='download'){
   const blob=await mgFetch(s,'/storage/v1/object/authenticated/'+mgBucket+'/'+awPath(row.proof_path,id),'GET',undefined,'application/json',true);mgRequireSession(s);
   const file=new Blob([blob],{type:row.proof_mime});await mgValidateFile(file,row.proof_mime);
   const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download='comprovante-premiacao-'+id+'.'+({'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'}[row.proof_mime]);a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);return;
  }
  const pool=tpCheckFinance();
  if(action==='upload'){const f=$('awRetry-'+id).files[0];await mgValidateFile(f,row.proof_mime);await awUpload(s,id,row.proof_path,f)}
  if(action==='finalize')await awRPC(s,'finalize_proof',{p_entry:id});
  if(action==='cancel'){if(!confirm('Cancelar o envio? O registro permanecerá.'))return;await awRPC(s,'cancel_proof',{p_entry:id})}
  if(action==='void'){const reason=prompt('Motivo da anulação (mínimo 5 caracteres).');if(!reason||reason.trim().length<5)return;if(!confirm('Anular o registro financeiro? Não estorna pagamentos.'))return;await awRPC(s,'void_entry',{p_pool:pool,p_entry:id,p_reason:reason.trim()})}
  await awLoad(s);
 });
});
function awPublicSummaryText(){return awData&&awScope===awScopeKey()?'\nPrêmio recebido (declarado): '+tpFmt(awData.received)+'\nDistribuído (declarado): '+tpFmt(awData.distributed)+'\nSaldo da premiação: '+tpFmt(awData.received-awData.distributed):''}
function awPublicSummaryHTML(){return awData&&awScope===awScopeKey()?'<h2>Premiação · valores declarados</h2><div class="tp-metrics">'+tpMetric('Recebido',tpFmt(awData.received))+tpMetric('Distribuído',tpFmt(awData.distributed))+tpMetric('Saldo de premiação',tpFmt(awData.received-awData.distributed))+'</div>':''}
window.awLedgerInitialized=true;awReset();
