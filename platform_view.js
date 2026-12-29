'use strict';
let paUsers=[],paGroups=[],paId='',paOffset=0,paGroupOffset=0,paTotal=0,paGroupTotal=0,paSearch='',paGroupQuery='',paBusy=false,paMailReady=false,paMailConfigured=false,paMailEmail='',paGmailEditable=false,paHistoryReady=false,paRecoverySent=false;
const paRpc=(s,fn,body={})=>mgFetch(s,'/rest/v1/rpc/lab770_'+fn,'POST',body);
const paStatus=t=>status5('paStatus',t);
const paUser=()=>paUsers.find(u=>u.id===paId);
function paClearGmail(){paGmailEditable=false;$('paGmailPanel').hidden=true;$('paGmailPassword').value='';$('paGmailSender').value='';$('paGmailSavedAt').textContent='';$('paGmailSave').disabled=true}
function paClear(){paClearGmail();paResetHistory();paMailReady=false;paMailConfigured=false;paMailEmail='';$('paMailHistory').replaceChildren();$('paMailBadge').textContent='Não verificado';$('paMailAccount').textContent='Teste para a conta confirmada.';$('paMailStatus').textContent='Acesso exclusivo da administração central.';paUsers=[];paGroups=[];paId='';paOffset=0;paGroupOffset=0;paTotal=0;paGroupTotal=0;paSearch='';paGroupQuery='';for(const id of ['paUsers','paMemberships','paEvents','paGroup'])$(id).replaceChildren();$('paDetail').hidden=true;for(const id of ['paSearch','paGroupSearch','paNick','paEmail']){if($(id).tagName==='INPUT')$(id).value='';else $(id).textContent='';}paStatus('Acesso exclusivo da administração central.')}
function paRun(fn){if(paBusy||!cloudSession||!mgPlatformAdmin)return Promise.resolve();const s=cloudSession;paBusy=true;const buttons=[...$('platformadmin').querySelectorAll('button,select,input')];buttons.forEach(b=>b.disabled=true);paStatus('Consultando o banco...');return Promise.resolve().then(()=>fn(s)).catch(e=>{if(cloudSession===s)paStatus(e.message)}).finally(()=>{paBusy=false;if(cloudSession===s){buttons.forEach(b=>b.disabled=false);paControls()}})}
function paCredentialTrusted(){return officialCloud&&cloudConfig?.url===JSON.parse($('deploymentCloud').textContent)?.url.replace(/\/$/,'')}
function paCredentialControls(){$('paGmailSave').disabled=paBusy||!paGmailEditable||!paCredentialTrusted()||!/^[A-Za-z0-9]{16}$/.test($('paGmailPassword').value.replace(/ /g,''))}
function paControls(){ paCredentialControls(); $('paMailSave').disabled=!paMailReady;$('paMailTest').disabled=!paMailReady||!paMailConfigured;const u=paUser();$('paRecovery').disabled=!(u?.email_confirmed_at&&(!u.is_admin||u.id===mgMe())&&paHistoryReady&&paMailConfigured&&paCredentialTrusted());$('paHistoryRefresh').disabled=!u;$('paPrev').disabled=paOffset===0;$('paNext').disabled=paOffset+100>=paTotal;$('paGroupPrev').disabled=paGroupOffset===0;$('paGroupNext').disabled=paGroupOffset+100>=paGroupTotal;$('paCreation').disabled=!u?.email_confirmed_at;$('paSuspension').disabled=!u||u.is_admin||Number(u.owns_count)>0;$('paAssociate').disabled=!u?.email_confirmed_at||u.suspended||!$('paGroup').value}
const paBadge=u=>u.suspended?'Acesso aos grupos suspenso':!u.email_confirmed_at?'Aguardando confirmação':u.is_admin?'Admin central':'Confirmado';
async function paLoad(s){
 const data=await paRpc(s,'directory',{p_search:paSearch,p_offset:paOffset});mgRequireSession(s);
 paUsers=data.users;paTotal=Number(data.total);
 $('paUsers').innerHTML=paUsers.length?paUsers.map(u=>'<tr><td><strong>'+esc(u.email||'Sem e-mail')+'</strong><div class="hint">'+(u.can_create?'Pode criar grupos':'Criação restrita')+'</div></td><td>'+esc(mgDate(u.last_sign_in_at))+'</td><td>'+esc(String(u.groups_count))+'</td><td><span class="pro-tag">'+esc(paBadge(u))+'</span></td><td><button class="btn secondary" data-pa-user="'+mgId(u.id)+'">Gerenciar</button></td></tr>').join(''):'<tr><td colspan="5">Nenhuma conta encontrada.</td></tr>';
 $('paPage').textContent=paTotal?((paOffset+1)+'–'+Math.min(paOffset+100,paTotal)+' de '+paTotal+' contas'):'0 contas';
 $('paUsers').querySelectorAll('[data-pa-user]').forEach(b=>b.onclick=()=>paRun(async s=>{paResetHistory();paId=mgId(b.dataset.paUser);paGroupOffset=0;await paDetail(s);$('paDetail').scrollIntoView({behavior:'smooth',block:'start'});paStatus('Vínculos carregados.')})); 
 if(paUser())await paDetail(s);else{$('paDetail').hidden=true;paId='';}
}
async function paGroupLoad(s){
 const data=await paRpc(s,'groups',{p_offset:paGroupOffset,p_search:paGroupQuery});mgRequireSession(s);paGroups=data.groups;paGroupTotal=Number(data.total);
 $('paGroup').innerHTML=mgOptions(paGroups.filter(g=>!g.archived_at),'Selecione um grupo','',g=>g.name+' · '+(g.owner_email||'Proprietário')+' · '+g.member_count+' integrantes');
 $('paGroupPage').textContent=paGroupTotal?((paGroupOffset+1)+'–'+Math.min(paGroupOffset+100,paGroupTotal)+' de '+paGroupTotal+' grupos'):'Nenhum grupo';
}
async function paDetail(s){
 const u=paUser();if(!u)return;
 const rows=await paRpc(s,'memberships',{p_user:mgId(u.id)});mgRequireSession(s);
 $('paDetail').hidden=false;$('paEmail').textContent=u.email||'Sem e-mail';$('paState').textContent=paBadge(u);$('paCreation').textContent=u.can_create?'Revogar criação de grupos':'Autorizar criação de grupos';$('paSuspension').textContent=u.suspended?'Desbloquear acesso aos grupos':'Bloquear acesso aos grupos';
 $('paMemberships').innerHTML=rows.length?rows.map(m=>'<tr><td>'+esc(m.name)+'</td><td>'+esc(m.is_owner?'Proprietário':({viewer:'Visualizador',participant:'Participante',administrator:'Administrador delegado'})[m.access_role]||'Visualizador')+'</td><td>'+esc(m.archived_at?'Arquivado':m.active?(u.suspended?'Suspenso':'Ativo'):'Revogado')+'</td><td>'+(!m.is_owner&&!m.archived_at&&m.active?'<button class="btn secondary" data-pa-revoke="'+mgId(m.group_id)+'">Revogar vínculo</button>':'—')+'</td></tr>').join(''):'<tr><td colspan="4">Nenhum grupo vinculado.</td></tr>';
 $('paMemberships').querySelectorAll('[data-pa-revoke]').forEach(b=>b.onclick=()=>paRun(async s=>{if(!confirm('Revogar somente este vínculo? Cotas e comprovantes serão preservados.'))return;await paRpc(s,'manage_member',{p_user:mgId(paId),p_group:mgId(b.dataset.paRevoke),p_add:false,p_nickname:''});await paLoad(s);paStatus('Vínculo revogado. Histórico preservado.')}));
 await paGroupLoad(s);await paLoadAccountHistory(s);
}
async function paAudit(s){const a=await paRpc(s,'audit_list');mgRequireSession(s);$('paEvents').innerHTML=a.length?a.map(e=>'<tr><td>'+esc(mgDate(e.created_at))+'</td><td>'+esc(e.actor||'—')+'</td><td>'+esc(e.subject||'—')+'</td><td>'+esc(e.group_name||'—')+'</td><td>'+esc(e.action.replaceAll('_',' '))+'</td></tr>').join(''):'<tr><td colspan="5">Nenhuma alteração registrada.</td></tr>'}
function paOpen(){paRun(async s=>{await paLoad(s);await paAudit(s);await paMailLoad(s);paStatus('Diretório atualizado.')})}
$('paRefresh').onclick=paOpen;
$('paFind').onclick=()=>paRun(async s=>{paSearch=$('paSearch').value.trim();paOffset=0;await paLoad(s);paStatus('Pesquisa concluída.')});
$('paSearch').onkeydown=e=>{if(e.key==='Enter')$('paFind').click()};
$('paPrev').onclick=()=>paRun(async s=>{paOffset=Math.max(0,paOffset-100);await paLoad(s);paStatus('Diretório atualizado.')});
$('paNext').onclick=()=>paRun(async s=>{paOffset+=100;await paLoad(s);paStatus('Diretório atualizado.')});
$('paGroupFind').onclick=()=>paRun(async s=>{paGroupQuery=$('paGroupSearch').value.trim();paGroupOffset=0;await paGroupLoad(s);paStatus('Grupos localizados.')});
$('paGroupPrev').onclick=()=>paRun(async s=>{paGroupOffset=Math.max(0,paGroupOffset-100);await paGroupLoad(s);paStatus('Grupos atualizados.')});
$('paGroupNext').onclick=()=>paRun(async s=>{paGroupOffset+=100;await paGroupLoad(s);paStatus('Grupos atualizados.')});
$('paGroup').onchange=paControls;
$('paCreation').onclick=()=>paRun(async s=>{const u=paUser();if(!u||!confirm((u.can_create?'Revogar':'Autorizar')+' criação de novos grupos para '+u.email+'?'))return;await paRpc(s,'set_creation',{p_user:mgId(u.id),p_enabled:!u.can_create});await paLoad(s);paStatus('Autorização atualizada.')});
$('paSuspension').onclick=()=>paRun(async s=>{const u=paUser();if(!u||!confirm((u.suspended?'Reativar':'Suspender')+' o acesso MultiGroup de '+u.email+'? Nenhum dado financeiro será apagado.'))return;await paRpc(s,'set_suspended',{p_user:mgId(u.id),p_suspended:!u.suspended});await paLoad(s);paStatus('Situação atualizada.')});
$('paAssociate').onclick=()=>paRun(async s=>{const u=paUser(),g=paGroups.find(x=>x.id===$('paGroup').value);if(!u||!g||!confirm('Associar '+u.email+' como visualizador de '+g.name+'?'))return;await paRpc(s,'manage_member',{p_user:mgId(u.id),p_group:mgId(g.id),p_add:true,p_nickname:$('paNick').value.trim()});$('paNick').value='';await paLoad(s);paStatus('Usuário associado. O proprietário pode configurar o perfil.')});
$('paAudit').onclick=()=>paRun(async s=>{await paAudit(s);paStatus('Auditoria atualizada.')});

const paMailRpc=(s,fn,body={})=>mgFetch(s,'/rest/v1/rpc/lab771_'+fn,'POST',body);
const paMailMessage=t=>$('paMailStatus').textContent=t;
const paMailState={accepted:'Aceito pelo provedor',failed:'Falhou',processing:'Processando',uncertain:'Envio não confirmado',rate_limited:'Limite temporário',not_configured:'Não configurado',unavailable:'Indisponível'};
const paMailReason={not_configured:'Credenciais ausentes',provider_rejected:'Provedor recusou',connection:'Falha de conexão',delivery_ambiguous:'Entrega incerta',invalid_address:'Destino indisponível'};
async function paMailLoad(s){
 paClearGmail();paMailReady=false;paMailConfigured=false;paMailEmail='';$('paMailHistory').replaceChildren();$('paMailBadge').textContent='Verificando...';
 try{
  const c=await paMailRpc(s,'config');mgRequireSession(s);if(!['gmail','resend'].includes(c.provider))throw Error('Configuração inválida.');
  paMailReady=true;paMailEmail=c.email||'';$('paMailProvider').value=c.provider;$('paMailAccount').textContent='Destinatário do teste: '+(paMailEmail||'conta confirmada');
  const logs=await paMailRpc(s,'history');mgRequireSession(s);
  $('paMailHistory').innerHTML=logs.length?logs.map(l=>'<tr><td>'+esc(mgDate(l.created_at))+'</td><td>'+esc(({invite:'Convite',test:'Teste',pool:'Publicação',receipt:'Comprovante',recovery:'Recuperação de senha'})[l.kind]||l.kind)+'</td><td>'+esc(l.recipient_mask)+'</td><td>'+esc(l.group_name||'—')+'</td><td>'+esc(l.provider==='gmail'?'Gmail':'Resend')+'</td><td><span class="pro-tag">'+esc(paMailState[l.status]||l.status)+'</span>'+(l.reason?'<div class="hint">'+esc(paMailReason[l.reason]||'Falha não detalhada')+'</div>':'')+'</td></tr>').join(''):'<tr><td colspan="6">Nenhum envio registrado nesta versão.</td></tr>';
  try{const e=await mgFetch(s,'/functions/v1/send-group-invite','POST',{kind:'status'});mgRequireSession(s);paMailConfigured=e?.status==='configured'&&e.provider===c.provider;$('paMailBadge').textContent=paMailConfigured?'Credenciais cadastradas':e?.status==='not_configured'?'Credenciais pendentes':'Serviço indisponível';paGmailEditable=e?.gmail_editable===true&&c.provider==='gmail'&&paCredentialTrusted();$('paGmailPanel').hidden=!paGmailEditable;
  if(paGmailEditable){$('paGmailSender').value=e.gmail_sender||'';$('paGmailBadge').textContent=({platform:'Cadastrada na plataforma',environment:'Cadastrada no servidor',invalid:'Substituir credencial',none:'Não cadastrada'})[e.gmail_source]||'Não verificada';$('paGmailSavedAt').textContent=e.gmail_updated_at?'Última alteração: '+mgDate(e.gmail_updated_at):''}
  paMailMessage(paMailConfigured?'Pronto para teste. A conexão com o provedor ainda precisa ser validada.':paGmailEditable?'Cadastre a senha de aplicativo do Gmail abaixo.':'Configure as credenciais do provedor no Supabase para habilitar envios.')}catch(e){mgRequireSession(s);$('paMailBadge').textContent='Serviço indisponível';paMailMessage('Função de e-mail ainda não disponível.')}
 }catch(e){mgRequireSession(s);$('paMailBadge').textContent='Indisponível';$('paMailAccount').textContent='Teste não habilitado.';paMailMessage('Configuração de e-mail indisponível. Verifique a migração 7.7.1.')}
}
$('paMailRefresh').onclick=()=>paRun(paMailLoad);
$('paMailSave').onclick=()=>paRun(async s=>{if(!paMailReady)return;const p=$('paMailProvider').value;if(!confirm('Alterar o provedor para todos os convites e avisos do aplicativo?'))return;await paMailRpc(s,'set_provider',{p_provider:p});await paMailLoad(s);paStatus('Provedor atualizado.')});
$('paMailTest').onclick=()=>paRun(async s=>{if(!paMailReady||!paMailConfigured||!confirm('Enviar um e-mail de teste para '+paMailEmail+'?'))return;paMailMessage('Enviando teste...');const data=await mgFetch(s,'/functions/v1/send-group-invite','POST',{kind:'test'});await paMailLoad(s);paMailMessage((paMailState[data?.status]||'Envio não confirmado')+(data?.reason?' · '+(paMailReason[data.reason]||''):'')+'. Consulte também sua caixa de entrada e spam.')});

$('paGmailPassword').oninput=paCredentialControls;
$('paGmailSave').onclick=()=>paRun(async s=>{
 if(!paGmailEditable||!paCredentialTrusted())return;
 let password=$('paGmailPassword').value.replace(/ /g,'');
 if(!/^[A-Za-z0-9]{16}$/.test(password)){paMailMessage('Informe os 16 caracteres da senha de aplicativo.');return}
 if(!confirm('Salvar ou substituir a senha de aplicativo do Gmail para os convites e avisos da plataforma?'))return;
 $('paGmailPassword').value='';paMailMessage('Salvando credencial por conexão segura...');
 try{
  const data=await mgFetch(s,'/functions/v1/send-group-invite','POST',{kind:'save_gmail',password});
  if(data?.status!=='saved')throw Error('Falha');
  await paMailLoad(s);await paAudit(s);paMailMessage('Credencial salva com segurança. Envie um e-mail de teste para verificar a conexão.');paStatus('Credencial do Gmail atualizada.');
 }catch{if(cloudSession===s)paMailMessage('Não foi possível salvar a credencial. Verifique seu acesso e tente novamente.')}
 finally{password='';$('paGmailPassword').value=''}
});
window.addEventListener('pagehide',()=>{$('paGmailPassword').value=''});

// 7.7.4: histórico mínimo e recuperação administrativa, sem retornar links ou credenciais.
function paResetHistory(){
 paHistoryReady=false;paRecoverySent=false;$('paRecovery').textContent='Enviar link de redefinição';$('paRecovery').disabled=true;
 $('paRecoveryStatus').textContent='';$('paHistoryStatus').textContent='Selecione uma conta para consultar.';
 $('paLastSignIn').textContent='—';$('paAuthEvents').replaceChildren();$('paRecoveryEvents').replaceChildren();$('paAccountHistory').open=false;
}
async function paLoadAccountHistory(s){
 const u=paUser();if(!u)return;paHistoryReady=false;
 $('paAuthEvents').replaceChildren();$('paRecoveryEvents').replaceChildren();$('paLastSignIn').textContent=mgDate(u.last_sign_in_at);$('paHistoryStatus').textContent='Consultando...';
 try{
  const r=await mgFetch(s,'/rest/v1/rpc/lab774_account_history','POST',{p_user:mgId(u.id)});mgRequireSession(s);
  if(!r||!Array.isArray(r.events)||!Array.isArray(r.recovery))throw Error('Resposta inválida');
  paHistoryReady=true;$('paLastSignIn').textContent=mgDate(r.last_sign_in_at);
  $('paHistoryStatus').textContent=r.auth_log_available?'Até 50 eventos disponíveis no registro de autenticação. Eventos de login não comprovam leitura ou participação no bolão.':'Histórico detalhado indisponível neste banco. Último login e solicitações da plataforma permanecem visíveis.';
  const labels={login:'Evento de entrada',logout:'Saída',user_recovery_requested:'Recuperação solicitada',user_updated_password:'Senha atualizada',user_signedup:'Cadastro',user_repeated_signup:'Tentativa de novo cadastro',user_confirmation_requested:'Confirmação solicitada'};
  $('paAuthEvents').innerHTML=r.events.length?r.events.map(e=>'<tr><td>'+esc(mgDate(e.created_at))+'</td><td>'+esc(labels[e.action]||'Evento de autenticação')+'</td></tr>').join(''):'<tr><td colspan="2">Nenhum evento disponível.</td></tr>';
  $('paRecoveryEvents').innerHTML=r.recovery.length?r.recovery.map(e=>'<tr><td>'+esc(mgDate(e.created_at))+'</td><td><span class="pro-tag">'+esc(paMailState[e.status]||'Indisponível')+'</span></td></tr>').join(''):'<tr><td colspan="2">Nenhum link solicitado pela administração.</td></tr>';
  paRecoverySent=r.recovery.length>0;$('paRecovery').textContent=paRecoverySent?'Reenviar link de recuperação':'Enviar link de redefinição';
 }catch(e){mgRequireSession(s);$('paHistoryStatus').textContent='Histórico ainda não habilitado no banco. Aplique a migração 7.7.4.';}
}
$('paHistoryRefresh').onclick=()=>paRun(paLoadAccountHistory);
$('paRecovery').onclick=()=>paRun(async s=>{
 const u=paUser();if(!u?.email_confirmed_at||!paHistoryReady||!paMailConfigured||!paCredentialTrusted()||(u.is_admin&&u.id!==mgMe()))return;
 if(!confirm('Enviar um link de redefinição de senha somente para '+u.email+'? A conta e a senha atual permanecem inalteradas até que o próprio usuário utilize o link.'))return;
 $('paRecoveryStatus').textContent='Solicitando envio...';
 try{
  const r=await mgFetch(s,'/functions/v1/send-group-invite','POST',{kind:'recovery',target:mgId(u.id)});mgRequireSession(s);
  const labels={accepted:'Link aceito pelo provedor. O usuário deve verificar a caixa de entrada e spam.',rate_limited:'Aguarde pelo menos 5 minutos entre solicitações para esta conta.',failed:'Não foi possível encaminhar o link. Verifique o diagnóstico do serviço.',not_configured:'Configure o provedor de e-mail.',uncertain:'Envio não confirmado. Aguarde antes de solicitar outro link.',unavailable:'Serviço de recuperação indisponível.'};
  $('paRecoveryStatus').textContent=labels[r?.status]||'Solicitação não confirmada.';
  await paLoadAccountHistory(s);await paAudit(s);
 }catch(e){if(cloudSession===s)$('paRecoveryStatus').textContent='Não foi possível confirmar o envio. Verifique a configuração do serviço.';}
});
