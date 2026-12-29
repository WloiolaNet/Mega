'use strict';
// 8.4 | Private on-demand diagnostics. No credentials or private document payloads.
let secData=null,secNonce=0,secHistoryNonce=0,secTab='diagnostic',secOffset=0,secRecorded=null,secRecording=null,secLatency=null,secGithub=null,secGitAbort=null;
const secKinds={database:['Banco de dados','Cópia externa do banco verificada.'],storage:['Arquivos privados','Cópia externa dos comprovantes verificada.'],source:['Código e configuração','Versão do código e configuração de recuperação preservadas.'],restore:['Teste de recuperação','Restauração validada em ambiente separado.']};
const secInventoryNames={accounts:'Contas',groups:'Grupos',pools:'Bolões',allocations:'Cotas',payments:'Pagamentos',expenses:'Despesas',files:'Arquivos privados'};
const secRpc=(s,name,body={})=>mgFetch(s,'/rest/v1/rpc/lab84_'+name,'POST',body);
const secAuthorized=()=>!!cloudSession&&mgPlatformAdmin&&!mgSuspended;
const secCurrent=(s,n)=>secAuthorized()&&cloudSession===s&&secNonce===n&&$('security').classList.contains('active');
function secClear(){
 secNonce++;secHistoryNonce++;if(secGitAbort)secGitAbort.abort();secGitAbort=null;secGithub=null;secData=null;secOffset=0;secLatency=null;secTab='diagnostic';
 $('secWorkspace').hidden=true;$('secRefresh').disabled=false;$('secStatus').textContent='Aguardando consulta autorizada.';
 for(const id of ['secMetrics','secChecks','secServices','secInventory','secHistoryRows','secHistoryStatus','secPage','secBackupSummary','secBackups'])$(id).replaceChildren();
 $('secHistoryKind').value='access';$('secPrev').disabled=true;$('secNext').disabled=true;
}
function secSessionClear(){secClear();secRecorded=null;secRecording=null}
function secRecordAccess(s){
 if(!s||mgSuspended||secRecorded===s||secRecording===s)return;
 secRecording=s;void secRpc(s,'record_access').then(ok=>{if(cloudSession===s&&ok===true)secRecorded=s}).catch(()=>{}).finally(()=>{if(secRecording===s)secRecording=null});
}
function secTile(label,value,detail='',warn=false){return '<div class="sec-tile'+(warn?' sec-tile-warn':'')+'"><p class="hint">'+esc(label)+'</p><strong>'+esc(String(value))+'</strong>'+(detail?'<small>'+esc(detail)+'</small>':'')+'</div>'}
function secLine(label,detail,labelStatus,state){return '<div class="sec-line"><div><strong>'+esc(label)+'</strong>'+(detail?'<p class="hint">'+esc(detail)+'</p>':'')+'</div><span class="sec-mark '+(state==='warn'?'warn':state==='neutral'?'neutral':'')+'">'+esc(labelStatus)+'</span></div>'}
function secValid(data){return data&&typeof data.checked_at==='string'&&Number.isFinite(Date.parse(data.checked_at))&&data.inventory&&Object.keys(secInventoryNames).every(k=>Number.isSafeInteger(data.inventory[k])&&data.inventory[k]>=0)&&Array.isArray(data.rls)&&data.rls.length>0&&data.rls.every(x=>typeof x.name==='string'&&typeof x.ok==='boolean')&&['private_bucket','storage_rls','private_guards'].every(k=>typeof data[k]==='boolean')&&Array.isArray(data.backups)&&data.backups.every(x=>Object.hasOwn(secKinds,x.kind)&&Number.isFinite(Date.parse(x.created_at)))&&data.mail&&['accepted','failed','uncertain','processing'].every(k=>Number.isSafeInteger(data.mail[k])&&data.mail[k]>=0)}
function secRender(){
 const d=secData;if(!d||!secAuthorized())return;
 const total=d.rls.length+3,passed=d.rls.filter(x=>x.ok).length+Number(d.private_bucket)+Number(d.storage_rls)+Number(d.private_guards);
 const backups=Object.fromEntries(Object.keys(secKinds).map(kind=>[kind,d.backups.filter(x=>x.kind===kind).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]]));
 const backupTotal=Object.keys(secKinds).length,backupDone=Object.values(backups).filter(Boolean).length,backupPending=backupTotal-backupDone;
 $('secMetrics').innerHTML=secTile('Banco de dados','Respondendo',secLatency+' ms · ida e volta')+secTile('Controles estruturais',passed+' / '+total,passed===total?'Itens presentes':'Requer revisão',passed!==total)+secTile('E-mails com falha',d.mail.failed,'Últimos 7 dias')+secTile('Backup · verificações declaradas',backupDone+' / '+backupTotal,backupPending?backupPending+' pendente(s) de declaração':'Todas as declarações registradas',backupPending>0);
 $('secChecks').innerHTML=secLine('Bucket de comprovantes','Configuração de acesso público',''+(d.private_bucket?'Privado':'Revisar'),d.private_bucket?'ok':'warn')+secLine('RLS do Storage','Proteção de linhas habilitada',d.storage_rls?'Ativa':'Revisar',d.storage_rls?'ok':'warn')+secLine('Políticas restritivas de arquivos','Presença de duas políticas esperadas',d.private_guards?'Presentes':'Revisar',d.private_guards?'ok':'warn')+'<details class="sec-rls" '+(d.rls.some(x=>!x.ok)?'open':'')+'><summary>RLS das tabelas · '+d.rls.filter(x=>x.ok).length+' / '+d.rls.length+' ativas</summary>'+d.rls.map(x=>secLine(x.name,'RLS no banco',x.ok?'Ativa':'Revisar',x.ok?'ok':'warn')).join('')+'</details>';
 $('secServices').innerHTML=secLine('Supabase / API','Resposta da consulta administrativa','Respondendo','ok')+secLine('Versão do aplicativo','Código carregado neste navegador','__APP_VERSION__','neutral')+secLine('Envios de e-mail · 7 dias',d.mail.accepted+' aceitos pelo provedor · '+d.mail.failed+' falhas · '+d.mail.uncertain+' incertos · '+d.mail.processing+' em processamento',d.mail.failed||d.mail.uncertain?'Revisar':'Histórico',''+(d.mail.failed||d.mail.uncertain?'warn':'neutral'))+secLine('Último envio aceito',d.mail.last_accepted?mgDate(d.mail.last_accepted):'Nenhum no período','Entrega não verificada','neutral')+'<div id="secGithubStatus">'+secLine('GitHub Actions · validação',secGithub?.detail||'Consultando última validação pública...',secGithub?.label||'Consultando',secGithub?.state||'neutral')+'</div>';
 $('secInventory').innerHTML=Object.entries(secInventoryNames).map(([k,name])=>secTile(name,intFmt(d.inventory[k]))).join('');
 $('secBackupSummary').classList.toggle('pending',backupPending>0);
 $('secBackupSummary').innerHTML='<div><strong>'+esc(backupDone+' de '+backupTotal+' verificações declaradas')+'</strong><p class="hint">'+(backupPending?esc(backupPending+' item(ns) ainda não declarado(s). Não significa que as cópias não existam.'):'As quatro declarações estão registradas. Confira as datas e a política de retenção.')+'</p></div><span class="sec-mark '+(backupPending?'warn':'')+'">'+(backupPending?'Verificação pendente':'Declarações registradas')+'</span>';
 $('secBackups').innerHTML=Object.entries(secKinds).map(([kind,[label,desc]])=>{const record=backups[kind];return '<div class="sec-line"><div><strong>'+esc(label)+'</strong><p class="hint">'+esc(desc)+'</p><p class="hint">'+(record?'Última declaração: '+esc(mgDate(record.created_at)):'Nenhuma verificação declarada')+'</p></div><div class="sec-backup-actions"><span class="sec-mark '+(record?'':'warn')+'">'+(record?'Declarada':'Pendente')+'</span><button class="btn secondary" data-sec-backup="'+kind+'">'+(record?'Registrar nova verificação':'Registrar verificação')+'</button></div></div>'}).join('');
 $('secWorkspace').hidden=false;
 $('secStatus').textContent='Consulta concluída em '+mgDate(d.checked_at)+'. '+(passed===total?'Os controles estruturais consultados estão presentes.':'Há controles que requerem revisão.');
}
async function secLoad(){
 if(!secAuthorized())return;const s=cloudSession,n=++secNonce,t=performance.now();
 if(secGitAbort)secGitAbort.abort();secGitAbort=null;secGithub=null;secData=null;$('secWorkspace').hidden=true;$('secMetrics').replaceChildren();$('secRefresh').disabled=true;$('secStatus').textContent='Consultando o servidor...';
 try{const d=await secRpc(s,'health');if(!secCurrent(s,n))return;if(!secValid(d))throw Error('Resposta inválida.');secLatency=Math.round(performance.now()-t);secData=d;secRender();secSelect(secTab);void secCheckGithub(s,n)}
 catch(_){if(secCurrent(s,n)){secData=null;$('secWorkspace').hidden=true;$('secStatus').textContent='Diagnóstico indisponível. Verifique a sessão, a conexão e a migração 8.4.'}}
 finally{if(secCurrent(s,n))$('secRefresh').disabled=false}
}
async function secCheckGithub(s,n){
 const controller=new AbortController();secGitAbort=controller;const timeout=setTimeout(()=>controller.abort(),6500);
 try{
  const response=await fetch('https://api.github.com/repos/WloiolaNet/Mega/actions/workflows/validate.yml/runs?branch=main&per_page=1',{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',signal:controller.signal});
  if(!response.ok)throw Error('Indisponível');const result=await response.json();if(!secCurrent(s,n))return;
  const run=result.workflow_runs?.[0];if(!run){secGithub={label:'Sem registro',detail:'Nenhuma validação retornada.',state:'neutral'}}
  else{const good=run.status==='completed'&&run.conclusion==='success',bad=run.status==='completed'&&!good,num=Number.isSafeInteger(run.run_number)?'Execução #'+run.run_number+' · ':'',date=Number.isFinite(Date.parse(run.updated_at))?mgDate(run.updated_at):'';
   secGithub={label:good?'Aprovada':bad?(run.conclusion==='failure'?'Falhou':'Não aprovada'):'Em andamento',detail:num+date,state:good?'ok':bad?'warn':'neutral'};
  }
 }catch(_){if(secCurrent(s,n))secGithub={label:'Indisponível',detail:'Não foi possível consultar a API pública. Abra o GitHub Actions.',state:'neutral'}}
 finally{clearTimeout(timeout);if(secGitAbort===controller)secGitAbort=null;if(secCurrent(s,n)&&secData&&$('secGithubStatus'))$('secGithubStatus').innerHTML=secLine('GitHub Actions · validação',secGithub?.detail||'',secGithub?.label||'Indisponível',secGithub?.state||'neutral')}
}
function secSelect(tab){
 if(!secAuthorized()||!secData||!['diagnostic','history','backup'].includes(tab))return;
 secTab=tab;secHistoryNonce++;for(const b of document.querySelectorAll('[data-sec-tab]')){const active=b.dataset.secTab===tab;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))}
 for(const [k,id] of Object.entries({diagnostic:'secTabDiagnostic',history:'secTabHistory',backup:'secTabBackup'}))$(id).hidden=k!==tab;
 if(tab==='history')void secLoadHistory();
}
const secAuditActions={vinculo_criado:'Associação ao grupo',vinculo_revogado:'Remoção do grupo',acesso_grupos_suspenso:'Suspensão de acesso',acesso_grupos_reativado:'Reativação de acesso',criacao_autorizada:'Autorização para criar grupo',criacao_revogada:'Revogação para criar grupo',recuperacao_solicitada:'Recuperação de senha solicitada',credencial_gmail_atualizada:'Credencial Gmail atualizada',email_provedor_gmail:'Provedor Gmail selecionado',email_provedor_resend:'Provedor Resend selecionado'};
async function secLoadHistory(){
 if(!secAuthorized()||!secData||secTab!=='history')return;
 const s=cloudSession,n=secNonce,h=++secHistoryNonce,kind=$('secHistoryKind').value,offset=secOffset;
 $('secHistoryRows').replaceChildren();$('secPage').textContent='';$('secPrev').disabled=true;$('secNext').disabled=true;
 $('secHistoryHint').textContent=kind==='access'?'Primeiro acesso observado por conta a cada dia, desde a versão 8.4. Exibe os últimos 90 dias; não é o histórico completo de autenticação.':kind==='audit'?'Ações da administração central registradas no banco.':'Declarações de verificação de cópias externas ou restauração de teste.';
 $('secHistoryStatus').textContent='Consultando registros...';
 const current=()=>secCurrent(s,n)&&secHistoryNonce===h&&secTab==='history';
 try{const d=await secRpc(s,'history',{p_kind:kind,p_offset:offset});if(!current())return;if(!d||!Array.isArray(d.items)||!Number.isSafeInteger(d.total)||d.total<0)throw Error('Resposta inválida');
 $('secHistoryRows').innerHTML=d.items.length?d.items.map(i=>'<tr><td>'+esc(mgDate(i.created_at))+'</td><td>'+esc(i.account||'Conta removida')+'</td><td>'+esc(kind==='access'?'Acesso observado':kind==='backup'?(secKinds[i.action]?.[0]||'Verificação'):(secAuditActions[i.action]||String(i.action||'Evento')))+(i.subject?' · '+esc(i.subject):'')+'</td></tr>').join(''):'<tr><td colspan="3">Nenhum registro disponível.</td></tr>';
 $('secHistoryStatus').textContent=intFmt(d.total)+' registro(s)';$('secPage').textContent=d.total?'Página '+(Math.floor(offset/25)+1)+' de '+Math.ceil(d.total/25):'';
 $('secPrev').disabled=offset===0;$('secNext').disabled=offset+25>=d.total||offset>=100000;
 }catch(_){if(current())$('secHistoryStatus').textContent='Histórico indisponível. Atualize e tente novamente.'}
}
$('secRefresh').onclick=secLoad;
$('secMail').onclick=()=>{if(secAuthorized())setPage('platformadmin')};
document.querySelectorAll('[data-sec-tab]').forEach(b=>b.onclick=()=>{secOffset=0;secSelect(b.dataset.secTab)});
$('secHistoryKind').onchange=()=>{secOffset=0;void secLoadHistory()};
$('secPrev').onclick=()=>{secOffset=Math.max(0,secOffset-25);void secLoadHistory()};
$('secNext').onclick=()=>{secOffset+=25;void secLoadHistory()};
$('secBackups').onclick=async e=>{
 const b=e.target.closest('[data-sec-backup]');if(!b||!secAuthorized()||!secData)return;const kind=b.dataset.secBackup;if(!Object.hasOwn(secKinds,kind))return;
 if(!confirm('Você verificou externamente este item: '+secKinds[kind][0]+'? O registro é uma declaração manual e não executa backup ou restauração.'))return;
 const s=cloudSession,n=secNonce;b.disabled=true;
 try{const ok=await secRpc(s,'record_backup',{p_kind:kind});if(!secCurrent(s,n))return;if(ok!==true)throw Error('Não confirmado');await secLoad()}
 catch(_){if(secCurrent(s,n))$('secStatus').textContent='Não foi possível registrar a verificação. Tente novamente.'}
 finally{if(secCurrent(s,n))b.disabled=false}
};
$('secExport').onclick=()=>{
 if(!secAuthorized()||!secData||!$('security').classList.contains('active'))return;
 const d=secData;const report={version:'__APP_VERSION__',description:'Diagnóstico estrutural; não é backup nem auditoria completa.',checked_at:d.checked_at,inventory:Object.fromEntries(Object.keys(secInventoryNames).map(k=>[k,d.inventory[k]])),rls:d.rls.map(x=>({name:x.name,ok:x.ok})),private_bucket:d.private_bucket,storage_rls:d.storage_rls,private_guards:d.private_guards,backups:d.backups.map(x=>({kind:x.kind,created_at:x.created_at})),mail:Object.fromEntries(['accepted','failed','uncertain','processing','last_accepted'].map(k=>[k,d.mail[k]]))};
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='MegaSena-diagnostico-__APP_VERSION__.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
};
