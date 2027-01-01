# ArchLab

Open [index.html](index.html) in a browser. The app works offline without a server or a build step.

**Simulator** steps through hand-written teaching traces. **Compiler** explores output captured from Clang and LLVM. The compiler view uses the original examples, even when the editor contains a draft. The browser never compiles or runs C. The two views can show different instructions for the same program.

## A five-minute compiler demonstration

1. Open **Compiler** and choose **Variables & arithmetic**, **x86-64** and **-O2**. Hover over the tokens, then open **Syntax tree** and expand the declaration of `sum`. Find the addition and the two references to local variables.
2. Open **LLVM IR**. Look for the stack slots created by `alloca` and the loads and stores that access them.
3. Open **Optimize**. Move through the changes with the arrows next to **Full pipeline**. SROA promotes the local values. EarlyCSE folds the arithmetic into `ret i32 16`.
4. Follow **Instructions**, **Registers** and **Machine code**. Watch the virtual register become `eax`. Switch the target to ARM64 and find the return value in `w0`.
5. Choose **Array vectorization** and **Compare**. Select **-O1** on the left and **-O2** on the right. Switch between LLVM IR, assembly and bytes. Look for four-lane vector operations. The bars measure function size in bytes. Instruction counts are static and include no timing information.

For a pass-by-pass experiment, open **Conditions**, choose **Custom**, and disable all passes. Enable `mem2reg`, then `instcombine`, then `simplifycfg`. Watch what happens to the stack slots, the comparison and the branch. A pass appears in the change list only when it changes the displayed IR.

## Rebuilding the compiler snapshots

The generated [compiler-data.js](compiler-data.js) ships with the static site. Only maintainers changing the examples or compiler pipeline need the offline toolchain. The checked-in data uses LLVM 23.1.7. Use Node.js and matching versions of `clang`, `opt`, `llc`, `llvm-objdump` and `llvm-objcopy` with x86 and AArch64 target support.

Run the generator from the repository root to update snapshots, or use the second command to verify them without writing files.

```sh
node tools/generate-compiler.cjs
node tools/generate-compiler.cjs --check
```

[The generator](tools/generate-compiler.cjs) reads the built-in sources from [examples.js](examples.js) and adds an array loop. It captures Clang tokens and AST nodes, then generates a common initial IR for each Linux target with `optnone` disabled. The presets run LLVM's `default<O0>` through `default<O3>` pipelines and the corresponding `llc` levels. These are controlled comparisons starting from the same IR. A standalone Clang invocation may choose different frontend flags.

Custom mode covers the 16 subsets of four passes in the displayed order and holds `llc` at `-O0`. The generator records machine IR after instruction selection and register allocation. It compares all displayed bytes against the object’s raw `.text` section. No object is linked or run.
