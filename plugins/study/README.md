# Study (Official Taro Plugin)

Offline, end-to-end encrypted spaced-repetition study modules inside Taro Workspaces, built for university courses, software engineering, and graphics programming.

## Features

- **Workspace-native Study Modules**: Each module is an encrypted workspace item (`plugin:org.taro.study:module`) that shares, syncs, links to workspace Notes/Drives/Boards, and embeds onto Boards.
- **Private personal progress & FSRS-lite retention**: Your memory stability, predicted retention %, mastery scores, Mastery Decay ("Needs refresh"), bookmarks, personal notes, suspend/bury state, leech flags, XP, streaks, study minutes, analytics, and mock exam history stay private in your personal encrypted storage (`storage:user`), even on shared modules.
- **Authorable difficulty & Mastery Tests**: Configure mastery pacing (`fast`, `balanced`, `thorough`), explicit `reps_to_master` at module/lesson/question level, difficulty scaling (`easy` / `medium` / `hard` with +35% XP on hard), and Duolingo-style Mastery Tests to jump straight to Mastered.
- **15 interactive question types**: Multiple Choice, Multi-Select, True/False, Cloze, Short Answer, Numeric (with tolerance & units), Match Pairs, Order Steps, Predict Output, Spot the Bug (single or multi-line + fixed line), Parsons Code (order + indentation + distractors), Trace Tables, Classify into Buckets, Code Review (git diffs), and Big-O Complexity.
- **Rich Markdown, code & graphics**: Syntax highlighting (C, C++, C#, Rust, Java, Python, JS/TS, GLSL, HLSL, WGSL, SQL, x86asm), line numbers & highlighted ranges (`cpp {2,4-6}`), tabbed code comparisons (`tabs`), interactive execution steppers (`stepper`), KaTeX maths, Mermaid diagrams with zoom, Anki-style cloze flashcards (`{{c1::...}}`), and glossary hover tooltips inside both prose and code.
- **Built-in Coding & Graphics Labs (100% offline)**: Interactive IEEE 754 Float32 & Two's Complement bit inspector, Struct Memory & Alignment visualiser (C/C++, GLSL `std140`, Vulkan `std430`), 3D Projection & GPU Pipeline lab (OpenGL vs Vulkan NDC, 4x4 matrix, vector maths), and an offline JS micro-challenge sandbox.
- **Evidence-based study modes**: Smart Quest (with automatic in-session spaced retry, Undo `Ctrl+Z`, Too Easy, That was a guess, Focus Timer, Zen Mode, offline TTS), Learn Mode, Speed Blitz (90s), Mix & Switch (interleaved), Feynman Teach-Back, Flashcards (with Type-answer mode), Timed Mock Exams, Exam Readiness Pacing, Mistake Notebook, and 2-column A4 Print Cram Sheets.
- **AI-chat JSON & Markdown import**: Specialised AI prompts for General, Coding/CS, and Graphics (Vulkan/OpenGL) modules, merge diff preview, local Markdown-to-Cards generator, and a built-in C++ & Graphics starter module.

## Permissions

- `workspace:tree`: List, open, link, and create Study Module items in the active workspace.
- `storage:user`: Store your personal SRS progress, analytics, exam history, bookmarks, notes, XP, streaks, and daily quests privately in your personal encrypted workspace.

Zero network permissions are requested; Study runs 100% offline.
