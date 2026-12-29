'use strict';
let lcState=null,lcBackupDone=false;
const lcRpc=(s,name,body)=>mgFetch(s,'/rest/v1/rpc/lab765_'+name,'POST',body);
function lcReset(){
 lcState=null;lcBackupDone=false;$('lcName').textContent=mgGroup()?.name||'';$('lcDetail').hidden=true;$('lcStatus').textContent='Carregue o resumo atualizado do banco.';$('lcConfirmName').value='';$('lcBackupCheck').checked=false;$('lcBackupCheck').disabled=true;$('lcDelete').disabled=true;
}
const lcStatus=t=>{$('lcStatus').textContent=t;mgStatus(t)};
function lcCheck(){ $('lcArchive').disabled=!lcState||(!lcState.archived_at&&!lcState.can_archive);$('lcDelete').disabled=!(lcState?.can_delete&&lcBackupDone&&$('lcBackupCheck').checked&&$('lcConfirmName').value===lcState.name);}
async function lcLoad(s){
 if(!mgOwner()||!mgGroup())return;
 const id=mgGroupId;lcReset();
 try{
  const data=await lcRpc(s,'preview',{p_group:mgId(id)});mgRequireSession(s);
  if(id!==mgGroupId||!mgOwner())return;
  if(!data||data.id!==id||typeof data.name!=='string'||!data.counts||typeof data.can_delete!=='boolean')throw Error('Resposta inválida do banco.');
  lcState=data;const c=data.counts;
  const cards=[['Integrantes',c.lab7_members],['Bolões',c.lab7_pools],['Jogos',c.games],['Cotas',c.lab7_allocations],['Pagamentos',c.lab7_payments],['Despesas',c.lab76_expenses],['Comprovantes',c.files],['Convites',c.lab7_invites],['Registros financeiros históricos',c.financial_events]];
  $('lcCounts').innerHTML=cards.map(([k,v])=>'<div class="theory-tile"><span>'+esc(k)+'</span><strong>'+esc(intFmt(Number(v)||0))+'</strong></div>').join('');
  $('lcDetail').hidden=false;$('lcArchive').textContent=data.archived_at?'Restaurar grupo':'Arquivar grupo';$('lcArchive').disabled=!data.archived_at&&!data.can_archive;
  $('lcArchiveHint').textContent=data.archived_at?'Arquivado em '+mgDate(data.archived_at)+'. Os integrantes autorizados podem consultar; restaure para editar.':data.can_archive?'Mantém os registros e impede novas alterações.':'Finalize pagamentos em conferência, envios e exclusões pendentes.';
  $('lcDeleteHint').textContent=data.has_financial_history?'Exclusão bloqueada: existem registros financeiros, histórico ou arquivos. Preserve o grupo arquivado.':data.can_delete?'Grupo arquivado sem histórico financeiro. Exporte o backup, confirme o nome e exclua.':'Arquive o grupo antes de permitir a exclusão definitiva.';
  $('lcDeleteControls').hidden=!data.can_delete;$('lcConfirmName').placeholder=data.name;lcCheck();lcStatus('Resumo atualizado. '+(data.archived_at?'Grupo arquivado.':'Grupo ativo.'));
 }catch(e){mgRequireSession(s);lcStatus(e.message.includes('HTTP 404')?'Função ainda não habilitada no banco. Aplique a migração 7.6.5.':e.message)}
}
async function lcLoaded(s){if(mgOwner()&&typeof mgUiActive!=='undefined'&&mgUiActive==='lifecycle')await lcLoad(s)}
function lcContext(s){mgRequireSession(s);if(!lcState||lcState.id!==mgGroupId||!mgOwner())throw Error('Atualize o resumo do grupo.');return lcState}
$('lcRefresh').onclick=()=>mgAct(lcLoad);
$('lcArchive').onclick=()=>mgAct(async s=>{
 const state=lcContext(s),archive=!state.archived_at;
 if(!confirm((archive?'Arquivar ':'Restaurar ')+state.name+'? '+(archive?'O grupo permanecerá disponível para consulta.':'O grupo voltará a aceitar alterações.')))return;
 await lcRpc(s,'set_archive',{p_group:state.id,p_archive:archive,p_expected:state});mgRequireSession(s);
 await mgLoadGroups(s);if(mgGroupId===state.id)mgUiSelect('lifecycle');await lcLoad(s);
 lcStatus(archive?'Grupo arquivado. Registros preservados.':'Grupo restaurado.');
});
$('lcBackup').onclick=()=>mgAct(async s=>{
 const state=lcContext(s);if(!state.can_delete)throw Error('Backup de exclusão indisponível.');
 const backup=await lcRpc(s,'backup',{p_group:state.id});mgRequireSession(s);if(lcState!==state||mgGroupId!==state.id)throw Error('Grupo alterado.');
 if(!backup||backup.group?.id!==state.id)throw Error('Backup inválido.');
 const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'})),link=document.createElement('a');
 link.href=url;link.download='MegaSena-grupo-'+state.id+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 lcBackupDone=true;$('lcBackupCheck').disabled=false;lcCheck();lcStatus('Download solicitado. Confira se o arquivo foi salvo antes de confirmar.');
});
$('lcBackupCheck').onchange=lcCheck;$('lcConfirmName').oninput=lcCheck;
$('lcDelete').onclick=()=>mgAct(async s=>{
 const state=lcContext(s);if(!state.can_delete||!lcBackupDone||!$('lcBackupCheck').checked||$('lcConfirmName').value!==state.name)throw Error('Confirmação incompleta.');
 if(!confirm('Excluir definitivamente o grupo '+state.name+'? Esta ação não poderá ser desfeita.'))return;
 await lcRpc(s,'delete',{p_group:state.id,p_name:$('lcConfirmName').value,p_expected:state});mgRequireSession(s);
 lcReset();mgGroupId='';mgPoolId='';mgUiSelect('pools');await mgLoadGroups(s);lcStatus('Grupo excluído. Contas de login e outros grupos preservados.');
});
document.addEventListener('mega-group-pane',e=>{if(e.detail==='lifecycle'&&!mgBusy&&mgOwner())mgAct(lcLoad)});
