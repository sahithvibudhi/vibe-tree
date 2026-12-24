export const SKILL = `---
name: vibetree
description: Hand work over to the user through VibeTree. Use when you finish work the user should review, open a pull request, write a message for the user to send, or start a new part of a long task.
---

# Handing work over through VibeTree

The user runs several agents at once and follows them in VibeTree. They may not read this terminal, so leave what they need where they will see it. If the \`vibetree\` tools are not available, VibeTree is closed: carry on without them.

- \`request_review\`: call it once the work is done and checked, not before. Pass the pull request as \`url\` if you opened one. Say in \`summary\` what to look at and what you could not verify. Call it again with the same \`url\` after changes.
- \`draft_message\`: use it for anything the user should send under their own name, such as a reply to a reviewer or an update for the team. Write it ready to send. It is never sent for them.
- \`report_status\`: a few words when you move to a new part of a longer task. Skip it for short tasks.

Do not use these to ask a question or to get permission. Ask in the usual way, and VibeTree shows it to the user.
`;
