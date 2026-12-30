// Design system 7.4: module composition and local shortcuts only.
// No permission, data or business-rule changes: original section and control IDs remain intact.
((): void => {
  type Shortcut = { label: string; icon: string; target: string; exact?: boolean };
  type Module = { icon: string; header?: { title: string; description: string }; shortcuts?: Shortcut[] };
  const modules: Readonly<Record<string, Module>> = {
    overview: {icon:'layout-dashboard',shortcuts:[{label:'Frequências',icon:'chart-bar',target:'#heatmap'},{label:'Comparar resultados',icon:'list-checks',target:'#compResult'},{label:'Histórico recente',icon:'history',target:'#recentCompare'}]},
    dashboard: {icon:'chart-no-axes-combined',shortcuts:[{label:'Acompanhamento',icon:'chart-line',target:'#dashHits'},{label:'Atualizar base',icon:'refresh-cw',target:'#dashBase'},{label:'Carteiras',icon:'bookmark',target:'#dashTable'}]},
    intelligence: {icon:'chart-bar',shortcuts:[{label:'Interpretação',icon:'chart-line',target:'#intelInterpretation'},{label:'Mapa de calor',icon:'grid-2x2',target:'#intelMapCard'},{label:'Frequências',icon:'chart-bar',target:'#intelRows'},{label:'Pares e trincas',icon:'layers',target:'#pairAnalysis'},{label:'Repetições',icon:'refresh-cw',target:'#repeatAnalysis'},{label:'Hipóteses',icon:'flask-conical',target:'#hypResults'},{label:'Validação',icon:'clipboard-check',target:'#forecastResults'}]},
    generator: {icon:'sparkles',header:{title:'Palpites e configuração da carteira',description:'Jogos de 6 a 20 dezenas, com filtros e comparação de cobertura.'},shortcuts:[{label:'Configuração',icon:'settings-2',target:'#mode'},{label:'Critérios de geração',icon:'clipboard-check',target:'#generationCriteriaCard',exact:true},{label:'Relatório',icon:'list-checks',target:'#generationReportCard',exact:true},{label:'Otimização',icon:'layers',target:'.opt-panel',exact:true},{label:'Palpites gerados',icon:'list-checks',target:'#games'},{label:'Conferência histórica',icon:'history',target:'#historicalCheck',exact:true}]},
    conference: {icon:'list-checks'},
    mygames: {icon:'bookmark',shortcuts:[{label:'Salvar carteira',icon:'save',target:'#saveCard',exact:true},{label:'Carteiras salvas',icon:'folder-open',target:'#savedList'}]},
    budget: {icon:'wallet',shortcuts:[{label:'Comparar limites',icon:'wallet',target:'#budgetRun'},{label:'Medir cobertura',icon:'layers',target:'#coverMeasure'},{label:'Fechamento',icon:'check-circle',target:'#closureRun'}]},
    expert: {icon:'layers',shortcuts:[{label:'Auditoria exata',icon:'clipboard-check',target:'#exactRun'},{label:'Otimização genética',icon:'layers',target:'#evoRun'}]},
    models: {icon:'flask-conical',shortcuts:[{label:'Comparar modelos',icon:'chart-line',target:'#statCompare',exact:true},{label:'Auditar carteira',icon:'layers',target:'#statAudit',exact:true},{label:'Modelo avançado',icon:'flask-conical',target:'#mlAdvancedCard',exact:true},{label:'Estimativas',icon:'chart-bar',target:'#mlNumbers'}]},
    access: {icon:'shield-check'},
    officialresults: {icon:'clipboard-check'},
    groups: {icon:'folder-clock',shortcuts:[{label:'Cotas locais',icon:'users-round',target:'#groupSummary'},{label:'Compartilhados',icon:'users-round',target:'#groupsUser'}]},
    backtest: {icon:'history',header:{title:'Validação de métodos no histórico',description:'Compare os métodos em concursos posteriores ao treinamento.'}},
    simulation: {icon:'dice-5',shortcuts:[{label:'Experimento',icon:'settings-2',target:'#simStart'},{label:'Resultados',icon:'chart-line',target:'#simResults',exact:true},{label:'Probabilidades',icon:'target',target:'#theorySummary'}]},
    history: {icon:'database',header:{title:'Resultados e atualização da base',description:'Consulte os concursos registrados e importe as bases de resultados.'},shortcuts:[{label:'Resultados',icon:'list-checks',target:'#historyRows'},{label:'Importar Mega-Sena',icon:'file-spreadsheet',target:'#allImport'},{label:'Atualizar Virada',icon:'refresh-cw',target:'#importFile'}]},
    settings: {icon:'settings',shortcuts:[{label:'Sincronização',icon:'database',target:'#cloudSettingsStatus'},{label:'Atualização do histórico',icon:'refresh-cw',target:'#baseInfo'}]},
  };
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
    const node = document.createElement(tag); node.className=className; return node;
  };
  function icon(name:string,className:string): HTMLSpanElement {
    const tile=element('span',className);tile.dataset.icon=name;tile.setAttribute('aria-hidden','true');return tile;
  }
  for (const [pageId,config] of Object.entries(modules)) {
    const page = document.getElementById(pageId);
    if (!page) continue;
    page.classList.add('ds-page');
    page.dataset.moduleIcon=config.icon;
    let hero = page.querySelector<HTMLElement>(':scope > .hero,:scope > #overviewDraws > .hero,:scope > .pro-hero,:scope > .sim-hero,:scope > .expert-hero');
    if (!hero && config.header) {
      hero=element('div','ds-hero');
      const copy=element('div','ds-hero-copy');const heading=element('h2','');
      heading.textContent=config.header.title;
      const description=element('p','');description.textContent=config.header.description;
      copy.append(heading,description);hero.append(copy);page.prepend(hero);
    }
    if (hero) {
      hero.classList.add('ds-hero');
      hero.querySelector(':scope > .pro-mark,:scope > .expert-hero-code')?.remove();
      const copy = hero.firstElementChild;
      if (copy instanceof HTMLElement) copy.classList.add('ds-hero-copy');
      hero.prepend(icon(pageId==='overview'?'history':config.icon,'ds-hero-icon'));
    }
    if (pageId==='history') {
      // Results are the primary action. Keep import controls accessible underneath.
      const results = page.querySelector('#historyRows')?.closest<HTMLElement>('.card');
      const all = page.querySelector('#allImport')?.closest<HTMLElement>('.card');
      const virada = page.querySelector('#importFile')?.closest<HTMLElement>('.card');
      if (hero && results && all && virada) {
        hero.after(results);
        const imports=element('div','ds-paired ds-history-imports');
        results.after(imports);imports.append(all,virada);
      }
    }
    if (pageId==='settings') {
      const sync=page.querySelector('#cloudSettingsStatus')?.closest<HTMLElement>('.card');
      const publish=page.querySelector('#baseInfo')?.closest<HTMLElement>('.card');
      if(sync && publish && hero){const pair=element('div','ds-paired ds-settings-pair');hero.after(pair);pair.append(sync,publish);}
    }
    if (config.shortcuts && hero) {
      const nav=element('nav','ds-module-nav');nav.setAttribute('aria-label','Seções deste módulo');
      config.shortcuts.forEach((shortcut,index)=>{
        const found=page.querySelector<HTMLElement>(shortcut.target);
        const target=shortcut.exact?found:found?.closest<HTMLElement>('.card');
        if(!target)return;
        if(!target.id)target.id='ds-'+pageId+'-'+String(index);
        target.classList.add('ds-jump-target');
        const button=element('button','ds-module-link');button.type='button';button.dataset.icon=shortcut.icon;
        button.textContent=shortcut.label;button.setAttribute('aria-controls',target.id);
        button.addEventListener('click',()=>{
          if(!page.classList.contains('active')||!target.isConnected)return;
          target.tabIndex=-1;
          target.focus({preventScroll:true});
          target.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        });
        nav.append(button);
      });
      if(nav.children.length>1)(hero.closest('#overviewDraws')||hero).after(nav);
    }
  }
  // Design tokens also apply to the original group screen without altering its existing layout or ACL tabs.
  document.getElementById('multigroup')?.classList.add('ds-group-page');
})();
