// A teaching datapath for the next instruction in the recorded trace.
// The diagram describes the operation. Only the trace supplies CPU state.
function processorGraphic(cpu, arch) {
  const { next, registers } = cpu;
  const pc = arch === 'x86' ? 'RIP' : 'PC';
  const [opcode, ...args] = next?.assembly.split(' ') ?? [''];
  const operands = args.join(' ');
  const memory = operands.match(/\[([a-z]\w*)(?:\+|, #)?(\d*)\]/);
  const store = opcode.startsWith('str') || operands.startsWith('[');
  const branch = ['b', 'b.le', 'jmp', 'jle', 'ret'].includes(opcode);
  const arithmetic = ['add', 'sub', 'xor', 'inc', 'cmp', 'shl', 'lsl', 'paddd'].includes(opcode);
  const vector = opcode === 'paddd' || operands.includes('.4s');
  const unit = !next ? '' : branch ? 'pc' : memory ? 'memory' : arithmetic ? 'alu' : 'registers';

  // Data references in the supplied programs use one base register and a
  // constant byte displacement. A SIMD lane index, e.g. v0.s[0], is not one.
  const dataAddress = memory && address(registers[memory[1].toUpperCase()] + Number(memory[2]));
  const register = (operands.startsWith('[') ? operands.split(', ')[1] : operands.split(',')[0])
    .split('.')[0].toUpperCase();
  const regLabel = !next || branch ? '' : opcode === 'cmp' ? 'Flags' : register;
  const unitNames = {pc:'control flow', registers:'register transfer', memory:store?'store':'load', alu:vector?'vector arithmetic':'arithmetic and logic'};
  const description = next
    ? `${architectures[arch]} CPU, ${next.assembly} at ${address(registers[pc])}, ${unitNames[unit]}`
    : `${architectures[arch]} CPU, trace complete`;

  function block(id, x, y, label, value, hint) {
    return `<g class="cpu-unit ${unit === id ? 'selected-unit' : ''}" transform="translate(${x} ${y})">
      <title>${hint}</title>
      <rect x="-45" y="-22" width="90" height="44" rx="6"/>
      <text y="${value ? -3 : 5}">${label}</text>
      ${value ? `<text class="unit-value" y="13">${value}</text>` : ''}
    </g>`;
  }

  function wire(d, active, delay) {
    return `<g class="cpu-wire ${active ? 'conducting' : ''}">
      <path d="${d}" marker-end="url(#${active ? 'signal' : 'bus'}-arrow)"/>
      ${active ? `<path class="packet" d="${d}" pathLength="100" style="--delay:${delay}ms"/>` : ''}
    </g>`;
  }

  return `<svg viewBox="0 0 360 174" xmlns="http://www.w3.org/2000/svg" role="img"
      aria-label="${description}" text-anchor="middle" stroke-linejoin="round">
    <defs>
      <marker id="signal-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
        <path d="M0 0L7 3.5 0 7Z" fill="var(--ink)"/>
      </marker>
      <marker id="bus-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto" markerUnits="userSpaceOnUse">
        <path d="M0 0L7 3.5 0 7Z" fill="var(--light)"/>
      </marker>
    </defs>
    ${wire('M104 51H133', next, 0)}
    ${wire('M225 51H254', next, 90)}
    ${wire('M301 29V16Q301 11 296 11H64Q59 11 59 16V27', branch, 180)}
    ${wire('M301 73V82Q301 87 296 87H185Q180 87 180 92V99', next && !branch, 180)}
    ${wire('M135 114H106', memory && store, 320)}
    ${wire('M104 132H133', memory && !store, 320)}
    ${wire('M225 111H258', arithmetic, 320)}
    ${wire('M225 135H258', arithmetic, 320)}
    ${wire('M336 123H344Q349 123 349 128V158Q349 163 344 163H185Q180 163 180 158V147', arithmetic, 410)}
    ${block('pc',59,51,pc,next ? address(registers[pc]) : 'End','The program counter points to the next instruction. Branches can redirect it.')}
    ${block('fetch',180,51,'Fetch',next ? next.bytes.length + (next.bytes.length === 1 ? ' byte' : ' bytes') : '',
      'Read the instruction bytes from code memory at the program counter.')}
    ${block('decode',301,51,'Decode',opcode.toUpperCase(),'Identify the operation and its operands.')}
    ${block('memory',59,123,memory ? (store ? 'Store' : 'Load') : 'Load / Store',dataAddress,
      'Transfer data between the register file and memory.')}
    ${block('registers',180,123,'Registers',regLabel,'The register file supplies operands and receives results.')}
    <g class="cpu-unit ${arithmetic ? 'selected-unit' : ''}">
      <title>${vector ? 'The vector unit adds four pairs of integers in parallel.' : 'The arithmetic logic unit computes, compares and shifts values.'}</title>
      <path d="M260 93L336 107V139L260 153V134L272 123L260 112Z"/>
      <text x="302" y="128">${vector ? 'SIMD' : 'ALU'}</text>
    </g>
  </svg>`;
}
