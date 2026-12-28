'use strict';
let mgDeleteContext=null;
function mgCloseDelete(){
 mgDeleteContext=null;
 const d=$('mgDeleteDialog');if(d?.open)d.close();
 if($('mgDeleteText'))$('mgDeleteText').value='';
 if($('mgDeleteConfirm'))$('mgDeleteConfirm').disabled=true;
}
async function mgOpenDelete(s,p){
 if(!mgOwner()||p.id!==mgPoolId)throw Error('Somente o proprietário pode excluir este bolão.');
 const preview=await mgRpc(s,'pool_delete_preview',{p_pool:mgId(p.id)});mgRequireSession(s);
 if(!preview||preview.id!==p.id||typeof preview.deleting!=='boolean'||typeof preview.revision!=='string'||['games','allocations','payments','confirmed','uploading','views','files'].some(k=>!Number.isSafeInteger(preview[k])||preview[k]<0))throw Error('Resumo de exclusão inválido. Nenhum registro foi removido.');
 if(mgPoolId!==p.id||!mgOwner())throw Error('Bolão alterado. Selecione novamente.');
 mgDeleteContext={session:s,pool:p.id,group:p.group_id,preview};
 $('mgDeleteTitle').textContent=preview.deleting?'Retomar exclusão definitiva':'Excluir bolão definitivamente';
 $('mgDeletePoolName').textContent=p.name+' · '+(p.kind==='virada'?'Mega da Virada '+p.target:'Concurso '+p.target);
 $('mgDeleteCounts').innerHTML=[['Jogos',preview.games],['Cotas',preview.allocations],['Registros de pagamento',preview.payments],['Comprovantes no Storage',preview.files],['Despesas registradas',preview.expenses||0],['Registros de premiação',preview.award_entries||0],['Pagamentos confirmados',preview.confirmed],['Registros de visualização',preview.views]].map(([k,v])=>'<div><span>'+esc(k)+'</span><strong>'+intFmt(v)+'</strong></div>').join('');
 $('mgDeleteBlock').hidden=!preview.uploading&&!preview.confirmed&&!preview.deleting&&!preview.award_entries;
 $('mgDeleteBlock').textContent=preview.uploading&&!preview.deleting?'Há '+preview.uploading+' envio(s) incompleto(s). Finalize ou cancele cada envio antes de excluir.':preview.deleting?'Uma exclusão anterior foi iniciada. Alguns arquivos já podem ter sido apagados.':'Há pagamentos confirmados ou registros de premiação. A exclusão do registro não devolve o dinheiro.';
 $('mgDeleteText').value='';$('mgDeleteText').disabled=preview.uploading>0&&!preview.deleting;
 $('mgDeleteConfirm').disabled=true;$('mgDeleteConfirm').textContent=preview.deleting?'Retomar exclusão':'Excluir definitivamente';
 $('mgDeleteDialog').showModal();$('mgDeleteText').focus();
}
$('mgDeleteClose').onclick=$('mgDeleteCancel').onclick=mgCloseDelete;
$('mgDeleteDialog').addEventListener('cancel',e=>{e.preventDefault();mgCloseDelete()});
$('mgDeleteText').oninput=()=>{$('mgDeleteConfirm').disabled=!mgDeleteContext||$('mgDeleteText').value!=='EXCLUIR'||$('mgDeleteText').disabled};
$('mgDeleteConfirm').onclick=()=>{
 const context=mgDeleteContext;
 if(!context||$('mgDeleteText').value!=='EXCLUIR'||$('mgDeleteConfirm').disabled||mgBusy)return;
 mgCloseDelete();
 void mgAct(async s=>{
  if(s!==context.session||context.pool!==mgPoolId||context.group!==mgGroupId||!mgOwner())throw Error('Sessão ou bolão alterado. A exclusão não foi iniciada.');
  let started=context.preview.deleting;
  try{
   await mgRpc(s,'pool_delete_begin',{p_pool:context.pool,p_confirmation:'EXCLUIR',p_expected:context.preview});mgRequireSession(s);started=true;
   // Never issue a SQL delete on storage.objects; remove files via the Storage API.
   const prefix=context.group+'/'+context.pool+'/';
   let previous=null,done=0;
   for(let i=0;i<100;i++){
    const paths=await mgRpc(s,'pool_delete_files',{p_pool:context.pool});mgRequireSession(s);
    if(!Array.isArray(paths)||paths.length>100||paths.some(x=>typeof x!=='string'||!x.startsWith(prefix)||x.length<=prefix.length))throw Error('Lista de comprovantes inválida.');
    if(!paths.length){
     await mgRpc(s,'pool_delete_finish',{p_pool:context.pool});mgRequireSession(s);
     mgPoolId='';await mgLoadGroup(s);mgStatus('Bolão excluído definitivamente. Cotas, pagamentos, despesas e comprovantes vinculados removidos.');return;
    }
    const signature=JSON.stringify(paths);
    if(signature===previous)throw Error('O Storage ainda retorna os mesmos arquivos. Retome a exclusão.');
    previous=signature;
    mgStatus('Removendo comprovantes deste bolão ('+done+' processados)...');
    await mgFetch(s,'/storage/v1/object/'+mgBucket,'DELETE',{prefixes:paths});mgRequireSession(s);done+=paths.length;
   }
   throw Error('Ainda há arquivos pendentes. Retome a exclusão.');
  }catch(e){
   if(cloudSession!==s)throw e;
   // A request may have reached the server before a network failure. Reload to reveal actual status.
   try{await mgLoadGroup(s)}catch(_){}
   if(started||mgPool()?.deleting_at)throw Error('Exclusão não concluída. Use Retomar exclusão para continuar. '+e.message);
   throw e;
  }
 });
};
