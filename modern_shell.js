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
        { label: 'Análises', pages: ['overview', 'dashboard', 'intelligence'] },
        { label: 'Palpites e cobertura', pages: ['generator', 'conference', 'mygames', 'budget', 'expert', 'models'] },
        { label: 'Gestão de grupos', pages: ['multigroup', 'access', 'groups'] },
        { label: 'Ferramentas', pages: ['backtest', 'simulation', 'history', 'settings'] }
    ];
    const labels = categories.map(({ label, pages }) => {
        const heading = document.createElement('div');
        heading.className = 'nav-category';
        heading.textContent = label;
        const items = buttons.filter(button => pages.includes(button.dataset.page || ''));
        if (items.length)
            nav.insertBefore(heading, items[0]);
        return { heading, items };
    });
    function updateFilter() {
        const query = norm(filter.value.trim());
        let visible = 0;
        for (const button of buttons) {
            const matches = !query || norm(button.textContent || '').includes(query);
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
