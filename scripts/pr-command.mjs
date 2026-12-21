// Reads a PR comment from COMMENT_BODY and writes "kind" and "feedback" to GITHUB_OUTPUT (or stdout).
// kind is "rework", "rerun" or "none". The comment text is only ever read from the environment, never put in a shell command.
import { appendFileSync } from "node:fs";
import { parseComment } from "./lib/discover-lib.mjs";
const c = parseComment(process.env.COMMENT_BODY || "");
const kind = c ? c.kind : "none";
const feedback = c && c.feedback ? c.feedback.replace(/[\r\n]+/g, " ") : "";
const out = "kind=" + kind + "\nfeedback=" + feedback + "\n";
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, out); else process.stdout.write(out);
