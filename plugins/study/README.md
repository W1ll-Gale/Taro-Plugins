# Study (Official Taro Plugin)

Offline, end-to-end encrypted spaced-repetition study modules inside Taro Workspaces.

## Features

- **Workspace-native Study Modules**: Each module is an encrypted workspace item (`plugin:org.taro.study:module`) that shares, syncs, and embeds onto Boards just like any other Taro item.
- **Private personal progress**: Your SM-2 review schedule, mastery scores, bookmarks, personal notes, XP, streaks, streak freezes, and daily quests stay private in your personal encrypted storage (`storage:user`), even on shared modules.
- **7 interactive question types**: Multiple Choice, True/False, Cloze (fill-in-the-blank with word bank), Match Pairs, Order Steps, Predict Output (code), and Spot the Bug (clickable code lines + optional reason).
- **Rich Markdown & maths**: Lesson cheat sheets, cards, and explanations support Markdown tables, syntax-highlighted code blocks, KaTeX maths (`$...$` and `$$...$$`), and interactive `[[term|info|syntax]]` / glossary hover tooltips.
- **Quest, Flashcard, Mock Exam, Study Guide, and Cram modes**: Full spaced-repetition sessions with "That was a guess" handling, timed mock exams with per-unit weak-area breakdowns, standalone Markdown Study Guide export, and instant full-text Cram search.
- **AI-chat JSON import & export**: Copy the built-in AI Authoring Prompt or Weak Areas Prompt, paste the JSON response directly (code fences are stripped automatically), and merge or export cleanly back to JSON.

## Permissions

- `workspace:tree`: List, open, and create Study Module items in the active workspace.
- `storage:user`: Store your personal SRS progress, bookmarks, notes, XP, streaks, and daily quests privately in your personal encrypted workspace.

Zero network permissions are requested; Study runs 100% offline.
