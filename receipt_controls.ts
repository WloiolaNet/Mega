// Presentation, local file selection and validation. Existing mgUpload and RLS govern submission.
declare let mgBusy: boolean;
declare function mgValidateFile(file: File | undefined, mime?: string): Promise<void>;
declare function mgCents(input: string): number;
const mgUploads = () => Array.from(document.querySelectorAll<HTMLElement>('[data-mg-upload]'));
function mgReceiptRefreshControls(): void {
  for (const box of mgUploads()) {
    const submit = document.getElementById(box.dataset.submit || '') as HTMLButtonElement | null;
    const amount = document.getElementById(box.dataset.amount || '') as HTMLInputElement | null;
    const user = document.getElementById(box.dataset.user || '') as HTMLSelectElement | null;
    let amountOk = true;
    if (amount) { try { mgCents(amount.value); } catch { amountOk = false; } }
    if (submit) submit.disabled = mgBusy || box.dataset.valid !== 'true' || !amountOk || !!(user && !user.value);
    for (const button of box.querySelectorAll<HTMLButtonElement>('button')) button.disabled = mgBusy;
    const native = box.querySelector<HTMLInputElement>('input[type=file]');
    if (native) native.disabled = mgBusy;
  }
}
function mgReceiptInit(root: HTMLElement): void {
  for (const box of root.querySelectorAll<HTMLElement>('[data-mg-upload]')) {
    if (box.dataset.initialized) continue;
    box.dataset.initialized = 'true';
    const input = box.querySelector<HTMLInputElement>('input[type=file]')!;
    const pick = box.querySelector<HTMLButtonElement>('[data-mg-pick]')!;
    const pickText = box.querySelector<HTMLElement>('[data-mg-pick-text]')!;
    const clear = box.querySelector<HTMLButtonElement>('[data-mg-clear]')!;
    const selection = box.querySelector<HTMLElement>('[data-mg-selected]')!;
    const name = box.querySelector<HTMLElement>('[data-mg-filename]')!;
    const size = box.querySelector<HTMLElement>('[data-mg-filesize]')!;
    const status = box.querySelector<HTMLElement>('[data-mg-file-status]')!;
    const exactMime = input.accept.includes(',') ? undefined : input.accept;
    let revision = 0;
    const setStatus = (msg: string, error = false) => {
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
      if (!file) { reset(); return; }
      setStatus('Verificando formato do arquivo…');
      try {
        await mgValidateFile(file, exactMime);
        if (!box.isConnected || token !== revision) return;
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
      } catch (error) {
        if (!box.isConnected || token !== revision) return;
        reset(error instanceof Error ? error.message : 'Não foi possível validar o arquivo.');
      }
    };
    pick.addEventListener('click', () => { if (!mgBusy) input.click(); });
    clear.addEventListener('click', () => { if (!mgBusy) { reset(); pick.focus(); } });
    input.addEventListener('change', () => { void validate(); });
    for (const event of ['dragenter','dragover']) pick.addEventListener(event, (e: Event) => {
      const d = e as DragEvent; d.preventDefault();
      if (d.dataTransfer) d.dataTransfer.dropEffect = mgBusy ? 'none' : 'copy';
      if (!mgBusy) pick.classList.add('mg-drag-active');
    });
    pick.addEventListener('dragleave', () => pick.classList.remove('mg-drag-active'));
    pick.addEventListener('drop', (e: DragEvent) => {
      e.preventDefault();
      pick.classList.remove('mg-drag-active');
      if (mgBusy) return;
      const files = e.dataTransfer?.files;
      if (!files || files.length !== 1) { reset('Selecione apenas um arquivo por comprovante.'); return; }
      try {
        const transfer = new DataTransfer(); transfer.items.add(files[0]); input.files = transfer.files;
        void validate();
      } catch { reset('Use o botão para escolher o arquivo neste navegador.'); }
    });
    const amount = document.getElementById(box.dataset.amount || '');
    const user = document.getElementById(box.dataset.user || '');
    amount?.addEventListener('input', mgReceiptRefreshControls);
    user?.addEventListener('change', mgReceiptRefreshControls);
  }
  mgReceiptRefreshControls();
}
