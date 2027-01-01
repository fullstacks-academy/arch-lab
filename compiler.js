// The compiler view only reads captured tool output. Simulator state stays separate.
(() => {
  const { programs, snapshots, version, custom } = compilerData;
  const program = $('#program');
  const target = $('#target');
  const outputs = $('#outputs');
  const tools = $('#stage-tools');
  const stages = [
    ['Tokens', 'code', 'Tokenization', 'Clang reads the preprocessed C source as a sequence of keywords, names, literals and punctuation.'],
    ['Syntax tree', 'network', 'Parsing & type checking', 'Clang groups tokens into declarations and expressions, resolves names and checks types. Expand a node to inspect its children.'],
    ['LLVM IR', 'registers', 'Generating LLVM IR', 'Clang lowers the typed syntax tree to intermediate representation (IR). Each % name is a value. Loads and stores access memory.'],
    ['Optimize', 'activity', 'Optimization', ''],
    ['Instructions', 'cpu', 'Instruction selection', 'LLVM matches IR operations to target instructions. In machine IR, % numbers name virtual registers and $ names identify physical registers.'],
    ['Registers', 'chip', 'Register allocation', 'LLVM assigns virtual registers to hardware registers and can spill values to the stack. Compare the machine IR before and after allocation.'],
    ['Machine code', 'binary', 'Machine code', 'After final instruction scheduling and stack layout, the assembler encodes the instructions. Offsets start at the function entry in the object file.']
  ];
  const passNotes = {
    SROA: 'Break stack allocations into smaller values and promote eligible ones to registers.',
    Promote: 'Replace local loads and stores with single-assignment values. A phi instruction merges values from different paths.',
    EarlyCSE: 'Fold known expressions and reuse values already computed along this path.',
    GlobalOpt: 'Simplify globals and mark symbols whose addresses are insignificant within the module.',
    PostOrderFunctionAttrs: 'Infer function properties such as whether the function always returns a defined value.',
    IPSCCP: 'Propagate constants across functions and mark unreachable control flow.',
    SimplifyCFG: 'Remove unreachable or redundant blocks and simplify branches.',
    InstCombine: 'Combine instructions and simplify algebra, including operations on constants.',
    ADCE: 'Remove instructions and control flow that cannot affect the result or observable behavior.',
    Reassociate: 'Reorder associative operations to expose constants and shared expressions.',
    LCSSA: 'Insert phi nodes at loop exits for values used outside the loop.',
    IndVarSimplify: 'Simplify loop counters and expressions based on iteration counts.',
    LoopDeletion: 'Remove a loop once its result is known and no observable work remains.',
    CorrelatedValuePropagation: 'Use facts learned on earlier branches to simplify later operations.',
    GVN: 'Find equivalent values and eliminate redundant computations or loads.',
    InferAlignment: 'Use known pointer alignment to refine memory access instructions.',
    LoopRotate: 'Move the loop test toward the end of the body to simplify the loop structure.',
    LoopFullUnroll: 'Replace the loop with copies of its body when the iteration count is known.',
    SLPVectorizer: 'Group independent scalar operations into vector instructions that work on several lanes at once.'
  };
  const presets = ['O0','O1','O2','O3','Custom'];
  const presetNames = ['Unoptimized','Basic optimization','Optimize for speed','Aggressive optimization','Choose individual IR passes'];
  let stage = 0, level = 'O2', mask = 7, pass = -1;
  let compare = false, baseline = 'O0', comparisonType = 'Assembly', binary = false;
  let previousExample, previousTarget;

  const quantity = (n, term) => n + ' ' + term + (n===1 ? '' : 's');
  const label = key => key === 'Custom' ? key : '-' + key;
  const example = () => programs[program.selectedIndex];
  const data = () => example()[target.value];
  const pipeline = key => data().pipelines[key === 'Custom' ? 'custom' + mask : key];
  const finalIR = result => snapshots[result.steps.at(-1)?.[1] ?? data().raw];
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const picker = (id, name, options, value) => `<label class="picker"><select id="${id}" aria-label="${name}">${options.map(([key,text]) =>
    `<option value="${key}" ${key === value ? 'selected' : ''}>${escape(text)}</option>`).join('')}</select>${icon('down')}</label>`;

  program.innerHTML = programs.map(p => `<option>${escape(p.name)}</option>`).join('');
  $('#llvm-version').textContent = 'LLVM ' + version + ' · Precomputed';
  $('#levels').innerHTML = presets.map((key,i) => `<button title="${presetNames[i]}" data-level="${key}">${label(key)}</button>`).join('');
  $('#pass-list').innerHTML = custom.map((key, i) =>
    `<label title="${passNotes[['Promote','InstCombine','SimplifyCFG','ADCE'][i]]}"><input type="checkbox" value="${1<<i}" ${mask & (1<<i) ? 'checked' : ''}>${key}</label>`
  ).join(icon('right'));
  $('#stages').innerHTML = [['Clang frontend',0,3],['LLVM optimizer',3,4],['LLVM backend',4,7]].map(([name,start,end]) =>
    `<div class="phase"><strong>${name}</strong><div>${stages.slice(start,end).map(([name,glyph],i) =>
      `<button data-stage="${start+i}"><span>${icon(glyph)}</span>${name}</button>`).join('')}</div></div>`
  ).join('');

  function panel(title, glyph, summary, contents, type='') {
    return `<section class="panel ${type}"><div class="panel-title"><h2>${icon(glyph)}${title}</h2><span>${summary}</span></div>
      <div class="output-body" tabindex="0">${contents}</div></section>`;
  }

  function codeLine(text, number, attrs = '', change = '') {
    return `<div class="code-line ${change ? 'modified' : ''}" ${attrs}><span>${number}</span><code>${text}</code><span>${change}</span></div>`;
  }

  function source() {
    const lines = example().source.split('\n');
    return panel('C Source','code',lines.length + ' lines', lines.map((line,i) => {
      const highlighted = escape(line).replace(/\b(int|char|void|if|else|return|do|while|volatile|typedef|vec4|for)\b/g,'<b>$1</b>');
      return codeLine(highlighted, i+1, `data-source="${i+1}"`);
    }).join(''));
  }

  function tokens() {
    const { tokens } = example();
    const lines = new Map();
    for (const token of tokens) {
      if (!lines.has(token.line)) lines.set(token.line, []);
      lines.get(token.line).push(token);
    }
    const rows = [...lines].map(([line,items]) =>
      `<div class="token-row" data-source="${line}"><span>${line}</span><div>${items.map(t =>
        `<span class="token" title="Line ${line}, column ${t.col}"><b>${escape(t.word)}</b><small>${t.kind}</small></span>`
      ).join('')}</div></div>`
    ).join('');
    return panel('Token stream','binary',tokens.length+' tokens',rows);
  }

  function tree() {
    let count = 0;
    function branch(node) {
      count++;
      const text = `<span class="node" data-source="${node.line ?? ''}">${node.kind}
        <b>${escape(node.detail ?? '')}</b><small>${escape(node.type ?? '')}</small></span>`;
      return node.children?.length
        ? `<details open><summary>${text}</summary><div>${node.children.map(branch).join('')}</div></details>`
        : text;
    }
    const html = branch(example().ast);
    return panel('Abstract syntax tree','network',count+' nodes',`<div class="ast">${html}</div>`);
  }

  function irCount(ir) {
    return ir.split('\n').filter(line => line.startsWith('  ')).length;
  }

  function listing(title, text, glyph='registers', changes, sign, summary) {
    const rows = text.split('\n').map((line,i) => {
      const syntax = escape(line).replace(/\b(define|ret|alloca|load|store|br|phi|add|mul|icmp|getelementptr|shl|select|call|COPY|RET)\b/g,'<b>$1</b>');
      return codeLine(syntax,i+1,'',changes?.has(i) ? sign : '');
    }).join('');
    return panel(title,glyph,summary ?? quantity(irCount(text),'IR instruction'),rows);
  }

  // Match lines in order so repeated loads or stores get distinct diff markers.
  function diff(left,right) {
    const a=left.split('\n'), b=right.split('\n');
    const lengths = Array.from({length:a.length+1},()=>new Uint16Array(b.length+1));
    for (let i=a.length-1;i>=0;i--) {
      for (let j=b.length-1;j>=0;j--) {
        lengths[i][j] = a[i]===b[j] ? 1+lengths[i+1][j+1] : Math.max(lengths[i+1][j],lengths[i][j+1]);
      }
    }
    const removed = new Set(a.keys()), added = new Set(b.keys());
    let i=0, j=0;
    while (i<a.length && j<b.length) {
      if (a[i]===b[j]) { removed.delete(i++); added.delete(j++); }
      else if (lengths[i+1][j] >= lengths[i][j+1]) i++;
      else j++;
    }
    return [removed, added];
  }

  function pair(before,after,left,right,glyph,counts=[]) {
    const [removed,added] = diff(before,after);
    return listing(left,before,glyph,removed,'−',counts[0]) + listing(right,after,glyph,added,'+',counts[1]);
  }

  function explainOptimization(ir) {
    if (irCount(ir) === 1) {
      if (ir.includes('ret i32 16')) return 'LLVM evaluates (5 + 3) × 2 at compile time. Only the return of 16 remains.';
      if (ir.includes('ret i32 3')) return 'LLVM proves that 7 exceeds 4 and replaces the conditional with a return of 3.';
      if (ir.includes('ret i32 10')) return 'LLVM computes 1 + 2 + 3 + 4 at compile time and removes the loop.';
    }
    if (ir.includes('store volatile')) return 'The two volatile writes are observable. LLVM keeps both, even though they use the same address.';
    if (ir.includes('add <4 x i32>')) return 'The vector add computes four sums in one IR operation. The result still depends on the loaded values.';
    if (ir.includes('shl nsw <4 x i32>')) return 'LLVM groups the 16 elements into four vectors. Each shift doubles four values at once.';
    if (ir.includes('phi i32')) return 'A phi instruction selects a value based on which control-flow edge reached this block.';
    return 'Compare the two IR listings. The markers show which lines were removed or added.';
  }

  function optimizer(result) {
    const {steps} = result;
    const all = pass < 0;
    const before = pass <= 0 ? snapshots[data().raw] : snapshots[steps[pass-1][1]];
    const after = all ? finalIR(result) : snapshots[steps[pass][1]];
    const name = all ? label(level) : steps[pass][0];
    const options = [[-1,'Full pipeline · '+steps.length+' '+(steps.length===1?'change':'changes')], ...steps.map(([name],i)=>[i,(i+1)+' · '+name])];
    if (steps.length) {
      tools.innerHTML = `<button class="icon" id="prev-pass" aria-label="Previous pass" ${all?'disabled':''}>${icon('left')}</button>
        ${picker('pass','Inspect optimization pass',options,pass)}
        <button class="icon" id="next-pass" aria-label="Next pass" ${pass===steps.length-1?'disabled':''}>${icon('right')}</button>`;
      $('#pass').onchange = e => { pass=+e.target.value; renderView(); };
      $('#prev-pass').onclick = () => { pass--; renderView(); };
      $('#next-pass').onclick = () => { pass++; renderView(); };
    }
    $('#stage-title').textContent = all ? 'Optimization · ' + name : name;
    $('#description').textContent = all
      ? steps.length ? explainOptimization(after)
                     : 'No visible changes to the IR. Choose another pipeline or enable a custom pass to see its effect.'
      : passNotes[name];
    return pair(before,after,all?'Initial LLVM IR':'Before pass',all?'Final LLVM IR':'After pass','registers');
  }

  function machineCode(result) {
    const code = snapshots[result.code];
    tools.innerHTML = picker('byte-format','Object byte format',[['hex','Hex'],['bin','Binary']],binary?'bin':'hex');
    $('#byte-format').onchange = e => { binary=e.target.value==='bin'; renderView(); };
    const rows = encoded => code.map(([offset,asm,bytes],i) => {
      const value = encoded ? (binary ? bytes.split(' ').map(b=>parseInt(b,16).toString(2).padStart(8,'0')).join(' ') : bytes) : asm;
      return codeLine(escape(value),address(offset),`data-pair="${i}"`);
    }).join('');
    return panel(architectures[target.value]+' assembly','cpu',code.length+' instructions',rows(false),'object') +
      panel('Machine code','binary',result.size+' bytes',rows(true),'object');
  }

  function comparison() {
    const keys = [baseline,level];
    const results = keys.map(pipeline);
    const sizes = results.map(r=>r.size);
    const max = Math.max(...sizes);
    const code = results.map(r=>snapshots[r.code]);
    const counts = code.map(rows=>rows.length);
    const choices = presets.map(key=>[key,label(key)]);
    $('#comparison').innerHTML = results.map((r,i) =>
      `<div class="metric">${picker('compare-'+i,i?'Right pipeline':'Left pipeline',choices,keys[i])}
        <span>${quantity(irCount(finalIR(r)),'IR instruction')}</span><span>${counts[i]} instructions</span>
        <div><i style="width:${sizes[i]*100/max}%"></i></div><b>${sizes[i]} bytes</b></div>`
    ).join('');
    $('#compare-0').onchange = e => {baseline=e.target.value; renderView();};
    $('#compare-1').onchange = e => setLevel(e.target.value);
    const same = results[0].code===results[1].code;
    const delta = sizes[1]-sizes[0];
    $('#stage-title').textContent = label(keys[0])+' vs '+label(keys[1]);
    const sameIR = finalIR(results[0]) === finalIR(results[1]);
    $('#description').textContent = same
      ? (sameIR ? 'The final IR and machine code match. Try Array vectorization at -O1 and -O2 to see a difference.'
                : 'The IR differs, but the backend emits identical machine code. Switch to LLVM IR to inspect the differences.')
      : (delta ? label(level)+' emits '+Math.abs(delta)+(delta<0?' fewer':' more')+' bytes. ' : 'Both outputs have the same size. ') +
        'The bars show static code size. Execution time depends on the target and inputs.';
    tools.innerHTML = picker('compare-type','Compare output', ['Assembly','LLVM IR','Machine code'].map(t=>[t,t]), comparisonType);
    $('#compare-type').onchange = e => { comparisonType=e.target.value; renderView(); };
    const isIR = comparisonType === 'LLVM IR';
    const isAsm = comparisonType === 'Assembly';
    const texts = isIR ? results.map(finalIR) : code.map(rows=>rows.map(r=>r[isAsm?1:2]).join('\n'));
    const summary = isIR ? [] : isAsm ? counts.map(n=>n+' instructions') : sizes.map(n=>n+' bytes');
    return pair(...texts,...keys.map(k=>label(k)+' · '+comparisonType),isIR?'registers':isAsm?'cpu':'binary',summary);
  }

  function renderView() {
    const result = pipeline(level);
    $('#stages').hidden = compare;
    $('#comparison').hidden = !compare;
    $('#compare').setAttribute('aria-pressed',compare);
    $('#compare').innerHTML = icon(compare?'left':'compare')+(compare?'Stages':'Compare');
    $('#custom-passes').hidden = !(level==='Custom' || (compare && baseline==='Custom'));
    $$('[data-level]').forEach(button=>button.setAttribute('aria-pressed',button.dataset.level===level));
    $$('[data-stage]').forEach(button=>button.setAttribute('aria-pressed',+button.dataset.stage===stage));
    $('#stage-title').textContent = stages[stage][2];
    $('#description').textContent = stages[stage][3];
    if (!compare && stage >= 4) {
      const match = finalIR(result).match(/ret i32 (\d+)/);
      if (match && irCount(finalIR(result)) === 1) {
        const value = Number(match[1]);
        const reg = target.value === 'x86' ? 'eax' : 'w0';
        $('#description').textContent = [
          `LLVM selects a move for the constant ${value}. %0 is a virtual register. COPY puts its value into the return register $${reg}.`,
          `The allocator can use $${reg} for the result directly, eliminating the extra copy from the virtual register.`,
          `The first instruction puts ${value} (0x${value.toString(16)}) into ${reg}. The second returns to the caller. Offsets count bytes from the start of the function.`
        ][stage-4];
      }
    }
    $('#stage-position').textContent = compare ? 'Pipeline comparison' : `Stage ${stage+1} / ${stages.length}`;
    $('#compile-bar .transport').hidden = compare;
    $('#previous-stage').disabled = stage===0;
    $('#next-stage').disabled = stage===stages.length-1;
    tools.replaceChildren();
    const mir = (title,id) => listing(title,snapshots[id],'cpu',null,null,'Machine IR');
    const display = [
      () => source()+tokens(),
      () => source()+tree(),
      () => tree()+listing('LLVM IR',snapshots[data().raw]),
      () => optimizer(result),
      () => listing('LLVM IR',finalIR(result))+mir('Selected instructions',result.selection),
      () => pair(snapshots[result.selection],snapshots[result.allocation],'Before allocation','After allocation','cpu',['Machine IR','Machine IR']),
      () => machineCode(result)
    ];
    outputs.innerHTML = compare ? comparison() : display[stage]();
    outputs.classList.toggle('frontend',!compare && stage<2);
  }

  function go(index) {
    if (index<0 || index>=stages.length) return;
    stage=index;
    pass=-1;
    renderView();
    const button=$('[data-stage="'+index+'"]');
    const strip=$('#stages');
    if (strip.scrollWidth>strip.clientWidth) {
      strip.scrollLeft+=button.getBoundingClientRect().left-strip.getBoundingClientRect().left-strip.clientWidth/2+button.offsetWidth/2;
    }
  }
  function setLevel(key) {
    level=key;
    pass=-1;
    if (!compare && stage<3) go(3);
    else renderView();
  }
  function toggleCompare() {
    compare=!compare;
    if (compare && baseline===level) baseline=level==='O0'?'O2':'O0';
    renderView();
  }
  $('#compare').onclick=toggleCompare;
  $('#pass-list').onchange=()=>{
    mask=$$('#pass-list input:checked').reduce((value,input)=>value|+input.value,0);
    pass=-1;
    renderView();
  };
  program.onchange=target.onchange=()=>{pass=-1;renderView();};
  $$('[data-level]').forEach(button=>button.onclick=()=>setLevel(button.dataset.level));
  $$('[data-stage]').forEach(button=>button.onclick=()=>go(+button.dataset.stage));
  $('#previous-stage').onclick=()=>go(stage-1);
  $('#next-stage').onclick=()=>go(stage+1);

  function clearHighlight() {
    $$('.related',outputs).forEach(el=>el.classList.remove('related'));
  }
  outputs.onpointerover=e=>{
    clearHighlight();
    const row=e.target.closest('[data-source],[data-pair]');
    if (!row) return;
    const attr=row.hasAttribute('data-source')?'data-source':'data-pair';
    const value=row.getAttribute(attr);
    if (value) $$('['+attr+'="'+value+'"]',outputs).forEach(el=>el.classList.add('related'));
  };
  outputs.onpointerleave=clearHighlight;
  document.addEventListener('keydown',e=>{
    if ($('#compiler').hidden || help.open || e.altKey || e.ctrlKey || e.metaKey || e.target.matches('select,input')) return;
    if (compare && e.key==='Escape') toggleCompare();
    if (!compare && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      go(stage+(e.key==='ArrowRight'?1:-1));
    }
  });

  function changeView() {
    const active=location.hash==='#compile';
    closeMenus();
    collapse();
    if (timer) { stop(); render(); }
    $('#simulator').hidden=active;
    $('.toolbar:not(#compile-bar)').hidden=active;
    $('#compiler').hidden=!active;
    $('#compile-bar').hidden=!active;
    $$('.views a').forEach(a=>{
      if (a.hash===(active?'#compile':'#simulate')) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    });
    document.title=active?'ArchLab — Compiler':'ArchLab — Architecture Simulator';
    if (active) {
      clearLinks();
      if (previousExample!==selected || previousTarget!==arch) {
        program.selectedIndex=previousExample=selected;
        target.value=previousTarget=arch;
        pass=-1;
      }
      renderView();
    } else {
      showCurrent();
    }
    window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',changeView);
  changeView();
})();
