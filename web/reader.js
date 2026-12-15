(function (root) {
  "use strict";
  const books = new Map(root.SPRINT_LIBRARY.map(row => [row.id, row]));
  const key = "xiaoyanzhou_sprint_reading_v1";
  let active, page = 1, dialog, heading, picker, chapter, image, prev, next, pdf, notice, opener, wide, zoomed;
  function load() {
    try { return JSON.parse(localStorage.getItem(key) || "{}"); }
    catch { return {}; }
  }
  function lastPage(id) { const n = Number(load()[id]); return Number.isInteger(n) && n > 0 ? n : 0; }
  function store(id, n) {
    try { localStorage.setItem(key, JSON.stringify({...load(), [id]:n})); } catch {}
  }
  const make = (tag, options) => Object.assign(document.createElement(tag), options);
  function draw(n) {
    if (!active) return;
    page = Math.max(1, Math.min(active.pages, Math.trunc(Number(n) || 1)));
    store(active.id, page);
    picker.value = String(page);
    chapter.value = String(active.sections.filter(([,p]) => p <= page).at(-1)?.[1] || 1);
    prev.disabled = page === 1;
    next.disabled = page === active.pages;
    pdf.href = active.asset;
    heading.textContent = active.title;
    notice.textContent = '第 ' + page + ' 页 / 共 ' + active.pages + ' 页';
    image.alt = active.title + ' 第 ' + page + ' 页';
    image.src = 'pages/' + active.id + '/' + String(page).padStart(3,"0") + '.jpg';
    dialog.querySelector('.sprint-reader-scroll').scrollTop = 0;
  }
  function configure() {
    dialog = make('dialog',{id:'sprintReader',className:'sprint-reader'});
    dialog.setAttribute('aria-labelledby','sprintReaderTitle');
    const head = make('header',{className:'sprint-reader-bar'});
    heading = make('b',{id:'sprintReaderTitle'});
    const back = make('button',{textContent:'返回',type:'button'});
    back.onclick = () => dialog.close();
    pdf = make('a',{textContent:'打开本册 PDF',target:'_blank',rel:'noopener'});
    head.append(back, heading, pdf);
    const content = make('section',{className:'sprint-reader-scroll'});
    image = make('img',{decoding:'async',draggable:false});
    zoomed = false;
    image.addEventListener('error', () => { notice.textContent = '这页没有加载；可重试或点「打开本册 PDF」。'; });
    image.addEventListener('dblclick', () => wide.click());
    content.append(image);
    const foot = make('footer',{className:'sprint-reader-bar sprint-reader-controls'});
    prev = make('button',{textContent:'上一页',type:'button'});
    next = make('button',{textContent:'下一页',type:'button'});
    wide = make('button',{textContent:'放大',type:'button'});
    chapter = make('select',{title:'跳转章节'}); chapter.setAttribute('aria-label','跳转章节');
    picker = make('select',{title:'跳转页码'}); picker.setAttribute('aria-label','跳转页码');
    notice = make('small',{id:'sprintReaderStatus'}); notice.setAttribute('aria-live','polite');
    prev.onclick = () => draw(page - 1);
    next.onclick = () => draw(page + 1);
    wide.onclick = () => { zoomed = !zoomed; image.classList.toggle('reader-zoomed',zoomed); wide.textContent = zoomed ? '适应宽度' : '放大'; };
    chapter.onchange = () => draw(chapter.value);
    picker.onchange = () => draw(picker.value);
    foot.append(prev, picker, next, wide, chapter, notice);
    dialog.append(head,content,foot);
    dialog.addEventListener('keydown', event => {
      if (event.target instanceof HTMLSelectElement) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault(); draw(page + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    dialog.addEventListener('close', () => opener?.focus?.());
    document.body.append(dialog);
  }
  function open(id, at) {
    if (!books.has(id)) return;
    if (!dialog) configure();
    opener = document.activeElement;
    active = books.get(id);
    picker.replaceChildren(...Array.from({length:active.pages},(_,i)=>new Option('第 '+(i+1)+' 页',i+1)));
    chapter.replaceChildren(...active.sections.map(([t,p])=>new Option(t,p)));
    zoomed=false;wide.textContent='放大';image.classList.remove('reader-zoomed');
    if (!dialog.open) dialog.showModal();
    draw(Number(at) || lastPage(id) || 1);
  }
  root.SprintReader = { open, lastPage };
})(window);

