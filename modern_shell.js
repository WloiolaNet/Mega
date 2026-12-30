"use strict";
// Camada de interface 7.2. Não concede acesso nem altera a autenticação.
(() => {
    const id = (name) => document.getElementById(name);
    const sidebar = document.querySelector('.sidebar');
    const nav = document.querySelector('.nav');
    const menuButton = id('modernMenuToggle');
    const filter = id('modernNavFilter');
    const filterBox = id('modernSearch');
    const clear = id('modernSearchClear');
    const empty = id('modernNoResults');
    const app = id('appShell');
    if (!sidebar || !nav || !menuButton || !filter || !filterBox || !clear || !empty || !app)
        return;
    const mobile = window.matchMedia('(max-width: 900px)');
    const buttons = Array.from(nav.querySelectorAll('button[data-page]'));
    const norm = (value) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
    const categories = [
        { label: 'Gestão de bolões', pages: ['central', 'notifications', 'multigroup', 'groups'] },
        { label: 'Inteligência e análises', pages: ['overview', 'dashboard', 'officialresults', 'intelligence', 'generator', 'conference', 'mygames', 'budget', 'expert', 'models', 'backtest', 'simulation', 'history'] },
        { label: 'Administração do sistema', pages: ['access', 'platformadmin', 'security', 'settings'] }
    ];
    const labels = categories.map(({ label, pages }) => {
        const heading = document.createElement('div');
        heading.className = 'nav-category';
        heading.textContent = label;
        const items = pages.map(page => buttons.find(button => button.dataset.page === page)).filter((button) => !!button);
        if (items.length) {
            nav.appendChild(heading);
            for (const item of items)
                nav.appendChild(item);
        }
        return { heading, items };
    });
    function updateFilter() {
        const query = norm(filter.value.trim());
        let visible = 0;
        for (const button of buttons) {
            const aliases = button.dataset.page === 'notifications' ? ' central de notificações comunicados e alertas alarmes mensagens nova mensagem' : '';
            const matches = !query || norm((button.textContent || '') + aliases).includes(query);
            button.classList.toggle('nav-filtered', !matches);
            if (!button.hidden && matches)
                visible++;
            if (button.classList.contains('active'))
                button.setAttribute('aria-current', 'page');
            else
                button.removeAttribute('aria-current');
        }
        for (const { heading, items } of labels)
            heading.hidden = !items.some(b => !b.hidden && !b.classList.contains('nav-filtered'));
        empty.hidden = visible > 0 || !query;
        clear.hidden = !query;
        filterBox.hidden = buttons.filter(b => !b.hidden).length < 4 && !query;
    }
    function toggleMenu(open, focus = false) {
        const expanded = mobile.matches && open && !app.hidden;
        sidebar.classList.toggle('menu-open', expanded);
        menuButton.setAttribute('aria-expanded', String(expanded));
        menuButton.setAttribute('aria-label', expanded ? 'Fechar menu' : 'Abrir menu');
        if (focus && expanded)
            (filterBox.hidden ? buttons.find(b => !b.hidden) : filter)?.focus();
        if (!expanded && mobile.matches) {
            filter.value = '';
            updateFilter();
        }
    }
    menuButton.addEventListener('click', () => toggleMenu(menuButton.getAttribute('aria-expanded') !== 'true', true));
    filter.addEventListener('input', updateFilter);
    clear.addEventListener('click', () => { filter.value = ''; updateFilter(); filter.focus(); });
    filter.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            const allowed = buttons.find(b => !b.hidden && !b.classList.contains('nav-filtered'));
            if (allowed) {
                event.preventDefault();
                allowed.click();
            }
        }
    });
    for (const button of buttons)
        button.addEventListener('click', () => { filter.value = ''; updateFilter(); toggleMenu(false); });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && sidebar.classList.contains('menu-open')) {
            toggleMenu(false);
            menuButton.focus();
        }
        else if (event.key === 'Escape' && document.activeElement === filter) {
            filter.value = '';
            updateFilter();
        }
    });
    mobile.addEventListener('change', () => toggleMenu(false));
    const observer = new MutationObserver((entries) => {
        if (entries.some(entry => entry.target === app && app.hidden))
            toggleMenu(false);
        updateFilter();
    });
    for (const button of buttons)
        observer.observe(button, { attributes: true, attributeFilter: ['hidden', 'class'] });
    observer.observe(app, { attributes: true, attributeFilter: ['hidden'] });
    document.documentElement.classList.add('modern-enabled');
    updateFilter();
})();
let mgUiActive = 'pools';
let mgUiPending = null;
const mgUiEl = (id) => document.getElementById(id);
function mgUiAllowed(pane) {
    if (pane === 'pools' || pane === 'transparency' || pane === 'finance')
        return true;
    if (pane === 'lifecycle')
        return mgUiEl('mgPaneLifecycle')?.hidden === false;
    if (pane === 'audit')
        return mgUiEl('mgAuditPanel')?.hidden === false;
    if (mgUiEl('mgOwnerPanel')?.hidden !== false)
        return false;
    if (pane === 'members')
        return mgUiEl('mgManageMembers')?.hidden === false || mgUiEl('mgAccessPanel')?.hidden === false;
    return mgUiEl('mgPublishPanel')?.hidden === false;
}
function mgUiRefresh() {
    if (mgUiPending) {
        mgUiActive = mgUiPending;
        mgUiPending = null;
    }
    if (!mgUiAllowed(mgUiActive))
        mgUiActive = 'pools';
    for (const button of document.querySelectorAll('[data-mg-tab]')) {
        const pane = button.dataset.mgTab;
        button.hidden = !mgUiAllowed(pane);
        const selected = pane === mgUiActive;
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
    }
    for (const pane of document.querySelectorAll('[data-mg-pane]')) {
        pane.classList.toggle('mg-pane-inactive', pane.dataset.mgPane !== mgUiActive);
    }
}
function mgUiRequest(pane) { mgUiPending = pane; }
function mgUiSelect(pane) { mgUiActive = mgUiAllowed(pane) ? pane : 'pools'; mgUiRefresh(); document.dispatchEvent(new CustomEvent('mega-group-pane', { detail: mgUiActive })); }
function mgUiReset() { mgUiActive = 'pools'; mgUiPending = null; mgUiRefresh(); }
(() => {
    const tabs = Array.from(document.querySelectorAll('[data-mg-tab]'));
    for (const tab of tabs) {
        tab.addEventListener('click', () => mgUiSelect(tab.dataset.mgTab));
        tab.addEventListener('keydown', (event) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
                return;
            const visible = tabs.filter(t => !t.hidden && !t.disabled);
            const i = visible.indexOf(tab);
            if (i < 0 || !visible.length)
                return;
            const next = event.key === 'Home' ? visible[0] : event.key === 'End' ? visible[visible.length - 1] : visible[(i + (event.key === 'ArrowRight' ? 1 : -1) + visible.length) % visible.length];
            if (next) {
                event.preventDefault();
                mgUiSelect(next.dataset.mgTab);
                next.focus();
            }
        });
    }
    mgUiRefresh();
})();
// Design system 7.4: module composition and local shortcuts only.
// No permission, data or business-rule changes: original section and control IDs remain intact.
(() => {
    const modules = {
        overview: { icon: 'layout-dashboard', shortcuts: [{ label: 'Frequências', icon: 'chart-bar', target: '#heatmap' }, { label: 'Comparar resultados', icon: 'list-checks', target: '#compResult' }, { label: 'Histórico recente', icon: 'history', target: '#recentCompare' }] },
        dashboard: { icon: 'chart-no-axes-combined', shortcuts: [{ label: 'Acompanhamento', icon: 'chart-line', target: '#dashHits' }, { label: 'Atualizar base', icon: 'refresh-cw', target: '#dashBase' }, { label: 'Carteiras', icon: 'bookmark', target: '#dashTable' }] },
        intelligence: { icon: 'chart-bar', shortcuts: [{ label: 'Interpretação', icon: 'chart-line', target: '#intelInterpretation' }, { label: 'Mapa de calor', icon: 'grid-2x2', target: '#intelMapCard' }, { label: 'Frequências', icon: 'chart-bar', target: '#intelRows' }, { label: 'Pares e trincas', icon: 'layers', target: '#pairAnalysis' }, { label: 'Repetições', icon: 'refresh-cw', target: '#repeatAnalysis' }, { label: 'Hipóteses', icon: 'flask-conical', target: '#hypResults' }, { label: 'Validação', icon: 'clipboard-check', target: '#forecastResults' }] },
        generator: { icon: 'sparkles', header: { title: 'Palpites e configuração da carteira', description: 'Jogos de 6 a 20 dezenas, com filtros e comparação de cobertura.' }, shortcuts: [{ label: 'Configuração', icon: 'settings-2', target: '#mode' }, { label: 'Critérios de geração', icon: 'clipboard-check', target: '#generationCriteriaCard', exact: true }, { label: 'Relatório', icon: 'list-checks', target: '#generationReportCard', exact: true }, { label: 'Otimização', icon: 'layers', target: '.opt-panel', exact: true }, { label: 'Palpites gerados', icon: 'list-checks', target: '#games' }, { label: 'Conferência histórica', icon: 'history', target: '#historicalCheck', exact: true }] },
        conference: { icon: 'list-checks' },
        mygames: { icon: 'bookmark', shortcuts: [{ label: 'Salvar carteira', icon: 'save', target: '#saveCard', exact: true }, { label: 'Carteiras salvas', icon: 'folder-open', target: '#savedList' }] },
        budget: { icon: 'wallet', shortcuts: [{ label: 'Comparar limites', icon: 'wallet', target: '#budgetRun' }, { label: 'Medir cobertura', icon: 'layers', target: '#coverMeasure' }, { label: 'Fechamento', icon: 'check-circle', target: '#closureRun' }] },
        expert: { icon: 'layers', shortcuts: [{ label: 'Auditoria exata', icon: 'clipboard-check', target: '#exactRun' }, { label: 'Otimização genética', icon: 'layers', target: '#evoRun' }] },
        models: { icon: 'flask-conical', shortcuts: [{ label: 'Comparar modelos', icon: 'chart-line', target: '#statCompare', exact: true }, { label: 'Auditar carteira', icon: 'layers', target: '#statAudit', exact: true }, { label: 'Modelo avançado', icon: 'flask-conical', target: '#mlAdvancedCard', exact: true }, { label: 'Estimativas', icon: 'chart-bar', target: '#mlNumbers' }] },
        access: { icon: 'shield-check' },
        officialresults: { icon: 'clipboard-check' },
        groups: { icon: 'folder-clock', shortcuts: [{ label: 'Cotas locais', icon: 'users-round', target: '#groupSummary' }, { label: 'Compartilhados', icon: 'users-round', target: '#groupsUser' }] },
        backtest: { icon: 'history', header: { title: 'Validação de métodos no histórico', description: 'Compare os métodos em concursos posteriores ao treinamento.' } },
        simulation: { icon: 'dice-5', shortcuts: [{ label: 'Experimento', icon: 'settings-2', target: '#simStart' }, { label: 'Resultados', icon: 'chart-line', target: '#simResults', exact: true }, { label: 'Probabilidades', icon: 'target', target: '#theorySummary' }] },
        history: { icon: 'database', header: { title: 'Resultados e atualização da base', description: 'Consulte os concursos registrados e importe as bases de resultados.' }, shortcuts: [{ label: 'Resultados', icon: 'list-checks', target: '#historyRows' }, { label: 'Importar Mega-Sena', icon: 'file-spreadsheet', target: '#allImport' }, { label: 'Atualizar Virada', icon: 'refresh-cw', target: '#importFile' }] },
        settings: { icon: 'settings', shortcuts: [{ label: 'Sincronização', icon: 'database', target: '#cloudSettingsStatus' }, { label: 'Atualização do histórico', icon: 'refresh-cw', target: '#baseInfo' }] },
    };
    const element = (tag, className) => {
        const node = document.createElement(tag);
        node.className = className;
        return node;
    };
    function icon(name, className) {
        const tile = element('span', className);
        tile.dataset.icon = name;
        tile.setAttribute('aria-hidden', 'true');
        return tile;
    }
    for (const [pageId, config] of Object.entries(modules)) {
        const page = document.getElementById(pageId);
        if (!page)
            continue;
        page.classList.add('ds-page');
        page.dataset.moduleIcon = config.icon;
        let hero = page.querySelector(':scope > .hero,:scope > #overviewDraws > .hero,:scope > .pro-hero,:scope > .sim-hero,:scope > .expert-hero');
        if (!hero && config.header) {
            hero = element('div', 'ds-hero');
            const copy = element('div', 'ds-hero-copy');
            const heading = element('h2', '');
            heading.textContent = config.header.title;
            const description = element('p', '');
            description.textContent = config.header.description;
            copy.append(heading, description);
            hero.append(copy);
            page.prepend(hero);
        }
        if (hero) {
            hero.classList.add('ds-hero');
            hero.querySelector(':scope > .pro-mark,:scope > .expert-hero-code')?.remove();
            const copy = hero.firstElementChild;
            if (copy instanceof HTMLElement)
                copy.classList.add('ds-hero-copy');
            hero.prepend(icon(pageId === 'overview' ? 'history' : config.icon, 'ds-hero-icon'));
        }
        if (pageId === 'history') {
            // Results are the primary action. Keep import controls accessible underneath.
            const results = page.querySelector('#historyRows')?.closest('.card');
            const all = page.querySelector('#allImport')?.closest('.card');
            const virada = page.querySelector('#importFile')?.closest('.card');
            if (hero && results && all && virada) {
                hero.after(results);
                const imports = element('div', 'ds-paired ds-history-imports');
                results.after(imports);
                imports.append(all, virada);
            }
        }
        if (pageId === 'settings') {
            const sync = page.querySelector('#cloudSettingsStatus')?.closest('.card');
            const publish = page.querySelector('#baseInfo')?.closest('.card');
            if (sync && publish && hero) {
                const pair = element('div', 'ds-paired ds-settings-pair');
                hero.after(pair);
                pair.append(sync, publish);
            }
        }
        if (config.shortcuts && hero) {
            const nav = element('nav', 'ds-module-nav');
            nav.setAttribute('aria-label', 'Seções deste módulo');
            config.shortcuts.forEach((shortcut, index) => {
                const found = page.querySelector(shortcut.target);
                const target = shortcut.exact ? found : found?.closest('.card');
                if (!target)
                    return;
                if (!target.id)
                    target.id = 'ds-' + pageId + '-' + String(index);
                target.classList.add('ds-jump-target');
                const button = element('button', 'ds-module-link');
                button.type = 'button';
                button.dataset.icon = shortcut.icon;
                button.textContent = shortcut.label;
                button.setAttribute('aria-controls', target.id);
                button.addEventListener('click', () => {
                    if (!page.classList.contains('active') || !target.isConnected)
                        return;
                    target.tabIndex = -1;
                    target.focus({ preventScroll: true });
                    target.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
                });
                nav.append(button);
            });
            if (nav.children.length > 1)
                (hero.closest('#overviewDraws') || hero).after(nav);
        }
    }
    // Design tokens also apply to the original group screen without altering its existing layout or ACL tabs.
    document.getElementById('multigroup')?.classList.add('ds-group-page');
})();
/* Lucide static v0.456.0, ISC license.
ISC License

Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 as part of Feather (MIT). All other copyright (c) for Lucide are held by Lucide Contributors 2022.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

*/
const uiIconMarkup = {
    "bell": '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    "arrow-right": '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    "calculator": "<rect x=\"4\" y=\"2\" width=\"16\" height=\"20\" rx=\"2\"/><path d=\"M8 6h8M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01\"/>",
    "receipt": "<path d=\"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z\"/><path d=\"M8 8h6M8 12h8M8 16h5\"/>",
    "share-2": "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><path d=\"m8.7 10.5 6.6-4m-6.6 7 6.6 4\"/>",
    "chevron-left": "<path d=\"m15 18-6-6 6-6\" />",
    "printer": "<path d=\"M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2\" />\n  <path d=\"M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6\" />\n  <rect x=\"6\" y=\"14\" width=\"12\" height=\"8\" rx=\"1\" />",
    "file-up": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />\n  <path d=\"M12 12v6\" />\n  <path d=\"m15 15-3-3-3 3\" />",
    "check-circle": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"m9 12 2 2 4-4\" />",
    "plus-circle": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M8 12h8\" />\n  <path d=\"M12 8v8\" />",
    "layout-dashboard": "<rect width=\"7\" height=\"9\" x=\"3\" y=\"3\" rx=\"1\" />\n  <rect width=\"7\" height=\"5\" x=\"14\" y=\"3\" rx=\"1\" />\n  <rect width=\"7\" height=\"9\" x=\"14\" y=\"12\" rx=\"1\" />\n  <rect width=\"7\" height=\"5\" x=\"3\" y=\"16\" rx=\"1\" />",
    "chart-no-axes-combined": "<path d=\"M12 16v5\" />\n  <path d=\"M16 14v7\" />\n  <path d=\"M20 10v11\" />\n  <path d=\"m22 3-8.646 8.646a.5.5 0 0 1-.708 0L9.354 8.354a.5.5 0 0 0-.707 0L2 15\" />\n  <path d=\"M4 18v3\" />\n  <path d=\"M8 14v7\" />",
    "chart-bar": "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\" />\n  <path d=\"M7 16h8\" />\n  <path d=\"M7 11h12\" />\n  <path d=\"M7 6h3\" />",
    "chart-pie": "<path d=\"M21 12c.552 0 1.005-.449.95-.998a10 10 0 0 0-8.953-8.951c-.55-.055-.998.398-.998.95v8a1 1 0 0 0 1 1z\" />\n  <path d=\"M21.21 15.89A10 10 0 1 1 8 2.83\" />",
    "sparkles": "<path d=\"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z\" />\n  <path d=\"M20 3v4\" />\n  <path d=\"M22 5h-4\" />\n  <path d=\"M4 17v2\" />\n  <path d=\"M5 18H3\" />",
    "list-checks": "<path d=\"m3 17 2 2 4-4\" />\n  <path d=\"m3 7 2 2 4-4\" />\n  <path d=\"M13 6h8\" />\n  <path d=\"M13 12h8\" />\n  <path d=\"M13 18h8\" />",
    "bookmark": "<path d=\"m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z\" />",
    "wallet": "<path d=\"M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1\" />\n  <path d=\"M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4\" />",
    "layers": "<path d=\"m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z\" />\n  <path d=\"m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65\" />\n  <path d=\"m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65\" />",
    "flask-conical": "<path d=\"M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2\" />\n  <path d=\"M8.5 2h7\" />\n  <path d=\"M7 16h10\" />",
    "users-round": "<path d=\"M18 21a8 8 0 0 0-16 0\" />\n  <circle cx=\"10\" cy=\"8\" r=\"5\" />\n  <path d=\"M22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3\" />",
    "shield-check": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" />\n  <path d=\"m9 12 2 2 4-4\" />",
    "folder-clock": "<circle cx=\"16\" cy=\"16\" r=\"6\" />\n  <path d=\"M7 20H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2\" />\n  <path d=\"M16 14v2l1 1\" />",
    "history": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\" />\n  <path d=\"M3 3v5h5\" />\n  <path d=\"M12 7v5l4 2\" />",
    "dice-5": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\" />\n  <path d=\"M16 8h.01\" />\n  <path d=\"M8 8h.01\" />\n  <path d=\"M8 16h.01\" />\n  <path d=\"M16 16h.01\" />\n  <path d=\"M12 12h.01\" />",
    "database": "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\" />\n  <path d=\"M3 5V19A9 3 0 0 0 21 19V5\" />\n  <path d=\"M3 12A9 3 0 0 0 21 12\" />",
    "settings": "<path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />",
    "user-round": "<circle cx=\"12\" cy=\"8\" r=\"5\" />\n  <path d=\"M20 21a8 8 0 0 0-16 0\" />",
    "log-in": "<path d=\"M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4\" />\n  <polyline points=\"10 17 15 12 10 7\" />\n  <line x1=\"15\" x2=\"3\" y1=\"12\" y2=\"12\" />",
    "log-out": "<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\" />\n  <polyline points=\"16 17 21 12 16 7\" />\n  <line x1=\"21\" x2=\"9\" y1=\"12\" y2=\"12\" />",
    "user-plus": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\" />\n  <circle cx=\"9\" cy=\"7\" r=\"4\" />\n  <line x1=\"19\" x2=\"19\" y1=\"8\" y2=\"14\" />\n  <line x1=\"22\" x2=\"16\" y1=\"11\" y2=\"11\" />",
    "plus": "<path d=\"M5 12h14\" />\n  <path d=\"M12 5v14\" />",
    "refresh-cw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\" />\n  <path d=\"M21 3v5h-5\" />\n  <path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\" />\n  <path d=\"M8 16H3v5\" />",
    "link": "<path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\" />\n  <path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\" />",
    "send": "<path d=\"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z\" />\n  <path d=\"m21.854 2.147-10.94 10.939\" />",
    "mail": "<rect width=\"20\" height=\"16\" x=\"2\" y=\"4\" rx=\"2\" />\n  <path d=\"m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7\" />",
    "ticket": "<path d=\"M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z\" />\n  <path d=\"M13 5v2\" />\n  <path d=\"M13 17v2\" />\n  <path d=\"M13 11v2\" />",
    "clipboard-list": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\" />\n  <path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\" />\n  <path d=\"M12 11h4\" />\n  <path d=\"M12 16h4\" />\n  <path d=\"M8 11h.01\" />\n  <path d=\"M8 16h.01\" />",
    "settings-2": "<path d=\"M20 7h-9\" />\n  <path d=\"M14 17H5\" />\n  <circle cx=\"17\" cy=\"17\" r=\"3\" />\n  <circle cx=\"7\" cy=\"7\" r=\"3\" />",
    "folder-open": "<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\" />",
    "download": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />\n  <polyline points=\"7 10 12 15 17 10\" />\n  <line x1=\"12\" x2=\"12\" y1=\"15\" y2=\"3\" />",
    "upload": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\" />\n  <polyline points=\"17 8 12 3 7 8\" />\n  <line x1=\"12\" x2=\"12\" y1=\"3\" y2=\"15\" />",
    "file-check": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />\n  <path d=\"m9 15 2 2 4-4\" />",
    "x": "<path d=\"M18 6 6 18\" />\n  <path d=\"m6 6 12 12\" />",
    "external-link": "<path d=\"M15 3h6v6\" />\n  <path d=\"M10 14 21 3\" />\n  <path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\" />",
    "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <polyline points=\"12 6 12 12 16 14\" />",
    "circle-alert": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\" />\n  <line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\" />",
    "info": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M12 16v-4\" />\n  <path d=\"M12 8h.01\" />",
    "search": "<circle cx=\"11\" cy=\"11\" r=\"8\" />\n  <path d=\"m21 21-4.3-4.3\" />",
    "key-round": "<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\" />\n  <circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\" />",
    "save": "<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\" />\n  <path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\" />\n  <path d=\"M7 3v4a1 1 0 0 0 1 1h7\" />",
    "copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\" />\n  <path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\" />",
    "trash-2": "<path d=\"M3 6h18\" />\n  <path d=\"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6\" />\n  <path d=\"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2\" />\n  <line x1=\"10\" x2=\"10\" y1=\"11\" y2=\"17\" />\n  <line x1=\"14\" x2=\"14\" y1=\"11\" y2=\"17\" />",
    "eye": "<path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />",
    "eye-off": "<path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49\" />\n  <path d=\"M14.084 14.158a3 3 0 0 1-4.242-4.242\" />\n  <path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143\" />\n  <path d=\"m2 2 20 20\" />",
    "message-circle": "<path d=\"M7.9 20A9 9 0 1 0 4 16.1L2 22Z\" />",
    "check": "<path d=\"M20 6 9 17l-5-5\" />",
    "chevron-right": "<path d=\"m9 18 6-6-6-6\" />",
    "chevron-down": "<path d=\"m6 9 6 6 6-6\" />",
    "file-text": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />\n  <path d=\"M10 9H8\" />\n  <path d=\"M16 13H8\" />\n  <path d=\"M16 17H8\" />",
    "receipt-text": "<path d=\"M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z\" />\n  <path d=\"M14 8H8\" />\n  <path d=\"M16 12H8\" />\n  <path d=\"M13 16H8\" />",
    "chart-line": "<path d=\"M3 3v16a2 2 0 0 0 2 2h16\" />\n  <path d=\"m19 9-5 5-4-4-3 3\" />",
    "circle-dollar-sign": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8\" />\n  <path d=\"M12 18V6\" />",
    "user-round-check": "<path d=\"M2 21a8 8 0 0 1 13.292-6\" />\n  <circle cx=\"10\" cy=\"8\" r=\"5\" />\n  <path d=\"m16 19 2 2 4-4\" />",
    "user-round-x": "<path d=\"M2 21a8 8 0 0 1 11.873-7\" />\n  <circle cx=\"10\" cy=\"8\" r=\"5\" />\n  <path d=\"m17 17 5 5\" />\n  <path d=\"m22 17-5 5\" />",
    "lock": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\" />\n  <path d=\"M7 11V7a5 5 0 0 1 10 0v4\" />",
    "filter": "<polygon points=\"22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3\" />",
    "play": "<polygon points=\"6 3 20 12 6 21 6 3\" />",
    "square": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />",
    "pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" />\n  <path d=\"m15 5 4 4\" />",
    "archive": "<rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\" />\n  <path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8\" />\n  <path d=\"M10 12h4\" />",
    "file-spreadsheet": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />\n  <path d=\"M8 13h2\" />\n  <path d=\"M14 13h2\" />\n  <path d=\"M8 17h2\" />\n  <path d=\"M14 17h2\" />",
    "clipboard-check": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\" />\n  <path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\" />\n  <path d=\"m9 14 2 2 4-4\" />",
    "target": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <circle cx=\"12\" cy=\"12\" r=\"6\" />\n  <circle cx=\"12\" cy=\"12\" r=\"2\" />",
    "grid-2x2": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" />\n  <path d=\"M3 12h18\" />\n  <path d=\"M12 3v18\" />",
    "minus": "<path d=\"M5 12h14\" />",
    "circle-help": "<circle cx=\"12\" cy=\"12\" r=\"10\" />\n  <path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\" />\n  <path d=\"M12 17h.01\" />",
    "shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\" />",
    "file": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\" />\n  <path d=\"M14 2v4a2 2 0 0 0 2 2h4\" />"
};
(() => {
    const pageIcons = { central: 'layout-dashboard', notifications: 'bell', overview: 'layout-dashboard', dashboard: 'chart-no-axes-combined', intelligence: 'chart-bar', generator: 'sparkles', conference: 'list-checks', mygames: 'bookmark', budget: 'wallet', expert: 'layers', models: 'flask-conical', multigroup: 'users-round', access: 'shield-check', platformadmin: 'shield-check', security: 'shield-check', officialresults: 'clipboard-check', groups: 'folder-clock', backtest: 'history', simulation: 'dice-5', history: 'database', settings: 'settings' };
    const idIcons = { cloudLogin: 'log-in', cloudLogout: 'log-out', cloudSignup: 'user-plus', cloudRecover: 'key-round', cloudConfig: 'save', localLogin: 'log-in', recoverySave: 'save', recoveryCancel: 'x', pgRefresh: 'refresh-cw', pgManage: 'users-round', pgTabRoles: 'shield-check', pgTabUsers: 'users-round', pgNew: 'plus', pgDuplicate: 'copy', pgSave: 'save', pgReset: 'x', pgDelete: 'trash-2', pgAssign: 'shield-check', pgRevoke: 'user-round-x', mgSharePool: 'message-circle', mgAllocSave: 'save', mgPaySubmit: 'upload', mgAdminPaySubmit: 'upload', mgAck: 'check-circle', generateBtn: 'sparkles', optimizeBtn: 'layers', gotoConference: 'list-checks', gotoSave: 'save', checkBtn: 'check-circle', runHyp: 'flask-conical', criteriaIntel: 'chart-bar', criteriaExport: 'download', criteriaTest: 'play', criteriaCancel: 'x', criteriaReportExport: 'download', runForecast: 'chart-line', btBtn: 'play', simStart: 'play', confRun: 'list-checks', confCurrent: 'folder-open', confSaved: 'bookmark', confPrint: 'printer', savedPrint: 'printer', dashPrint: 'printer', groupPrint: 'printer', backupBtn: 'download', budgetRun: 'chart-bar', coverMeasure: 'layers', coverSim: 'play', closureRun: 'clipboard-check', exactRun: 'target', exactCompare: 'layers', evoRun: 'play', evoApply: 'check-circle', mlRun: 'flask-conical', dashUpdate: 'refresh-cw', dashHistory: 'database', gotoHistory: 'database', settingsRestore: 'folder-open', settingsLogin: 'log-in', historyPrev: 'chevron-left', historyNext: 'chevron-right' };
    const attrIcons = { 'data-mg-copy': 'copy', 'data-mg-share': 'message-circle', 'data-mg-invrevoke': 'x', 'data-mg-revoke': 'user-round-x', 'data-mg-preview': 'eye', 'data-mg-download': 'download', 'data-mg-confirm': 'check-circle', 'data-mg-reject': 'x', 'data-mg-retry': 'upload', 'data-mg-finalize': 'check', 'data-mg-cancel': 'x', 'data-pg-user': 'settings-2' };
    const nameOf = (el) => {
        if (el.dataset.icon)
            return el.dataset.icon;
        if (el.matches('h2,h3') && el.closest('.mg-section-heading,.tp-heading,.ops-heading,.nt-item'))
            return undefined;
        if (el.id && idIcons[el.id])
            return idIcons[el.id];
        for (const [attribute, name] of Object.entries(attrIcons))
            if (el.hasAttribute(attribute))
                return name;
        const text = (el.textContent || '').trim().toLocaleLowerCase('pt-BR');
        // Do not change the message itself or infer permissions. These rules select an icon only.
        if (el.matches('button.btn, a.btn')) {
            if (text.startsWith('exportar') || text.startsWith('baixar'))
                return 'download';
            if (text.startsWith('importar') || text.startsWith('carregar'))
                return 'folder-open';
            if (text.startsWith('salvar'))
                return 'save';
            if (text.startsWith('atualizar'))
                return 'refresh-cw';
            if (text.startsWith('excluir') || text.startsWith('remover'))
                return 'trash-2';
            if (text.startsWith('compartilhar') || text === 'whatsapp')
                return 'message-circle';
            if (text.startsWith('cancelar'))
                return 'x';
            if (text.startsWith('conferir') || text.startsWith('confirmar'))
                return 'check-circle';
            if (text.startsWith('copiar'))
                return 'copy';
        }
        if (el.matches('summary, .card h2, .card h3')) {
            if (/comprovante|pagamento|pix/.test(text))
                return 'receipt-text';
            if (/permissões|acessos/.test(text))
                return 'shield-check';
            if (/cotas|orçamento|limite|preço|planejador/.test(text))
                return 'wallet';
            if (/integrantes|usuários|participantes/.test(text))
                return 'users-round';
            if (/auditoria|validar|validação|fechamento/.test(text))
                return 'clipboard-check';
            if (/jogos e acertos|bolões|bolão/.test(text))
                return 'ticket';
            if (/frequência|distribuição|comparar resultados|trincas|pares|soma das dezenas|estimativas/.test(text))
                return 'chart-bar';
            if (/repetições|atualiza|sincroniza/.test(text))
                return 'refresh-cw';
            if (/histórico|base de dados|base da mega|base histórica|resultados da mega/.test(text))
                return 'database';
            if (/palpites gerados|gerar palpites|gerador|configuração dos palpites/.test(text))
                return 'sparkles';
            if (/salvar carteira|carteiras salvas|selecionar carteira/.test(text))
                return 'bookmark';
            if (/conferência|coincidências|acertos/.test(text))
                return 'list-checks';
            if (/probabilidade|probabilidades/.test(text))
                return 'target';
            if (/otimiza|cobertura|evolução/.test(text))
                return 'layers';
            if (/experimento|hipótese|simulação/.test(text))
                return 'flask-conical';
            if (/configura|publicação/.test(text))
                return 'settings-2';
            if (/desempenho|acompanhamento/.test(text))
                return 'chart-line';
            if (el.matches('.card h2')) {
                const page = el.closest('.ds-page');
                if (page?.dataset.moduleIcon)
                    return page.dataset.moduleIcon;
            }
        }
        return undefined;
    };
    const add = (el, name) => {
        if (!Object.prototype.hasOwnProperty.call(uiIconMarkup, name))
            return;
        const prev = el.querySelector(':scope > svg.ui-icon');
        if (prev?.getAttribute('data-ui-icon') === name)
            return;
        prev?.remove();
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('class', 'ui-icon');
        svg.setAttribute('data-ui-icon', name);
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '24');
        svg.setAttribute('height', '24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.8');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('focusable', 'false');
        svg.innerHTML = uiIconMarkup[name]; // only the bundled, static library markup
        el.prepend(svg);
        el.classList.add('has-ui-icon');
    };
    for (const button of document.querySelectorAll('.nav button[data-page]')) {
        const name = pageIcons[button.dataset.page || ''];
        const span = button.querySelector(':scope > span');
        if (name && span) {
            span.textContent = '';
            span.setAttribute('aria-hidden', 'true');
            add(span, name);
        }
    }
    const decorate = (root) => {
        const selector = '[data-icon],button.btn,a.btn,.session-logout,[role=tab],summary,.card h2,.card h3';
        const items = Array.from(root.querySelectorAll(selector));
        if (root instanceof HTMLElement && root.matches(selector))
            items.unshift(root);
        for (const el of items) {
            const name = nameOf(el);
            if (name)
                add(el, name);
        }
    };
    decorate(document);
    // Batch dynamically rendered buttons/headers without scanning the whole document on each mutation.
    const pending = new Set();
    let scheduled = false;
    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.target instanceof HTMLElement && record.target.matches('button,summary,h2,h3,[data-icon]'))
                pending.add(record.target);
            for (const node of record.addedNodes)
                if (node instanceof HTMLElement)
                    pending.add(node);
        }
        if (pending.size && !scheduled) {
            scheduled = true;
            requestAnimationFrame(() => { scheduled = false; const roots = [...pending]; pending.clear(); for (const root of roots)
                if (root.isConnected)
                    decorate(root); });
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
})();
const mgUploads = () => Array.from(document.querySelectorAll('[data-mg-upload]'));
function mgReceiptRefreshControls() {
    for (const box of mgUploads()) {
        const submit = document.getElementById(box.dataset.submit || '');
        const amount = document.getElementById(box.dataset.amount || '');
        const user = document.getElementById(box.dataset.user || '');
        let amountOk = true;
        if (amount) {
            try {
                mgCents(amount.value);
            }
            catch {
                amountOk = false;
            }
        }
        if (submit)
            submit.disabled = mgBusy || box.dataset.valid !== 'true' || !amountOk || !!(user && !user.value);
        for (const button of box.querySelectorAll('button'))
            button.disabled = mgBusy;
        const native = box.querySelector('input[type=file]');
        if (native)
            native.disabled = mgBusy;
    }
}
function mgReceiptInit(root) {
    for (const box of root.querySelectorAll('[data-mg-upload]')) {
        if (box.dataset.initialized)
            continue;
        box.dataset.initialized = 'true';
        const input = box.querySelector('input[type=file]');
        const pick = box.querySelector('[data-mg-pick]');
        const pickText = box.querySelector('[data-mg-pick-text]');
        const clear = box.querySelector('[data-mg-clear]');
        const selection = box.querySelector('[data-mg-selected]');
        const name = box.querySelector('[data-mg-filename]');
        const size = box.querySelector('[data-mg-filesize]');
        const status = box.querySelector('[data-mg-file-status]');
        const exactMime = input.accept.includes(',') ? undefined : input.accept;
        let revision = 0;
        const setStatus = (msg, error = false) => {
            status.textContent = msg;
            status.hidden = !msg;
            status.classList.toggle('mg-file-error', error);
            pick.setAttribute('aria-invalid', String(error));
            box.classList.toggle('mg-upload-invalid', error);
        };
        const reset = (message = '') => {
            ++revision;
            input.value = '';
            box.dataset.valid = 'false';
            box.classList.remove('mg-upload-ready');
            selection.hidden = true;
            name.textContent = '';
            size.textContent = '';
            pickText.textContent = 'Anexar comprovante bancário';
            setStatus(message, !!message);
            mgReceiptRefreshControls();
        };
        const validate = async () => {
            const token = ++revision;
            const file = input.files?.[0];
            box.dataset.valid = 'false';
            box.classList.remove('mg-upload-ready');
            selection.hidden = true;
            mgReceiptRefreshControls();
            if (!file) {
                reset();
                return;
            }
            setStatus('Verificando formato do arquivo…');
            try {
                await mgValidateFile(file, exactMime);
                if (!box.isConnected || token !== revision)
                    return;
                const sizeText = file.size < 1024 ? file.size + ' B' :
                    file.size < 1048576 ? (file.size / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' KB' :
                        (file.size / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + ' MB';
                name.textContent = file.name;
                name.title = file.name;
                size.textContent = sizeText + ' · Pronto para enviar';
                selection.hidden = false;
                pickText.textContent = 'Trocar arquivo';
                box.dataset.valid = 'true';
                box.classList.add('mg-upload-ready');
                setStatus('Arquivo selecionado. O envio ainda não foi realizado.');
                mgReceiptRefreshControls();
            }
            catch (error) {
                if (!box.isConnected || token !== revision)
                    return;
                reset(error instanceof Error ? error.message : 'Não foi possível validar o arquivo.');
            }
        };
        pick.addEventListener('click', () => { if (!mgBusy)
            input.click(); });
        clear.addEventListener('click', () => { if (!mgBusy) {
            reset();
            pick.focus();
        } });
        input.addEventListener('change', () => { void validate(); });
        for (const event of ['dragenter', 'dragover'])
            pick.addEventListener(event, (e) => {
                const d = e;
                d.preventDefault();
                if (d.dataTransfer)
                    d.dataTransfer.dropEffect = mgBusy ? 'none' : 'copy';
                if (!mgBusy)
                    pick.classList.add('mg-drag-active');
            });
        pick.addEventListener('dragleave', () => pick.classList.remove('mg-drag-active'));
        pick.addEventListener('drop', (e) => {
            e.preventDefault();
            pick.classList.remove('mg-drag-active');
            if (mgBusy)
                return;
            const files = e.dataTransfer?.files;
            if (!files || files.length !== 1) {
                reset('Selecione apenas um arquivo por comprovante.');
                return;
            }
            try {
                const transfer = new DataTransfer();
                transfer.items.add(files[0]);
                input.files = transfer.files;
                void validate();
            }
            catch {
                reset('Use o botão para escolher o arquivo neste navegador.');
            }
        });
        const amount = document.getElementById(box.dataset.amount || '');
        const user = document.getElementById(box.dataset.user || '');
        amount?.addEventListener('input', mgReceiptRefreshControls);
        user?.addEventListener('change', mgReceiptRefreshControls);
    }
    mgReceiptRefreshControls();
}
