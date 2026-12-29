'use strict';
// Private permission administration. The server checks owner, group, profile revision and membership.
let pgSession=null,pgBusy=false,pgEpoch=0,pgGroups=[],pgUsers=[],pgRoles=[],pgGroupId='',pgRoleId='',pgUserId='',pgTab='roles';
const pgStatus=t=>status5('pgStatus',t),pgRole=()=>pgRoles.find(x=>x.id===pgRoleId),pgUser=()=>pgUsers.find(x=>x.user_id===pgUserId),pgOwnerGroup=()=>pgGroups.find(g=>g.id===pgGroupId&&g.owner_id===mgMe());
const pgCount=id=>pgUsers.filter(u=>u.active&&u.permission_group_id===id).length;
const pgLabels={members:'Convidar e revogar usuários comuns',publish:'Publicar bolões e carteiras',finance:'Gerenciar cotas, pagamentos e comprovantes',audit:'Consultar auditoria e visualizações',receipt:'Enviar próprio comprovante',ack:'Confirmar ciência dos jogos'};
const pgLegacy=m=>({viewer:'Consulta básica',participant:'Participante',administrator:'Permissões individuais legadas'})[m.access_role]||'Consulta básica';
function pgNameOf(m){return m.user_id===pgOwnerGroup()?.owner_id?'Proprietário':!m.active?'—':pgRoles.find(r=>r.id===m.permission_group_id)?.name||pgLegacy(m)}
function pgClear(){
 pgEpoch++;pgBusy=false;pgSession=null;pgGroups=[];pgUsers=[];pgRoles=[];pgGroupId='';pgRoleId='';pgUserId='';pgTab='roles';
 $('pgWorkspace').hidden=true;$('pgGroup').replaceChildren();$('pgRoleList').replaceChildren();$('pgUserRows').replaceChildren();$('pgUser').replaceChildren();$('pgAssignRole').replaceChildren();$('pgAssignmentPreview').replaceChildren();$('pgCurrentAccess').textContent='';$('pgName').value='';$('pgActions').replaceChildren();$('pgMenus').replaceChildren();
 $('pgScope').textContent='Selecione um de seus grupos privados.';pgStatus('A administração é exclusiva do proprietário.');pgControls();
}
function pgControls(){
 const disabled=pgBusy||!pgOwnerGroup();for(const id of ['pgManage','pgTabRoles','pgTabUsers','pgNew','pgName','pgSelectActions','pgSelectMenus','pgSave','pgReset','pgUser','pgAssignRole'])$(id).disabled=disabled;
 $('pgGroup').disabled=pgBusy;$('pgRefresh').disabled=pgBusy;
 for(const el of document.querySelectorAll('#pgWorkspace input[type=checkbox],#pgRoleList button,#pgUserRows button'))el.disabled=disabled;
 const r=pgRole(),u=pgUser(),target=pgRoles.find(x=>x.id===$('pgAssignRole').value);
 $('pgDuplicate').disabled=disabled||!r;$('pgDelete').disabled=disabled||!r||!!r.builtin_key||pgCount(r.id)>0;
 $('pgAssign').disabled=disabled||!u||!u.active||u.user_id===pgOwnerGroup()?.owner_id||!target||target.id===u.permission_group_id;
 $('pgRevoke').disabled=disabled||!u||!u.active||u.user_id===pgOwnerGroup()?.owner_id;
}
function pgRequire(s,e){mgRequireSession(s);if(e!==pgEpoch)throw Error('Administração atualizada; repita a operação.')}
function pgAct(action){
 if(!cloudSession||pgBusy)return;
 const s=cloudSession,e=pgEpoch;pgSession=s;pgBusy=true;pgControls();pgStatus('Consultando o banco...');
 return Promise.resolve().then(()=>{pgRequire(s,e);return action(s,e)}).catch(err=>{if(cloudSession===s&&e===pgEpoch)pgStatus(err.message)}).finally(()=>{if(e===pgEpoch){pgBusy=false;pgControls()}});
}
function pgSwitch(tab){
 pgTab=tab;$('pgRolesPanel').hidden=tab!=='roles';$('pgUsersPanel').hidden=tab!=='users';$('pgTabRoles').setAttribute('aria-selected',String(tab==='roles'));$('pgTabUsers').setAttribute('aria-selected',String(tab==='users'));pgControls();
}
function pgEditor(r,copy=false){
 pgRoleId=copy?'':r?.id||'';$('pgName').value=r?(copy?(r.name+' - cópia').slice(0,60):r.name):'';
 $('pgEditorTitle').textContent=copy?'Duplicar grupo de permissões':r?'Editar grupo de permissões':'Novo grupo de permissões';
 $('pgEditorMeta').textContent=r&&!copy?pgCount(r.id)+' integrante(s) vinculado(s) · revisão '+r.revision:'Novo perfil. Nenhum integrante será alterado até a atribuição.';
 const checks=(labels,values,key)=>Object.entries(labels).map(([k,l])=>'<label><input type="checkbox" '+key+'="'+esc(k)+'" '+(values?.includes(k)?'checked':'')+'> <span>'+esc(l)+'</span></label>').join('');
 $('pgActions').innerHTML=checks(pgLabels,r?.permissions,'data-pg-action');$('pgMenus').innerHTML=checks(mgMenuLabels,r?.menus,'data-pg-menu');
 pgRenderList();pgWarn();pgControls();
}
function pgWarn(){
 for(const [id,key] of [['pgSelectActions','data-pg-action'],['pgSelectMenus','data-pg-menu']]){const list=[...document.querySelectorAll('['+key+']')];$(id).textContent=list.length&&list.every(x=>x.checked)?'Desmarcar todas':'Marcar todas';}
 const high=document.querySelector('#pgActions [data-pg-action="finance"]:checked'),r=pgRole();
 const w=$('pgEditorWarning');w.hidden=!high&&!(r&&pgCount(r.id)>0);w.textContent=(r&&pgCount(r.id)>0?'Salvar atualizará as permissões de '+pgCount(r.id)+' integrante(s) vinculado(s). ':'')+(high?'A opção financeira permite consultar comprovantes privados e registrar conferências.':'');
}
function pgReadChecks(key){return [...document.querySelectorAll('#pgWorkspace ['+key+']:checked')].map(x=>x.getAttribute(key))}
function pgRenderList(){
 $('pgRoleList').innerHTML=pgRoles.length?pgRoles.map(r=>'<button type="button" class="access-role-item" data-pg-role="'+mgId(r.id)+'" aria-pressed="'+(r.id===pgRoleId)+'"><strong>'+esc(r.name)+'</strong><small>'+pgCount(r.id)+' usuário(s) · '+(r.builtin_key?'Padrão':'Personalizado')+'</small></button>').join(''):'<div class="empty">Nenhum grupo de permissões.</div>';
 $('pgRoleList').querySelectorAll('[data-pg-role]').forEach(b=>b.onclick=()=>pgEditor(pgRoles.find(r=>r.id===b.dataset.pgRole)));
}
function pgRenderUsers(){
 const g=pgOwnerGroup(),selectable=pgUsers.filter(m=>m.active&&m.user_id!==g?.owner_id);
 $('pgUserRows').innerHTML=pgUsers.length?pgUsers.map(m=>'<tr><td>'+esc(m.nickname)+'</td><td>'+esc(pgNameOf(m))+'</td><td><span class="pro-tag '+(!m.active?'tag-warning':'')+'">'+(m.active?'Ativo':'Revogado')+'</span></td><td>'+(m.user_id!==g?.owner_id?'<div class="mg-member-actions">'+(m.active?'<button type="button" class="btn secondary access-user-action" data-pg-user="'+mgId(m.user_id)+'">Configurar</button>':'')+'<button type="button" class="btn secondary mg-danger-outline" data-icon="trash-2" data-pg-delete-member="'+mgId(m.user_id)+'">Excluir do grupo</button></div>':'—')+'</td></tr>').join(''):'<tr><td colspan="4">Nenhum usuário.</td></tr>';
 $('pgUser').innerHTML='<option value="">Selecione um integrante</option>'+selectable.map(m=>'<option value="'+mgId(m.user_id)+'">'+esc(m.nickname)+'</option>').join('');
 pgUserId=selectable.some(m=>m.user_id===pgUserId)?pgUserId:selectable[0]?.user_id||'';$('pgUser').value=pgUserId;
 $('pgAssignRole').innerHTML=mgOptions(pgRoles,'Selecione um grupo de permissões','',r=>r.name);
 $('pgUserRows').querySelectorAll('[data-pg-user]').forEach(b=>b.onclick=()=>{pgUserId=b.dataset.pgUser;$('pgUser').value=pgUserId;pgPickUser();$('pgUser').focus()});
 $('pgUserRows').querySelectorAll('[data-pg-delete-member]').forEach(b=>b.onclick=()=>{const m=pgUsers.find(x=>x.user_id===b.dataset.pgDeleteMember);if(!m||m.user_id===g?.owner_id)return;pgAct(async(s,e)=>{if(await mgDeleteMember(s,g.id,m.user_id,m.nickname,pgStatus)){pgRequire(s,e);await pgReadGroup(s,e);pgStatus(m.nickname+' foi excluído somente deste grupo.')}})});
 pgPickUser();
}
function pgPickUser(){pgUserId=$('pgUser').value;const u=pgUser();$('pgCurrentAccess').textContent=u?'Acesso atual: '+pgNameOf(u):'Selecione um integrante ativo.';$('pgAssignRole').value=u?.permission_group_id||'';pgPreview()}
function pgPreview(){
 const r=pgRoles.find(x=>x.id===$('pgAssignRole').value),el=$('pgAssignmentPreview');
 if(!r)el.replaceChildren();else el.innerHTML='<div class="access-preview"><strong>'+esc(r.name)+'</strong><p class="hint">Meus grupos e consulta básica incluídos.</p><p><strong>Ações:</strong> '+esc(r.permissions.map(k=>pgLabels[k]).join(', ')||'Somente consulta')+'</p><p><strong>Menus:</strong> '+esc(r.menus.map(k=>mgMenuLabels[k]).join(', ')||'Meus grupos')+'</p></div>';
 pgControls();
}
async function pgReadGroup(s,e,selectedRole=pgRoleId){
 pgRequire(s,e);const g=pgOwnerGroup();$('pgWorkspace').hidden=true;pgUsers=[];pgRoles=[];pgRoleId='';pgUserId='';
 if(!g){pgStatus('Nenhum grupo privado administrado.');return}
 const q='&group_id=eq.'+mgId(g.id);
 const [roles,users]=await Promise.all([mgList(s,'permission_groups',q+'&order=created_at.asc&limit=100'),mgList(s,'members',q+'&order=joined_at.asc&limit=1000')]);pgRequire(s,e);
 if(!users.some(u=>u.user_id===s.user.id&&u.active)||roles.some(r=>r.group_id!==g.id)||users.some(m=>m.group_id!==g.id))throw Error('Grupo indisponível ou acesso não autorizado.');
 pgRoles=roles;pgUsers=users;
 $('pgScope').textContent=g.name+' · '+users.filter(m=>m.active).length+' integrante(s) ativo(s) · '+roles.length+' grupo(s) de permissões';
 $('pgWorkspace').hidden=false;pgEditor(roles.find(r=>r.id===selectedRole)||roles[0]);pgRenderUsers();pgSwitch(pgTab);pgStatus('Grupos de permissões e usuários carregados.');
}
async function pgLoad(s,e){
 pgRequire(s,e);$('pgWorkspace').hidden=true;
 const groups=await mgList(s,'groups','&owner_id=eq.'+mgId(s.user.id)+'&order=created_at.desc&limit=500');pgRequire(s,e);
 pgGroups=groups.filter(g=>g.owner_id===s.user.id&&!g.archived_at);if(!pgGroups.some(g=>g.id===pgGroupId))pgGroupId=pgGroups.find(g=>g.id===mgGroupId)?.id||pgGroups[0]?.id||'';
 $('pgGroup').innerHTML=mgOptions(pgGroups,'Selecione um grupo privado',pgGroupId,g=>g.name);
 await pgReadGroup(s,e);
}
function pgOpen(){if(!cloudSession)return;if(pgSession&&pgSession!==cloudSession)pgClear();pgAct(pgLoad)}
$('pgGroup').onchange=()=>{pgGroupId=$('pgGroup').value;pgRoleId='';pgAct(pgReadGroup)};
$('pgRefresh').onclick=()=>pgAct(pgLoad);
$('pgManage').onclick=()=>{if(!pgOwnerGroup())return;mgPendingGroup=pgGroupId;mgPendingPool=null;if(typeof mgUiRequest==='function')mgUiRequest('members');setPage('multigroup')};
$('pgTabRoles').onclick=()=>pgSwitch('roles');$('pgTabUsers').onclick=()=>pgSwitch('users');
$('pgNew').onclick=()=>pgEditor(null);$('pgDuplicate').onclick=()=>pgEditor(pgRole(),true);$('pgReset').onclick=()=>pgEditor(pgRole());
$('pgActions').onchange=pgWarn;$('pgMenus').onchange=pgWarn;
for(const [id,key] of [['pgSelectActions','data-pg-action'],['pgSelectMenus','data-pg-menu']])$(id).onclick=()=>{const list=[...document.querySelectorAll('['+key+']')],all=list.every(x=>x.checked);list.forEach(x=>x.checked=!all);pgWarn()};
$('pgSave').onclick=()=>{
 const r=pgRole(),name=$('pgName').value.trim(),permissions=pgReadChecks('data-pg-action'),menus=pgReadChecks('data-pg-menu'),n=r?pgCount(r.id):0;
 if(!name||!pgOwnerGroup()){pgStatus('Informe o nome do grupo de permissões.');return}
 if(r&&!confirm('Salvar "'+name+'" e atualizar '+n+' integrante(s) vinculado(s) em '+pgOwnerGroup().name+'?'+(permissions.includes('finance')?' Inclui acesso a comprovantes privados.':'')))return;
 pgAct(async(s,e)=>{const id=mgId(await mgRpc(s,'save_permission_group',{p_group:mgId(pgGroupId),p_profile:r?.id||null,p_name:name,p_permissions:permissions,p_menus:menus,p_revision:r?.revision||null,p_expected_members:n}));pgRequire(s,e);await pgReadGroup(s,e,id);pgStatus('Grupo de permissões salvo.'+(r?' Acesso atualizado para '+n+' integrante(s).':''))});
};
$('pgDelete').onclick=()=>{const r=pgRole();if(!r||r.builtin_key||pgCount(r.id)||!confirm('Excluir o grupo de permissões sem integrantes "'+r.name+'"?'))return;pgAct(async(s,e)=>{await mgRpc(s,'delete_permission_group',{p_group:mgId(pgGroupId),p_profile:mgId(r.id),p_revision:r.revision});pgRequire(s,e);await pgReadGroup(s,e,'');pgStatus('Grupo de permissões excluído.')})};
$('pgUser').onchange=pgPickUser;$('pgAssignRole').onchange=pgPreview;
$('pgAssign').onclick=()=>{
 const u=pgUser(),r=pgRoles.find(x=>x.id===$('pgAssignRole').value);
 if(!u||!r||!confirm('Atribuir "'+r.name+'" a '+u.nickname+' em '+pgOwnerGroup().name+'?'+(r.permissions.includes('finance')?' Inclui comprovantes privados.':'')))return;
 pgAct(async(s,e)=>{await mgRpc(s,'assign_permission_group',{p_group:mgId(pgGroupId),p_user:mgId(u.user_id),p_profile:mgId(r.id),p_revision:r.revision,p_expected_profile:u.permission_group_id||null});pgRequire(s,e);await pgReadGroup(s,e,pgRoleId);$('pgUser').value=u.user_id;pgPickUser();pgStatus('Grupo de permissões atribuído a '+u.nickname+'.')});
};
$('pgRevoke').onclick=()=>{const u=pgUser();if(!u||!confirm('Revogar o acesso de '+u.nickname+'? Cotas e pagamentos serão preservados.'))return;pgAct(async(s,e)=>{await mgRpc(s,'revoke_member',{p_group:mgId(pgGroupId),p_user:mgId(u.user_id)});pgRequire(s,e);await pgReadGroup(s,e);pgStatus('Acesso revogado.')})};
pgClear();
