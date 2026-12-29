// Camada de interface 7.2. Não concede acesso nem altera a autenticação.
((): void => {
  type PageButton = HTMLButtonElement & { dataset: DOMStringMap & { page?: string } };
  const id = <T extends HTMLElement>(name: string): T | null => document.getElementById(name) as T | null;
  const sidebar = document.querySelector<HTMLElement>('.sidebar');
  const nav = document.querySelector<HTMLElement>('.nav');
  const menuButton = id<HTMLButtonElement>('modernMenuToggle');
  const filter = id<HTMLInputElement>('modernNavFilter');
  const filterBox = id<HTMLElement>('modernSearch');
  const clear = id<HTMLButtonElement>('modernSearchClear');
  const empty = id<HTMLElement>('modernNoResults');
  const app = id<HTMLElement>('appShell');
  if (!sidebar || !nav || !menuButton || !filter || !filterBox || !clear || !empty || !app) return;

  const mobile = window.matchMedia('(max-width: 900px)');
  const buttons = Array.from(nav.querySelectorAll<PageButton>('button[data-page]'));
  const norm = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
  const categories: ReadonlyArray<{label: string; pages: readonly string[]}> = [
    {label:'Gestão de bolões',pages:['central','notifications','multigroup','groups']},
    {label:'Inteligência e análises',pages:['overview','dashboard','officialresults','intelligence','generator','conference','mygames','budget','expert','models','backtest','simulation','history']},
    {label:'Administração do sistema',pages:['access','platformadmin','security','settings']}
  ];
  const labels = categories.map(({label,pages}) => {
    const heading = document.createElement('div');
    heading.className='nav-category';
    heading.textContent=label;
    const items=pages.map(page=>buttons.find(button=>button.dataset.page===page)).filter((button): button is PageButton=>!!button);
    if(items.length){nav.appendChild(heading);for(const item of items)nav.appendChild(item);}
    return {heading,items};
  });
  function updateFilter(): void {
    const query = norm(filter!.value.trim());
    let visible = 0;
    for (const button of buttons) {
      const aliases = button.dataset.page==='notifications' ? ' central de notificações comunicados e alertas alarmes mensagens nova mensagem' : '';
      const matches = !query || norm((button.textContent || '')+aliases).includes(query);
      button.classList.toggle('nav-filtered',!matches);
      if (!button.hidden && matches) visible++;
      if (button.classList.contains('active')) button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    }
    for (const {heading,items} of labels) heading.hidden = !items.some(b=>!b.hidden&&!b.classList.contains('nav-filtered'));
    empty!.hidden = visible>0 || !query;
    clear!.hidden = !query;
    filterBox!.hidden = buttons.filter(b=>!b.hidden).length < 4 && !query;
  }
  function toggleMenu(open: boolean, focus = false): void {
    const expanded = mobile.matches && open && !app!.hidden;
    sidebar!.classList.toggle('menu-open',expanded);
    menuButton!.setAttribute('aria-expanded',String(expanded));
    menuButton!.setAttribute('aria-label',expanded?'Fechar menu':'Abrir menu');
    if (focus && expanded) (filterBox!.hidden ? buttons.find(b=>!b.hidden) : filter)?.focus();
    if (!expanded && mobile.matches) {
      filter!.value='';
      updateFilter();
    }
  }
  menuButton.addEventListener('click',()=>toggleMenu(menuButton.getAttribute('aria-expanded')!=='true',true));
  filter.addEventListener('input',updateFilter);
  clear.addEventListener('click',()=>{filter.value='';updateFilter();filter.focus();});
  filter.addEventListener('keydown',(event:KeyboardEvent)=>{
    if(event.key==='Enter'){
      const allowed=buttons.find(b=>!b.hidden&&!b.classList.contains('nav-filtered'));
      if(allowed){event.preventDefault();allowed.click();}
    }
  });
  for(const button of buttons) button.addEventListener('click',()=>{filter.value='';updateFilter();toggleMenu(false);});
  document.addEventListener('keydown',(event:KeyboardEvent)=>{
    if(event.key==='Escape' && sidebar.classList.contains('menu-open')){
      toggleMenu(false);menuButton.focus();
    } else if(event.key==='Escape'&&document.activeElement===filter){
      filter.value='';updateFilter();
    }
  });
  mobile.addEventListener('change',()=>toggleMenu(false));
  const observer = new MutationObserver((entries: MutationRecord[])=>{
    if(entries.some(entry=>entry.target===app&&app.hidden)) toggleMenu(false);
    updateFilter();
  });
  for(const button of buttons) observer.observe(button,{attributes:true,attributeFilter:['hidden','class']});
  observer.observe(app,{attributes:true,attributeFilter:['hidden']});
  document.documentElement.classList.add('modern-enabled');
  updateFilter();
})();
