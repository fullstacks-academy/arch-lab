// Each row pairs a C line with a preassembled instruction and its trace effects.
const lessons = [
  {
    name: 'Variables & arithmetic',
    shortName: 'Variables',
    description: 'Move, add and shift integers',
    source: `int main() {
    int a = 5;
    int b = 3;

    int sum = a + b;
    int result = sum * 2;

    return result;
}`,
    x86: [
      [2, 'mov eax, 5', 'B8 05 00 00 00', { RAX: 5 }],
      [3, 'mov ecx, 3', 'B9 03 00 00 00', { RCX: 3 }],
      [5, 'mov edx, eax', '89 C2', { RDX: 5 }],
      [5, 'add edx, ecx', '01 CA', { RDX: 8 }],
      [6, 'shl edx, 1', 'D1 E2', { RDX: 16 }],
      [6, 'mov [rbp], edx', '89 55 00', { store: [0, 16] }],
      [8, 'mov eax, [rbp]', '8B 45 00', { RAX: 16 }],
      [8, 'ret', 'C3']
    ],
    arm: [
      [2, 'mov w0, #5', 'A0 00 80 52', { X0: 5 }],
      [3, 'mov w1, #3', '61 00 80 52', { X1: 3 }],
      [5, 'add w2, w0, w1', '02 00 01 0B', { X2: 8 }],
      [6, 'lsl w2, w2, #1', '42 78 1F 53', { X2: 16 }],
      [6, 'str w2, [x29]', 'A2 03 00 B9', { store: [0, 16] }],
      [8, 'ldr w0, [x29]', 'A0 03 40 B9', { X0: 16 }],
      [8, 'ret', 'C0 03 5F D6']
    ]
  },
  {
    name: 'Conditions',
    description: 'Compare values and follow a branch',
    source: `int main() {
    int a = 7;
    int b = 4;
    if (a > b) {
        a -= b;
    } else {
        a += b;
    }
    return a;
}`,
    order: [0, 1, 2, 3, 4, 5, 7],
    x86: [
      [2, 'mov eax, 7', 'B8 07 00 00 00', { RAX: 7 }],
      [3, 'mov ecx, 4', 'B9 04 00 00 00', { RCX: 4 }],
      [4, 'cmp eax, ecx', '39 C8', { ZF: 0, SF: 0 }],
      [4, 'jle 0x1012', '7E 04'],
      [5, 'sub eax, ecx', '29 C8', { RAX: 3 }],
      [6, 'jmp 0x1014', 'EB 02'],
      [7, 'add eax, ecx', '01 C8'],
      [9, 'ret', 'C3']
    ],
    arm: [
      [2, 'mov w0, #7', 'E0 00 80 52', { X0: 7 }],
      [3, 'mov w1, #4', '81 00 80 52', { X1: 4 }],
      [4, 'cmp w0, w1', '1F 00 01 6B', { Z: 0, N: 0 }],
      [4, 'b.le 0x1018', '6D 00 00 54'],
      [5, 'sub w0, w0, w1', '00 00 01 4B', { X0: 3 }],
      [6, 'b 0x101C', '02 00 00 14'],
      [7, 'add w0, w0, w1', '00 00 01 0B'],
      [9, 'ret', 'C0 03 5F D6']
    ]
  },
  {
    name: 'Loops',
    description: 'Accumulate a sum over four iterations',
    source: `int main() {
    int sum = 0;
    int i = 1;
    do {
        sum += i;
        i++;
    } while (i <= 4);

    return sum;
}`,
    order: [0, 1, 2, 3, 4, 5, 2, 3, 4, 5, 2, 3, 4, 5, 2, 3, 4, 5, 6],
    x86: [
      [2, 'xor eax, eax', '31 C0', { RAX: 0, ZF: 1 }],
      [3, 'mov ecx, 1', 'B9 01 00 00 00', { RCX: 1 }],
      [5, 'add eax, ecx', '01 C8', [1, 3, 6, 10].map(RAX => ({ RAX, ZF: 0, SF: 0 }))],
      [6, 'inc ecx', 'FF C1', [2, 3, 4, 5].map(RCX => ({ RCX, ZF: 0, SF: 0 }))],
      [7, 'cmp ecx, 4', '83 F9 04', [{ SF: 1 }, { SF: 1 }, { ZF: 1 }, {}]],
      [7, 'jle 0x1007', '7E F7'],
      [9, 'ret', 'C3']
    ],
    arm: [
      [2, 'mov w0, #0', '00 00 80 52', { X0: 0 }],
      [3, 'mov w1, #1', '21 00 80 52', { X1: 1 }],
      [5, 'add w0, w0, w1', '00 00 01 0B', [1, 3, 6, 10].map(X0 => ({ X0 }))],
      [6, 'add w1, w1, #1', '21 04 00 11', [2, 3, 4, 5].map(X1 => ({ X1 }))],
      [7, 'cmp w1, #4', '3F 10 00 71', [{ N: 1 }, { N: 1 }, { N: 0, Z: 1 }, { N: 0, Z: 0 }]],
      [7, 'b.le 0x1008', 'AD FF FF 54'],
      [9, 'ret', 'C0 03 5F D6']
    ]
  },
  {
    name: 'Input / output',
    description: 'Write characters to a simulated port',
    source: `int main() {
    volatile char *port =
        (char *)0x2000;

    *port = 'A';
    *port = '\\n';

    return 0;
}`,
    io: true,
    x86: [
      [3, 'mov ecx, 0x2000', 'B9 00 20 00 00', { RCX: 8192 }],
      [5, 'mov al, 65', 'B0 41', { RAX: 65 }],
      [5, 'mov [rcx], al', '88 01', { output: 'A' }],
      [6, 'mov al, 10', 'B0 0A', { RAX: 10 }],
      [6, 'mov [rcx], al', '88 01', { output: '\n' }],
      [8, 'xor eax, eax', '31 C0', { RAX: 0 }],
      [8, 'ret', 'C3']
    ],
    arm: [
      [3, 'mov w1, #0x2000', '01 00 84 52', { X1: 8192 }],
      [5, 'mov w0, #65', '20 08 80 52', { X0: 65 }],
      [5, 'strb w0, [x1]', '20 00 00 39', { output: 'A' }],
      [6, 'mov w0, #10', '40 01 80 52', { X0: 10 }],
      [6, 'strb w0, [x1]', '20 00 00 39', { output: '\n' }],
      [8, 'mov w0, #0', '00 00 80 52', { X0: 0 }],
      [8, 'ret', 'C0 03 5F D6']
    ]
  },
  {
    name: 'SIMD',
    description: 'Add four pairs of integers in parallel',
    source: `typedef int vec4
  __attribute__((vector_size(16)));

int main() {
    vec4 *v = (vec4 *)0x2000;
    vec4 a = v[0];
    vec4 b = v[1];
    vec4 sum = a + b;
    v[2] = sum;
    return sum[0];
}`,
    vectors: true,
    x86: [
      [5, 'mov ecx, 0x2000', 'B9 00 20 00 00', { RCX: 8192 }],
      [6, 'movdqu xmm0, [rcx]', 'F3 0F 6F 01', { XMM0: [1,2,3,4] }],
      [7, 'movdqu xmm1, [rcx+16]', 'F3 0F 6F 49 10', { XMM1: [5,6,7,8] }],
      [8, 'paddd xmm0, xmm1', '66 0F FE C1', { XMM0: [6,8,10,12] }],
      [9, 'movdqu [rcx+32], xmm0', 'F3 0F 7F 41 20', { store: [32, 6,8,10,12] }],
      [10, 'movd eax, xmm0', '66 0F 7E C0', { RAX: 6 }],
      [10, 'ret', 'C3']
    ],
    arm: [
      [5, 'mov x1, #0x2000', '01 00 84 D2', { X1: 8192 }],
      [6, 'ldr q0, [x1]', '20 00 C0 3D', { V0: [1,2,3,4] }],
      [7, 'ldr q1, [x1, #16]', '21 04 C0 3D', { V1: [5,6,7,8] }],
      [8, 'add v0.4s, v0.4s, v1.4s', '00 84 A1 4E', { V0: [6,8,10,12] }],
      [9, 'str q0, [x1, #32]', '20 08 80 3D', { store: [32, 6,8,10,12] }],
      [10, 'mov w0, v0.s[0]', '00 3C 04 0E', { X0: 6 }],
      [10, 'ret', 'C0 03 5F D6']
    ]
  }
];

// The offline LLVM snapshot generator reads the same built-in examples.
if (typeof module !== 'undefined') module.exports = lessons;
