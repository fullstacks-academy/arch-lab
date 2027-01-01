const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const paths = {
  activity: '<path d="M2 12h5l3-9 4.5 18 3-9H22"/>',
  network: '<rect x="3" y="9" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M9 12h3V6h3m-3 6v6h3"/>',
  compare: '<rect x="2" y="4" width="8" height="16" rx="1.5"/><rect x="14" y="4" width="8" height="16" rx="1.5"/>',
  left: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  binary: '<path d="M5 4h2v6m-2 0h4m6 4h2v6m-2 0h4"/><rect x="14" y="4" width="5" height="6" rx="1"/><rect x="5" y="14" width="5" height="6" rx="1"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15h8"/>',
  book: '<path d="M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15"/>',
  moon: '<path d="M20.9 13A9 9 0 0 1 11 3a9 9 0 1 0 9.9 10Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  reset: '<path d="M3 3v6h6M3 9l3-3a8.5 8.5 0 1 1-1.98 9"/>',
  back: '<path d="M5 5v14M19 5 8 12l11 7z"/>',
  next: '<path d="M19 5v14M5 5l11 7-11 7z"/>',
  play: '<path d="M5 4Q5 2 7 3l13 8q1.6 1 0 2l-13 8q-2 1-2-1Z" stroke="none" fill="currentColor"/>',
  pause: '<path fill="currentColor" stroke="none" d="M5 4h5v16H5zm9 0h5v16h-5z"/>',
  code: '<path d="M6.5 6.5 1 12l5.5 5.5m11-11L23 12l-5.5 5.5M14.5 3l-5 18"/>',
  cpu: '<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx=".7"/><path d="M9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/>',
  chip: '<path d="m12 2 10 5-10 5L2 7Zm10 10-10 5-10-5m20 5-10 5-10-5"/>',
  registers: '<rect x="3" y="3" width="18" height="7" rx="1.7"/><rect x="3" y="14" width="18" height="7" rx="1.7"/><path d="M7 6.5h.2M7 17.5h.2"/>',
  memory: '<rect x="2" y="5" width="20" height="12" rx="2"/><path d="M5 17v3m3.5-3v3m3.5-3v3m3.5-3v3m3.5-3v3M6 9v4m4-4v4m4-4v4m4-4v4"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5q0-2-2-2H5Q3 3 3 5v9q0 2 2 2"/>',
  expand: '<path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/>',
  shrink: '<path d="M4 10h6V4m4 0v6h6m0 4h-6v6m-4 0v-6H4"/>',
  close: '<path d="M5 5l14 14m0-14L5 19"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
};
function icon(name) {
  return `<svg class="ico ${name}" viewBox="0 0 24 24" aria-hidden="true">${paths[name]}</svg>`;
}

const editor = $('#editor');
const paint = $('#paint');
const drafts = lessons.map(l => l.source);
let selected = 0, arch, trace, position = 0, speed = 1, timer = null;
const lesson = () => lessons[selected];
const frame = () => trace.frames[position];
const finished = () => position === trace.count;
const editing = () => editor.value !== lesson().source;

const format = $('#format');
format.onchange = () => {
  renderMachineCode();
  showCurrent();
};
$$('[data-icon]').forEach(node => node.outerHTML = icon(node.dataset.icon));
$('#diagram').innerHTML = processorGraphic();

function instructionRow(row, content) {
  const op = row.assembly.split(' ')[0];
  const hint = lesson().vectors && op === 'add' ? hints.paddd : hints[op];
  const title = `${row.bytes.length} ${row.bytes.length === 1 ? 'byte' : 'bytes'} · ${hint}`;
  return `<div class="instruction" data-line="${row.line}" data-index="${row.index}" title="${title}">
    <span class="address">${address(0x1000 + row.offset)}</span>${content}</div>`;
}
function machineBytes(row) {
  const bytes = format.value === 'binary'
    ? row.bytes.map(b => parseInt(b, 16).toString(2).padStart(8, '0'))
    : row.bytes;
  return bytes.join(' ');
}
function renderMachineCode() {
  $('#machine').classList.toggle('binary', format.value === 'binary');
  $('#machine .instructions').innerHTML = trace.instructions.map(row =>
    instructionRow(row, `<span class="bytes">${machineBytes(row)}</span>`)
  ).join('');
}
function renderInstructions() {
  $('#assembly h2 span').textContent = architectures[arch];
  $('#assembly small').textContent = arch === 'x86' ? 'CISC' : 'RISC';
  $('#assembly .instructions').innerHTML = trace.instructions.map(row => {
    const assembly = row.assembly.replace(/^([^ ]+) ?/, '<b>$1</b>');
    return instructionRow(row, `<span class="assembly">${assembly}</span>`);
  }).join('');
  renderMachineCode();
}
function paintSource() {
  const lines = editor.value.split('\n');
  paint.innerHTML = lines.map((line, i) => {
    const text = line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
      .replace(/(\/\/.*)|\b(int|char|void|if|else|return|do|while|volatile|typedef|vec4|for|float|double|long|unsigned)\b/g,
        (s, comment) => comment ? `<em>${s}</em>` : `<b>${s}</b>`);
    return `<div class="src-line" data-line="${i+1}">${text || ' '}</div>`;
  }).join('');
  syncScroll();
}
function syncScroll() {
  paint.scrollTop = editor.scrollTop;
  paint.scrollLeft = editor.scrollLeft;
}
editor.onscroll = syncScroll;
editor.oninput = () => {
  stop();
  drafts[selected] = editor.value;
  paintSource();
  render();
};
editor.onkeydown = e => {
  if (e.key === 'Tab') {
    e.preventDefault();
    editor.setRangeText('    ', editor.selectionStart, editor.selectionEnd, 'end');
    editor.oninput();
  }
};
$('#restore').onclick = () => {
  editor.value = drafts[selected] = lesson().source;
  paintSource();
  render();
};

function reveal(row, container, inset = 0) {
  if (!row) return;
  const item = row.getBoundingClientRect();
  const box = container.getBoundingClientRect();
  if (item.top < box.top + inset) container.scrollTop -= box.top + inset - item.top;
  if (item.bottom > box.bottom - 3) container.scrollTop += item.bottom - box.bottom + 5;
}
function showCurrent() {
  $$('.current').forEach(el => el.classList.remove('current'));
  const { next } = frame();
  if (editing() || !next) return;
  for (const scroll of $$('.listings .scroll')) {
    const row = $('.instructions', scroll).children[next.index];
    row.classList.add('current');
    reveal(row, scroll, $('.asm-head', scroll).offsetHeight);
  }
  const current = paint.children[next.line - 1];
  current.classList.add('current');
  reveal(current, editor);
  syncScroll();
}

function renderRegisters(cpu) {
  const base = Number($('#base').value);
  $('#registers').innerHTML = Object.entries(cpu.registers).map(([name, value]) => {
    let formatted = '—', secondary = '';
    if (Array.isArray(value)) {
      formatted = '<span class="vector">' + value.map(v => `<i>${v.toString(base).toUpperCase()}</i>`).join('') + '</span>';
      secondary = '4×32';
    } else if (value !== null) {
      formatted = base === 16 ? '0x' + hex(value, 16) : value.toString(base);
      secondary = base === 10 ? address(value) : value;
    }
    return `<div class="register ${cpu.changed.includes(name) ? 'written' : ''}"><b>${name}</b><span class="value">${formatted}</span><span>${secondary}</span></div>`;
  }).join('');
}
function renderMemory(cpu) {
  const code = $('#region').value === 'code';
  const bytes = code ? trace.code : cpu.data;
  let markup = '<div class="mem-row"><b>Address</b>' + Array.from({length:8}, (_, i) => `<span>+${i}</span>`).join('') + '</div>';
  for (let i = 0; i < 48; i++) {
    if (i % 8 === 0) markup += `<div class="mem-row"><b>${address((code ? 0x1000 : 0x2000) + i)}</b>`;
    const source = code && trace.instructions.find(r => i >= r.offset && i < r.offset + r.bytes.length);
    const tag = source ? `data-line="${source.line}" data-index="${source.index}"` : '';
    let style = bytes[i] == null || (!code && bytes[i] === '00') ? 'empty' : '';
    if (source && source === cpu.next) style = 'selected';
    if (!code && cpu.written.includes(i)) style = 'written';
    markup += `<span class="${style}" ${tag}>${bytes[i] ?? '00'}</span>`;
    if (i % 8 === 7) markup += '</div>';
  }
  $('#memory').innerHTML = markup;
}
function render() {
  const cpu = frame();
  const count = trace.count;
  const draft = editing();
  document.body.classList.toggle('editing', draft);
  document.body.classList.toggle('running', !!timer);
  $('#draft').hidden = !draft;
  $('#run').innerHTML = timer ? icon('pause') + 'Pause' : icon('play') + (finished() ? 'Replay' : 'Run');
  $('#run').disabled = draft;
  $('#step').disabled = draft || finished();
  $('#back').disabled = draft || !position;
  $('#state').textContent = draft ? 'Editing' : finished() ? 'Complete' : timer ? 'Running' : position ? 'Paused' : 'Ready';
  $('#progress').innerHTML = `${position} / ${count} instructions` + Array.from({ length: count }, (_, i) => `<i class="${i < position ? 'done' : ''}"></i>`).join('');
  const pc = cpu.next ? address(0x1000 + cpu.next.offset) : 'End';
  const readout = cpu.next ? `<span>Next</span>${cpu.next.assembly}<span>${pc}</span>` : `<span>Return value</span>${cpu.registers.RAX ?? cpu.registers.X0}<span>Complete</span>`;
  $('#readout').innerHTML = lesson().io ? `<span>Output</span>${JSON.stringify(cpu.output)}<span>${pc}</span>` : readout;
  renderMemory(cpu);
  renderRegisters(cpu);
  showCurrent();
  if (hovered) linkLine(...hovered);
}
function stop() {
  clearInterval(timer);
  timer = null;
}
function advance() {
  if (finished() || editing()) return;
  position++;
  if (finished()) stop();
  const diagram = $('#diagram');
  diagram.classList.remove('tick');
  void diagram.offsetWidth;
  diagram.classList.add('tick');
  render();
}
function toggleRun() {
  if (editing()) return;
  if (timer) stop();
  else {
    if (finished()) position = 0;
    timer = setInterval(advance, 950 / speed);
  }
  render();
}
function reset() {
  stop();
  position = 0;
  $('#diagram').classList.remove('tick');
  render();
}
function load(index) {
  clearLinks();
  selected = index;
  arch = $('#arch').value;
  trace = buildTrace(lesson(), arch);
  $('#example span').textContent = lesson().shortName ?? lesson().name;
  $('#example').setAttribute('aria-label', 'Choose example, ' + lesson().name);
  editor.value = drafts[index];
  $('.editor').style.setProperty('--line-count', lesson().source.split('\n').length);
  $('.editor').classList.toggle('vector-source', !!lesson().vectors);
  editor.scrollTop = editor.scrollLeft = 0;
  paintSource();
  renderInstructions();
  $$('.listings .scroll').forEach(el => el.scrollTo(0, 0));
  $('#region').value = 'code';
  reset();
}
$('#reset').onclick = reset;
$('#run').onclick = toggleRun;
$('#back').onclick = () => { stop(); position = Math.max(0, position - 1); render(); };
$('#step').onclick = () => { stop(); advance(); };
$('#base').onchange = () => renderRegisters(frame());
$('#region').onchange = () => renderMemory(frame());
$('#arch').onchange = () => load(selected);

const hints = {
  mov: 'Copy the second operand into the first.',
  add: 'Add the operands and write the sum to the destination.',
  sub: 'Subtract the second value from the first.',
  shl: 'Shift left by one bit to multiply by two.',
  lsl: 'Shift left by one bit to multiply by two.',
  ret: 'Return to the caller and end this trace.',
  str: 'Store a register value in memory.',
  strb: 'Write the low byte to the output port.',
  ldr: 'Load a value from memory into a register.',
  cmp: 'Set the condition flags as if subtracting the second value from the first.',
  jle: 'Jump if the first value was less than or equal to the second.',
  'b.le': 'Branch if the first value was less than or equal to the second.',
  jmp: 'Jump past the else block.',
  b: 'Branch past the else block.',
  inc: 'Increase the counter by one.',
  xor: 'XOR a register with itself to set it to zero.',
  movdqu: 'Transfer 128 bits between memory and a vector register.',
  movd: 'Copy the low 32 bits to the return register.',
  paddd: 'Add four pairs of 32-bit integers in parallel.'
};
const links = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
links.id = 'links';
links.setAttribute('aria-hidden', true);
$('.listings').append(links);
let hovered;

function drawLinks() {
  links.replaceChildren();
  if (!hovered || !links.clientWidth) return;
  const origin = links.getBoundingClientRect();
  const groups = $$('.listings .panel').map(panel => {
    const box = panel.getBoundingClientRect();
    const top = ($('.asm-head', panel) || $('.panel-title', panel)).getBoundingClientRect().bottom;
    const centers = $$('.linked', panel).map(row => {
      const rect = row.getBoundingClientRect();
      return { y: rect.top + rect.height / 2, index: row.dataset.index };
    }).filter(point => point.y >= top && point.y < box.bottom);
    return { box, centers };
  });
  for (let i = 1; i < groups.length; i++) {
    const a = groups[i - 1], b = groups[i];
    if (b.box.left < a.box.right) continue;
    const x = a.box.right - origin.left, end = b.box.left - origin.left;
    const mid = (x + end) / 2;
    for (const from of a.centers) for (const to of b.centers) {
      if (from.index !== undefined && from.index !== to.index) continue;
      const y = from.y - origin.top, dest = to.y - origin.top;
      links.innerHTML += `<path d="M${x},${y} C${mid},${y} ${mid},${dest} ${end},${dest}" fill="none" stroke="currentColor" stroke-width="1.25"/>
        <g fill="currentColor"><circle cx="${x}" cy="${y}" r="2.4"/><circle cx="${end}" cy="${dest}" r="2.4"/></g>`;
    }
  }
}
window.addEventListener('resize', drawLinks);
$$('.scroll').forEach(el => el.addEventListener('scroll', drawLinks));
editor.addEventListener('scroll', drawLinks);

function clearLinks() {
  $$('.linked').forEach(el => el.classList.remove('linked'));
  hovered = null;
  links.replaceChildren();
}
function linkLine(line, index) {
  clearLinks();
  if (editing() || !line) return;
  hovered = [line, index];
  $$('[data-line="' + line + '"]').forEach(el => {
    if (index === undefined || !el.hasAttribute('data-index') || el.dataset.index === index) {
      el.classList.add('linked');
    }
  });
  drawLinks();
}
editor.onpointermove = e => {
  const css = getComputedStyle(editor);
  const line = 1 + Math.floor((e.clientY - editor.getBoundingClientRect().top + editor.scrollTop - parseFloat(css.paddingTop)) / parseFloat(css.lineHeight));
  if (hovered?.[0] === line) return;
  if (trace.instructions.some(row => row.line === line)) linkLine(line);
  else clearLinks();
};
editor.onpointerleave = clearLinks;
$$('.listings .scroll, #memory').forEach(panel => {
  panel.onpointerover = e => {
    const row = e.target.closest('[data-line]');
    linkLine(row?.dataset.line, row?.dataset.index);
  };
  panel.onpointerleave = clearLinks;
});

function closeMenus() {
  $$('.menu').forEach(menu => menu.hidden = true);
  $$('[aria-expanded]').forEach(button => button.setAttribute('aria-expanded', false));
}
function menu(button, options, current, action) {
  const list = button.nextElementSibling;
  button.onclick = () => {
    const open = list.hidden;
    closeMenus();
    if (!open) return;
    button.setAttribute('aria-expanded', true);
    list.hidden = false;
    list.innerHTML = options.map((label, index) => `<button><span>${label}</span>${index === current() ? icon('check') : ''}</button>`).join('');
    $$('button', list).forEach((item, index) => item.onclick = () => {
      action(index);
      closeMenus();
      button.focus();
    });
  };
}
document.addEventListener('click', e => {
  if (!e.target.closest('.menu-wrap')) closeMenus();
  if (e.target === document.body) collapse();
});
menu($('#example'), lessons.map(l => l.name + '<small>' + l.description + '</small>'), () => selected, load);
const speeds = [.25, .5, 1, 2, 4];
menu($('#speed'), speeds.map(n => n + '×'), () => speeds.indexOf(speed), i => {
  speed = speeds[i];
  $('#speed span').textContent = speed + '×';
  if (timer) { stop(); toggleRun(); }
});

function collapse() {
  const expanded = $('.expanded');
  if (expanded) $('.expand-button', expanded).click();
}
for (const panel of $$('.listings .panel')) {
  const name = { source: 'C source', assembly: 'assembly', machine: 'machine code' }[panel.id];
  const tools = $('.tools', panel);
  tools.innerHTML = `<button class="icon" title="Copy ${name}" aria-label="Copy ${name}">${icon('copy')}</button>
      <button class="icon expand-button" title="Expand" aria-label="Expand ${name}">${icon('expand')}</button>`;
  const [copy, expand] = $$('button', tools);
  copy.onclick = async () => {
    const text = panel.id === 'source' ? editor.value : trace.instructions.map(panel.id === 'machine' ? machineBytes : row => row.assembly).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      copy.innerHTML = icon('check');
    } catch {
      const field = document.createElement('textarea');
      field.value = text;
      document.body.append(field);
      field.select();
      if (document.execCommand('copy')) copy.innerHTML = icon('check');
      else window.prompt('Copy this text', text);
      field.remove();
    }
    setTimeout(() => copy.innerHTML = icon('copy'), 1500);
  };
  expand.onclick = () => {
    const big = panel.classList.toggle('expanded');
    expand.innerHTML = icon(big ? 'shrink' : 'expand');
    expand.title = big ? 'Collapse' : 'Expand';
    expand.setAttribute('aria-label', expand.title + ' ' + name);
    if (big) { stop(); render(); }
    else showCurrent();
  };
}
$('#theme').onclick = () => {
  const dark = document.documentElement.classList.toggle('dark');
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon');
  $('#theme').setAttribute('aria-pressed', dark);
};
const help = $('#help');
$$('[data-dialog]').forEach(button => button.onclick = () => {
  if (timer) { stop(); render(); }
  const guide = button.dataset.dialog === 'guide';
  const compiler = !$('#compiler').hidden;
  const content = compiler ? (guide ? 'compiler-guide' : 'compiler-keys') : button.dataset.dialog;
  $$('.help-content').forEach(el => el.hidden = el.id !== content);
  $('h2', help).textContent = guide ? (compiler ? 'Compiler guide' : 'Simulator guide') : 'Keyboard shortcuts';
  help.showModal();
});
$('button', help).onclick = () => help.close();
help.onclick = e => { if (e.target === help) help.close(); };
document.onkeydown = e => {
  if ($('#simulator').hidden || help.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Escape') {
    closeMenus();
    collapse();
    document.activeElement.blur();
    return;
  }
  if (e.target.matches('textarea,select') || $('.expanded') || $('.menu:not([hidden])')) return;
  const action = { ArrowRight: '#step', ArrowLeft: '#back', ' ': '#run', r: '#reset', R: '#reset' }[e.key];
  if (!action || (e.key === ' ' && e.target.matches('button:focus-visible') && e.target.id !== 'run')) return;
  e.preventDefault();
  $(action).click();
};

load(0);
