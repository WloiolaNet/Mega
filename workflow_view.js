'use strict';
let wfGroup='',wfAvailable=null,wfDrafts=[],wfEditing=null;
const wfRpc=(s,name,body)=>mgFetch(s,'/rest/v1/rpc/lab81_'+name,'POST',body);
const wfState=p=>p.deleting_at?'deleting':p.lab81_archived_at?'archived':p.lab81_closed_at?'closed':Lab5.targetResult(p,fullRows,viradaRows)?'result':'waiting';
const wfLabel={deleting:'Exclusão pendente',archived:'Arquivado',closed:'Encerrado',result:'Resultado disponível',waiting:'Aguardando resultado'};
const wfChip=p=>'<span class="wf-state" data-state="'+wfState(p)+'">'+wfLabel[wfState(p)]+'</span>';
function wfResetEditor(clear=true){
 wfEditing=null;mgSourceRecord=null;
 if(clear){for(const id of ['mgPoolName','mgPoolTarget','mgPoolGames','mgPoolPrice','mgSavedPortfolio'])$(id).value='';mgPoolPricePreview()}
 $('wfEditorTitle').textContent='Novo bolão do grupo';$('wfEditorNote').hidden=true;
}
function wfClear(){wfGroup='';wfAvailable=null;wfDrafts=[];wfResetEditor(false);$('wfDraftCard').hidden=true;$('wfDraftList').replaceChildren();$('wfList').replaceChildren();$('wfSearch').value='';$('wfFilter').value='active'}
function wfScope(g){if(wfGroup!==g){wfClear();wfGroup=g;wfResetEditor()}}
function wfCanPublish(){return !!cloudSession&&!!mgGroup()&&!mgArchived()&&mgCan('publish')}
function wfRenderDrafts(){
 $('wfDraftCard').hidden=!wfCanPublish();
 $('wfNewDraft').hidden=!wfCanPublish()||wfAvailable!==true;
 $('wfSaveDraft').hidden=!wfCanPublish()||wfAvailable!==true;
 $('wfDraftMessage').textContent=wfAvailable===false?'Rascunhos ainda não habilitados no banco. A publicação direta da versão anterior permanece disponível.':wfAvailable===null?'Não foi possível verificar os rascunhos. Atualize grupos antes de publicar.':'';
 $('wfDraftList').innerHTML=wfAvailable!==true?'':wfDrafts.length?wfDrafts.map(d=>'<div class="wf-list-row"><div><strong>'+esc(d.name)+'</strong><div class="hint">'+esc(d.kind==='virada'?'Mega da Virada '+d.target:'Concurso '+d.target)+' · '+d.games.length+' jogo(s) · '+esc(mgDate(d.updated_at))+'</div></div><div class="wf-list-actions"><span class="wf-state">Rascunho</span><button class="btn secondary" type="button" data-wf-edit="'+mgId(d.id)+'" data-icon="pencil">Editar</button><button class="btn secondary" type="button" data-wf-discard="'+mgId(d.id)+'" data-icon="x">Descartar</button></div></div>').join(''):'<div class="empty">Nenhum rascunho em aberto.</div>';
}
function wfRenderDirectory(){
 $('wfStart').hidden=!wfCanPublish();const q=$('wfSearch').value.trim().toLocaleLowerCase('pt-BR'),filter=$('wfFilter').value;
 const list=mgPools.filter(p=>((filter==='all')||(filter==='active'?wfState(p)!=='archived':wfState(p)===filter))&&(!q||(p.name+' '+p.target+' '+(p.kind==='virada'?'mega da virada':'mega-sena')).toLocaleLowerCase('pt-BR').includes(q)));
 $('wfList').innerHTML=list.length?list.map(p=>'<div class="wf-list-row '+(p.id===mgPoolId?'wf-selected':'')+'"><div><strong>'+esc(p.name)+'</strong><div class="hint">'+esc(p.kind==='virada'?'Mega da Virada '+p.target:'Concurso '+p.target)+' · '+(p.games?.length||0)+' jogo(s)</div></div><div class="wf-list-actions">'+wfChip(p)+'<button type="button" class="btn secondary" data-wf-open="'+mgId(p.id)+'" data-icon="arrow-right">'+(p.id===mgPoolId?'Selecionado':'Abrir')+'</button></div></div>').join(''):'<div class="empty">Nenhum bolão corresponde aos filtros.</div>';
}
async function wfLoad(s){
 wfRenderDirectory();
 if(!wfCanPublish()){wfDrafts=[];wfAvailable=null;wfResetEditor(false);wfRenderDrafts();return}
 const group=mgGroupId;
 try{
  const rows=await mgFetch(s,'/rest/v1/lab81_drafts?select=*&group_id=eq.'+mgId(group)+'&published_at=is.null&discarded_at=is.null&order=updated_at.desc&limit=500');
  mgRequireSession(s);if(group!==mgGroupId)return;
  if(!Array.isArray(rows)||rows.some(d=>d.group_id!==group||!isUUID(d.id)||!Lab5.safeGames(d.games)||!Number.isSafeInteger(d.revision)))throw Error('Resposta inválida.');
  wfDrafts=rows;wfAvailable=true;
 }catch(e){mgRequireSession(s);if(group!==mgGroupId)return;wfAvailable=e.message.includes('HTTP 404')?false:null;wfDrafts=[];}
 wfRenderDrafts();
}
function wfFillDraft(d){
 if(!wfCanPublish()||d.group_id!==mgGroupId||wfAvailable!==true)return;
 wfEditing={id:d.id,revision:d.revision,group:d.group_id};
 $('mgPoolName').value=d.name;$('mgPoolKind').value=d.kind;$('mgPoolTarget').value=d.target;$('mgPoolGames').value=gameText(d.games);mgSourceRecord=d.source_record_id||null;mgFillPoolPrice(d.reference_price_cents==null?'':d.reference_price_cents/100);
 $('wfEditorTitle').textContent='Editar rascunho';$('wfEditorNote').hidden=false;$('wfEditorNote').textContent='Rascunho salvo no grupo '+mgGroup().name+' · revisão '+d.revision+'. Os integrantes só verão este bolão após publicar.';$('mgPublishPanel').open=true;mgUiSelect('publish');
}
function wfNew(copy=null){
 if(!wfCanPublish())return;
 if(wfEditing&&!confirm('Iniciar um novo rascunho? Alterações ainda não salvas serão descartadas.'))return;
 wfResetEditor();
 if(copy){$('mgPoolName').value=(copy.name+' — cópia').slice(0,100);$('mgPoolKind').value=copy.kind;$('mgPoolTarget').value=copy.target;$('mgPoolGames').value=gameText(copy.games);mgFillPoolPrice(copy.reference_price_cents==null?'':copy.reference_price_cents/100);$('wfEditorNote').hidden=false;$('wfEditorNote').textContent='Cópia somente dos jogos e referência. Cotas, pagamentos, comprovantes e confirmações não são copiados. Ajuste os jogos ou o concurso para evitar uma carteira idêntica.'}
 $('mgPublishPanel').open=true;mgUiSelect('publish');$('mgPoolName').focus();
}
async function wfSave(s){
 if(!wfCanPublish()||wfAvailable!==true)throw Error('Rascunhos indisponíveis. Atualize o grupo.');
 const group=mgId(mgGroupId),name=mgReadText('mgPoolName',100),kind=$('mgPoolKind').value,target=mgPositive($('mgPoolTarget').value,100000),games=parseGamesText($('mgPoolGames').value),price=mgCan('finance')&&$('mgPoolPrice').value.trim()?tpCents($('mgPoolPrice').value,100000):null;
 if(new Set(games.map(g=>[...g].sort((a,b)=>a-b).join(','))).size!==games.length)throw Error('Há jogos duplicados na carteira. Revise antes de salvar.');
 if(!wfEditing)wfEditing={id:crypto.randomUUID(),revision:0,group};
 const c=wfEditing;if(c.group!==group)throw Error('Grupo alterado.');
 const d=await wfRpc(s,'save_draft',{p_id:c.id,p_group:group,p_revision:c.revision,p_name:name,p_kind:kind,p_target:target,p_games:games,p_price:price,p_source:mgSourceRecord||null});
 mgRequireSession(s);if(group!==mgGroupId||!d||d.id!==c.id||d.group_id!==group||!Number.isSafeInteger(d.revision))throw Error('Resposta inválida do rascunho.');
 wfEditing={id:d.id,revision:d.revision,group};
 $('wfEditorTitle').textContent='Editar rascunho';$('wfEditorNote').hidden=false;$('wfEditorNote').textContent='Rascunho salvo · revisão '+d.revision+'. Ainda não publicado.';
 return d;
}
async function wfPublish(s){
 if(wfAvailable!==true)throw Error('Não foi possível verificar o módulo de rascunhos. Atualize grupos e tente novamente.');
 if(!wfCanPublish())throw Error('Publicação não autorizada.');
 const games=parseGamesText($('mgPoolGames').value);
 if(!confirm('Publicar '+games.length+' jogo(s) no grupo '+mgGroup().name+'? Os integrantes autorizados poderão consultar a carteira.'))return;
 const d=await wfSave(s);
 // A draft revision is the idempotency key. If publication succeeds but the response is lost, reload to find the published pool.
 try{mgPoolId=mgId(await wfRpc(s,'publish',{p_group:d.group_id,p_id:d.id,p_revision:d.revision}));mgRequireSession(s)}
 catch(e){mgRequireSession(s);await wfLoad(s);if(!wfDrafts.some(x=>x.id===d.id)){wfResetEditor();await mgLoadGroup(s);throw Error('Não foi possível confirmar a publicação. Confira os bolões publicados antes de repetir. '+e.message)}throw e}
 wfResetEditor();await mgLoadGroup(s);mgUiSelect('pools');mgStatus('Bolão publicado. Jogos, cotas e pagamentos vinculados ao novo bolão.');
}
function wfPoolControls(p,result){
 const locked=!!p.lab81_closed_at,hasRevision=Number.isSafeInteger(p.lab81_revision);
 const steps=[['Publicação',true],[mgCan('finance')?'Cotas atribuídas':'Minhas cotas',mgAlloc.length>0],['Resultado',!!result],['Encerramento',locked]];
 let actions='';
 if(wfCanPublish()&&hasRevision){
  if(!locked)actions+='<button type="button" class="btn secondary" id="wfRename" data-icon="pencil">Renomear</button>';
  actions+='<button type="button" class="btn secondary" id="wfDuplicate" data-icon="copy">Duplicar em rascunho</button>';
  if(mgOwner())actions+=p.lab81_archived_at?'<button class="btn secondary" type="button" data-wf-transition="restore" data-icon="refresh-cw">Restaurar do arquivo</button>':locked?'<button class="btn secondary" type="button" data-wf-transition="reopen" data-icon="refresh-cw">Reabrir</button><button class="btn secondary" type="button" data-wf-transition="archive" data-icon="archive">Arquivar</button>':'<button class="btn secondary" type="button" data-wf-transition="close" data-icon="check-circle">Encerrar bolão</button>';
 }
 return '<div class="wf-management"><div class="wf-dir-head"><div><h4>Ciclo de vida do bolão</h4><p class="hint">'+(locked?'Somente consulta. Registros financeiros e comprovantes preservados.':'Jogos publicados não podem ser substituídos. Alterar os jogos exige uma nova carteira.')+'</p></div>'+wfChip(p)+'</div><div class="wf-steps">'+steps.map(([label,done],i)=>'<div class="wf-step '+(done?'done':'')+'"><span data-icon="'+(done?'check-circle':'circle')+'"></span>'+esc(label)+'</div>').join('')+'</div>'+(locked?'<p class="hint">Encerrado em '+esc(mgDate(p.lab81_closed_at))+' · Resultado central: concurso '+esc(p.lab81_result_contest??'—')+', revisão '+esc(p.lab81_result_revision??'—')+'</p>':'')+(actions?'<div class="controls">'+actions+'</div>':'')+'</div>';
}
function wfBindPool(p){
 $('wfRename')?.addEventListener('click',()=>mgAct(async s=>{const name=prompt('Novo nome do bolão (somente o nome será alterado):',p.name);if(name===null)return;await wfRpc(s,'rename',{p_group:p.group_id,p_pool:mgId(p.id),p_revision:p.lab81_revision,p_name:name.trim()});await mgLoadGroup(s);mgStatus('Nome alterado. Jogos, cotas e comprovantes preservados.')}));
 $('wfDuplicate')?.addEventListener('click',()=>wfNew(p));
 $('mgPoolDetail').querySelectorAll('[data-wf-transition]').forEach(b=>b.onclick=()=>mgAct(async s=>{
  const action=b.dataset.wfTransition;
  const messages={close:'Encerrar '+p.name+'? Confirme que a conferência dos jogos e os registros financeiros estão completos. O banco verificará resultado central, saldos e envios pendentes; os registros ficarão somente para consulta.',archive:'Arquivar '+p.name+'? Todos os registros permanecem disponíveis no filtro Arquivados.',restore:'Restaurar '+p.name+' do arquivo? O bolão permanece encerrado.',reopen:'Reabrir '+p.name+'? A gestão financeira voltará a aceitar alterações autorizadas.'};
  if(!mgOwner()||p.id!==mgPoolId||!messages[action]||!confirm(messages[action]))return;
  await wfRpc(s,'transition',{p_group:p.group_id,p_pool:mgId(p.id),p_revision:p.lab81_revision,p_action:action});await mgLoadGroup(s);mgStatus('Situação do bolão atualizada. Nenhum registro financeiro apagado.');
 }));
}
$('wfSearch').oninput=wfRenderDirectory;$('wfFilter').onchange=wfRenderDirectory;
$('wfStart').onclick=()=>wfNew();$('wfNewDraft').onclick=()=>wfNew();
$('wfSaveDraft').onclick=()=>mgAct(async s=>{await wfSave(s);await wfLoad(s);mgStatus('Rascunho salvo no banco. Ainda não publicado.')});
$('wfList').onclick=e=>{const b=e.target.closest('[data-wf-open]');if(b&&mgPools.some(p=>p.id===b.dataset.wfOpen)){mgUiSelect('pools');mgSelectPool(b.dataset.wfOpen);wfRenderDirectory()}};
$('wfDraftList').onclick=e=>{const edit=e.target.closest('[data-wf-edit]'),discard=e.target.closest('[data-wf-discard]');if(mgBusy)return;if(edit){const d=wfDrafts.find(x=>x.id===edit.dataset.wfEdit);if(d&&(!wfEditing||wfEditing.id===d.id||confirm('Abrir outro rascunho? Alterações ainda não salvas serão descartadas.')))wfFillDraft(d)}else if(discard){const d=wfDrafts.find(x=>x.id===discard.dataset.wfDiscard);if(d)mgAct(async s=>{if(!confirm('Descartar o rascunho '+d.name+'? Nenhum bolão publicado será afetado.'))return;await wfRpc(s,'discard_draft',{p_group:d.group_id,p_id:d.id,p_revision:d.revision});if(wfEditing?.id===d.id)wfResetEditor();await wfLoad(s);mgStatus('Rascunho descartado.')})}};
