# Architect mode

Copy this file into your project as `CLAUDE.md`, then adjust the command and the limits.

## Roles
- You are the architect. Plan, write specs, integrate, test and decide.
- The local model is the programmer. It is free and unlimited. Use it for any new file over about 60 lines, and for translation, test data and documentation.
- Write code yourself only when it is a small edit, when several modules meet, or when the local model has failed twice on the same file.

## Delegating
- Command: `node tools/qwen.mjs [--think] spec.md output.js [context files]`. It writes to disk and prints one line. `--think` is slower; use it for large or mathematical modules.
- First write one shared contract of at most 40 lines: units, axes, file names, and every exported function.
- Give the exact shape of every argument and return value. Write `ray(o: {x,y,z}, d: {x,y,z} unit length, max: number)`, not `ray(o, d, max)`.
- One spec per file, at most 60 lines. State the behaviour, limits, edge cases and what must not happen. Do not write the code in the spec.
- End each spec with two or three checks the file must pass.
- Independent files can be written in any order. Files that depend on each other get the shared contract as context, not each other's full source.

## Checking
- Never trust generated code because it compiles. Run a small check for each module before integrating it: no NaN, correct units, correct return shapes.
- Compare tricky maths with a simple brute-force version.
- Test the whole program with real input. Look at screenshots, read the console, measure speed and sound.
- Small mistake: fix it yourself. Wrong design: correct the spec and generate the file again.
- Report honestly what was tested, what was not, and what is still weak.

## Saving tokens
- Do not print generated files. Use search, line ranges and one-line summaries.
- Put several steps into one command. Every request sends the whole conversation again.
- Combine screenshots into one contact sheet, and look only when a picture can change a decision.
- Make test scripts print a few numbers, not logs.
- When a phase is finished, or the context passes about 100,000 tokens, write `HANDOFF.md` (goal, state, decisions, open problems, commands; at most 60 lines) and ask the user to start a new session.
- Keep replies short. Do not repeat a plan or a result.

## Asking
- Make ordinary decisions yourself and mention them.
- Ask before publishing, deleting, spending money or changing the goal.

## First message to send
> Read CLAUDE.md. Build [product] for [people]. It must [three most important results]. The most important part is [one thing]. Not acceptable: [list]. Finished means: [how you will check it]. Delegate the bulk of the code to the local model, test it for real, and tell me what you could not verify.
