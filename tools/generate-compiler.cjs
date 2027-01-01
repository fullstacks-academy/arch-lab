// Run with Node and matching clang, opt, llc, llvm-objcopy and llvm-objdump on PATH.
// This build step compiles only the fixed teaching examples. It never runs them.
const { spawnSync } = require('node:child_process');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const assert = require('node:assert/strict');
const lessons = require('../examples.js');

const programs = lessons.map(({name, source}) => ({name, source}));
programs.push({
  name: 'Array vectorization',
  source: `void scale(int *values) {
    for (int i = 0; i < 16; ++i) {
        values[i] *= 2;
    }
}`
});

function run(tool, args, input) {
  const result = spawnSync(tool, args, { input, maxBuffer: 32 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(tool + ' ' + args.join(' ') + '\n' + result.stderr);
  return result;
}

const version = run('clang', ['--version']).stdout.toString().match(/version ([\d.]+)/)[1];
for (const tool of ['opt', 'llc', 'llvm-objcopy', 'llvm-objdump']) {
  assert(run(tool, ['--version']).stdout.toString().includes(version), 'LLVM version mismatch');
}

// Identical IR, MIR and object listings occur in many pipelines. Store them once.
const snapshots = [];
const ids = new Map();
function intern(value) {
  const key = JSON.stringify(value);
  if (!ids.has(key)) ids.set(key, snapshots.push(value) - 1);
  return ids.get(key);
}

function frontend(source) {
  const clang = flag => run('clang', ['-x', 'c', '-fsyntax-only', '-Xclang', flag, '-'], source);
  const tokens = [];
  for (const line of clang('-dump-tokens').stderr.toString().split('\n')) {
    if (!line || line.startsWith('eof ')) continue;
    const [, kind, spelling, row, col] = line.match(/^(\S+)\s+'(.*)'\s+.*Loc=<<stdin>:(\d+):(\d+)>/);
    const word = spelling.replaceAll('\\\\', '\\');
    assert.equal(source.split('\n')[row - 1].slice(col - 1, col - 1 + word.length), word);
    tokens.push({kind, word, line: +row, col: +col});
  }
  function node(n) {
    const start = n.range?.begin.offset;
    const detail = n.name ?? n.value ?? n.opcode ?? n.referencedDecl?.name ?? n.castKind;
    return {
      kind: n.kind, detail, type: n.type?.qualType,
      line: start == null ? undefined : source.slice(0, start).split('\n').length,
      children: n.inner?.filter(child => child.kind && !child.isImplicit).map(node)
    };
  }
  const ast = node(JSON.parse(clang('-ast-dump=json').stdout));
  return { tokens, ast };
}

// Keep the function body, without module metadata, attributes or predecessor comments.
function body(ir) {
  const fn = ir.match(/^define .*?\n\}/ms);
  assert(fn, 'No function in IR');
  return fn[0].replace(/\s*; preds = .*$/gm, '').replace(/, ![\w.]+ !\d+/g, '')
    .replace(/ #\d+/g, '').replace(/\n\n/g, '\n').trim();
}

function optimize(raw, pipeline) {
  const result = run('opt', ['-S', '-passes=' + pipeline, '-print-after-all', '-print-module-scope', '-o', '-', '-'], raw);
  let previous = body(raw);
  const steps = [];
  for (const part of result.stderr.toString().split(/^(?:; )?\*\*\* IR Dump After /m).slice(1)) {
    if (!/^define /m.test(part)) continue;
    const name = part.split(' on ')[0].replace(/Pass$/, '');
    const ir = body(part);
    if (previous !== ir) steps.push([name, intern(ir)]);
    previous = ir;
  }
  const ir = result.stdout.toString();
  assert.equal(previous, body(ir));
  return { ir, steps };
}

function backend(ir, arch, level) {
  const llc = (...flags) => run('llc', ['-O' + level, ...flags, '-o', '-', '-'], ir).stdout;
  function mir(pass) {
    const output = llc('-stop-after=' + pass).toString();
    const code = output.match(/^body:\s*\|\n(.*?)^\.\.\./ms)[1];
    return intern(code.replace(/^  /gm, '').replace(/ :: .*/g, '').trimEnd());
  }
  const obj = llc('-filetype=obj');
  const args = arch === 'x86' ? ['--x86-asm-syntax=intel'] : [];
  const disassembly = run('llvm-objdump', ['-d', ...args, '-'], obj).stdout.toString();
  const lines = [];
  let size = 0;
  for (const line of disassembly.split('\n')) {
    const match = line.match(/^\s*([0-9a-f]+):\s+([0-9a-f ]+)\t(.+)/);
    if (!match) continue;
    const offset = parseInt(match[1], 16);
    assert.equal(offset, size);
    const bytes = match[2].replaceAll(' ', '').match(/../g);
    if (arch === 'arm') bytes.reverse(); // objdump prints AArch64 words, not bytes.
    size += bytes.length;
    const asm = match[3].replace(/\s+(?:\/\/|# ).*$/, '').replace(/\s+/g,' ').trim();
    lines.push([offset, asm, bytes.join(' ').toUpperCase()]);
  }
  assert(lines.length && lines.at(-1)[1].startsWith('ret'));
  const text = run('llvm-objcopy', ['-O', 'binary', '--only-section=.text', '-', '-'], obj).stdout;
  const decoded = Buffer.from(lines.map(row => row[2]).join('').replaceAll(' ', ''), 'hex');
  assert(text.equals(decoded), 'Disassembly does not match the .text section');
  return {
    selection: mir('finalize-isel'),
    allocation: mir(level === 0 ? 'regallocfast' : 'virtregrewriter'),
    code: intern(lines), size
  };
}

const custom = ['mem2reg', 'instcombine', 'simplifycfg', 'adce'];
for (const program of programs) {
  Object.assign(program, frontend(program.source));
  for (const [arch, target] of Object.entries({x86:'x86_64-linux-gnu', arm:'aarch64-linux-gnu'})) {
    const raw = run('clang', [
      '-target', target, '-x', 'c', '-O0', '-Xclang', '-disable-O0-optnone',
      '-fno-stack-protector', '-fomit-frame-pointer', '-fno-discard-value-names',
      '-S', '-emit-llvm', '-o', '-', '-'
    ], program.source).stdout.toString();
    const pipelines = {};
    const cache = new Map();
    function addPipeline(key, pipeline, level) {
      const {ir, steps} = pipeline ? optimize(raw, pipeline) : {ir:raw, steps:[]};
      const id = level + ir;
      if (!cache.has(id)) cache.set(id, backend(ir,arch,level));
      pipelines[key] = {steps, ...cache.get(id)};
    }
    for (let i=0; i<=3; i++) addPipeline('O'+i, 'default<O'+i+'>', i);
    for (let mask=0; mask<16; mask++) {
      const passes = custom.filter((_,i) => mask & (1 << i));
      addPipeline('custom'+mask, passes.join(','), 0);
    }
    program[arch] = { raw: intern(body(raw)), pipelines };
    console.log(program.name, arch, pipelines.O2.steps.map(s => s[0]).join(' → '));
  }
}
const data = { version, custom, programs, snapshots };
const file = join(__dirname, '../compiler-data.js');
const contents = '// Generated by tools/generate-compiler.cjs\nconst compilerData = ' + JSON.stringify(data) + ';\n';
if (process.argv.includes('--check')) {
  assert(readFileSync(file, 'utf8') === contents, 'Compiler snapshots need regeneration');
} else {
  writeFileSync(file, contents);
}
