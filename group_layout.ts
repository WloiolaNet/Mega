// Abas exclusivamente de apresentação: autorização continua em multi_view.js e nas políticas RLS.
type GroupPane = 'pools' | 'finance' | 'members' | 'publish' | 'audit' | 'transparency' | 'lifecycle';
let mgUiActive: GroupPane = 'pools';
let mgUiPending: GroupPane | null = null;
const mgUiEl = (id: string): HTMLElement | null => document.getElementById(id);
function mgUiAllowed(pane: GroupPane): boolean {
  if (pane === 'pools' || pane === 'transparency' || pane === 'finance') return true;
  if (pane === 'lifecycle') return mgUiEl('mgPaneLifecycle')?.hidden === false;
  if (pane === 'audit') return mgUiEl('mgAuditPanel')?.hidden === false;
  if (mgUiEl('mgOwnerPanel')?.hidden !== false) return false;
  if (pane === 'members') return mgUiEl('mgManageMembers')?.hidden === false || mgUiEl('mgAccessPanel')?.hidden === false;
  return mgUiEl('mgPublishPanel')?.hidden === false;
}
function mgUiRefresh(): void {
  if (mgUiPending) {
    mgUiActive = mgUiPending;
    mgUiPending = null;
  }
  if (!mgUiAllowed(mgUiActive)) mgUiActive = 'pools';
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-mg-tab]')) {
    const pane = button.dataset.mgTab as GroupPane;
    button.hidden = !mgUiAllowed(pane);
    const selected = pane === mgUiActive;
    button.setAttribute('aria-selected',String(selected));
    button.tabIndex = selected ? 0 : -1;
  }
  for (const pane of document.querySelectorAll<HTMLElement>('[data-mg-pane]')) {
    pane.classList.toggle('mg-pane-inactive',pane.dataset.mgPane !== mgUiActive);
  }
}
function mgUiRequest(pane: GroupPane): void { mgUiPending = pane; }
function mgUiSelect(pane: GroupPane): void { mgUiActive = mgUiAllowed(pane) ? pane : 'pools'; mgUiRefresh(); document.dispatchEvent(new CustomEvent('mega-group-pane',{detail:mgUiActive})); }
function mgUiReset(): void { mgUiActive='pools'; mgUiPending=null; mgUiRefresh(); }
(() => {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mg-tab]'));
  for (const tab of tabs) {
    tab.addEventListener('click', () => mgUiSelect(tab.dataset.mgTab as GroupPane));
    tab.addEventListener('keydown', (event: KeyboardEvent) => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      const visible = tabs.filter(t=>!t.hidden&&!t.disabled);
      const i = visible.indexOf(tab);
      if (i<0 || !visible.length) return;
      const next = event.key==='Home'?visible[0]:event.key==='End'?visible[visible.length-1]:visible[(i+(event.key==='ArrowRight'?1:-1)+visible.length)%visible.length];
      if (next) {event.preventDefault();mgUiSelect(next.dataset.mgTab as GroupPane);next.focus();}
    });
  }
  mgUiRefresh();
})();
