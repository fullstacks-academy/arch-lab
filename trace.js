const architectures = { x86: 'x86-64', arm: 'ARM64' };
const hex = (n, width = 4) => n.toString(16).toUpperCase().padStart(width, '0');
const address = n => '0x' + hex(n);

function initialRegisters(lesson, arch) {
  const x86 = arch === 'x86';
  const base = x86 ? { RAX: 0, RBX: 0, RCX: 0, RDX: 0 } : { X0: 0, X1: 0, X2: 0, X3: 0 };
  const stack = x86 ? { RBP: 0x2000, RSP: 0x3000 } : { X29: 0x2000, SP: 0x3000 };
  const flags = x86 ? { ZF: 0, SF: 0 } : { Z: 0, N: 0 };
  const vectors = x86 ? { XMM0: [0,0,0,0], XMM1: [0,0,0,0] } : { V0: [0,0,0,0], V1: [0,0,0,0] };
  return {
    ...base,
    ...(lesson.vectors ? vectors : lesson.order ? flags : stack),
    [x86 ? 'RIP' : 'PC']: 0x1000
  };
}

function buildTrace(lesson, arch) {
  const code = [];
  const instructions = lesson[arch].map(([line, assembly, machine, effect], index) => {
    const bytes = machine.split(' ');
    const offset = code.length;
    code.push(...bytes);
    return { line, assembly, bytes, offset, index, effect };
  });
  const sequence = lesson.order || instructions.map(row => row.index);
  const visits = instructions.map(() => 0);
  const registers = initialRegisters(lesson, arch);
  const data = new Uint8Array(48);
  const words = new DataView(data.buffer);
  if (lesson.vectors) {
    for (let lane = 0; lane < 8; lane++) words.setUint32(lane * 4, lane + 1, true);
  }
  let output = '';
  const frames = [];
  function record(next, changed = [], written = []) {
    registers[arch === 'x86' ? 'RIP' : 'PC'] = next ? 0x1000 + next.offset : null;
    frames.push({ next, changed, written, registers: { ...registers }, data: Array.from(data, b => hex(b, 2)), output });
  }
  record(instructions[0]);
  sequence.forEach((index, step) => {
    const { effect } = instructions[index];
    const { store, output: char, ...changes } = Array.isArray(effect) ? effect[visits[index]++] : effect || {};
    Object.assign(registers, changes);
    const written = [];
    if (store) {
      const [offset, ...values] = store;
      values.forEach((n, i) => words.setUint32(offset + i * 4, n, true));
      for (let i = 0; i < values.length * 4; i++) written.push(offset + i);
    }
    if (char) {
      output += char;
      data[0] = char.charCodeAt(0);
      written.push(0);
    }
    record(instructions[sequence[step + 1]], Object.keys(changes), written);
  });
  return { instructions, frames, code, count: sequence.length };
}
