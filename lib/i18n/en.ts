import type { Step, StepTool, WaitReason, HandReason } from "../agent/core";
import type { Change } from "../agent/rules";
import type { ObservationEnvironment } from "../contracts/agent";
import type { OutcomeReason } from "../skills/outcome";
import type { ar } from "./ar";

type D = Step["data"];
const env: Record<ObservationEnvironment, string> = { school: "School", home: "Home" };
const at: Record<ObservationEnvironment, string> = { school: "at school", home: "at home" };
const pct = (v: D[string]) => (v === null || v === undefined ? "not measured" : `${v}%`);
const changes: Record<Change, string> = { reduce_noise: "Lower the TV and device sound", help_card: "Keep a reminder card or communication tool within reach", same_activity: "Use the same activity at school and at home" };
const waits: Record<WaitReason, string> = { insufficient: "More observations needed", goal_reached: "The goal is reached in both places", small_gap: "School and home are close, no trial needed", open_plan: "A plan is already open", question_pending: "Waiting for the family's answer" };
const hands: Record<HandReason, string> = { concern: "A note needs the teacher's attention", no_options: "No other allowed change is left", rejections: "Two suggestions were rejected this week", model: "The agent asks for the teacher's judgement", trial_ended: "The trial ended without enough observations to judge it" };
const verdicts = { sustain: "Keep going", review: "Needs review" };
const s = (n: unknown, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

function stepText(tool: StepTool, d: D): { input: string; result: string } {
  switch (tool) {
    case "read_totals": return { input: "This week's totals, no free text", result: d.error ? "Could not read" : `School ${d.school_n} opportunities, home ${d.home_n}` };
    case "load_memory": return { input: "Past questions and trials", result: d.error ? "Could not read" : `${d.trials ? s(d.trials, "past trial") : "No past trials"}, ${d.question === "answered" ? "answer on file" : d.question === "pending" ? "question open" : "no earlier question"}` };
    case "calculate_gap": return { input: `School ${pct(d.school)} · home ${pct(d.home)}`, result: d.points === null ? "No gap can be calculated" : `${d.points}-point gap${d.enough ? "" : ", not enough data"}` };
    case "scan_note": return { input: s(d.notes, "written note"), result: d.concern ? "Concern found: goes to the teacher" : d.withheld ? "Suspicious text kept from the model" : "No concern found" };
    case "search_knowledge": return { input: "Guidance for this skill", result: d.hits ? s(d.hits, "reference") : "No references" };
    case "ask_model": return { input: d.attempt ? `Attempt ${d.attempt}` : "Model", result: ({ ok: "Structured suggestion received", timeout: "Timed out", quota: "Quota used up", demo_limit: "The demo reached today's limit, fallback rules take over", unavailable: "Unavailable, rules take over" } as Record<string, string>)[String(d.outcome)] ?? "Service error" };
    case "check_output": return { input: "Safety rules and allowed changes", result: d.passed ? "Accepted" : "Rejected, does not meet the rules" };
    case "compare_trial": return { input: "Before and after, each place separately", result: `${env[d.target as ObservationEnvironment]} ${d.target_before}% to ${d.target_after}%, other place ${d.other_before}% to ${d.other_after}%` };
    case "decide": return { input: "Everything above", result:
      d.kind === "ask" ? "Ask the family one question" : d.kind === "propose" ? `Suggest: ${changes[d.detail as Change]}` : d.kind === "wait" ? waits[d.detail as WaitReason]
        : d.kind === "hand" ? `Hand to the teacher: ${hands[d.detail as HandReason]}` : verdicts[d.detail as "sustain" | "review"] };
  }
}

export const en: typeof ar = {
  appName: "Washijah", language: "العربية", languageLabel: "التبديل إلى العربية", signOut: "Sign out", back: "Back", cancel: "Cancel", optional: "optional",
  nav: { today: "Today", history: "Past reports", assistant: "Assistant", progress: "Progress", label: "Parent navigation" },
  fictional: "Fictional demo data", simulated: "Simulated data",
  env, changes, verdicts,
  answers: { tv_on: "TV or devices are on", busy: "Many people around or talking", quiet: "The place is quiet", unsure: "Not sure" },
  needs: { "توحد": "Autism", "تأخر نطق": "Speech delay", "متلازمة داون": "Down syndrome" },
  choose: {
    title: "Target skill", hint: "One skill the agent follows at school and at home.", link: "Edit skill and goal", assign: "Choose a skill", none: "No skill chosen for this student yet.",
    skill: "Which skill?", custom: "Another skill", customHint: "Write your own.", name: "Skill name", nameHint: "Example: washing hands", definition: "When does it count?", definitionHint: "Something you can see and count, and when it happens", noNames: "Leave out the child's name. The family sees this text as you write it.",
    goal: "Goal", goalHint: "How often the child uses the skill alone, in each place.", goalIs: n => `Goal: ${n}% in both places`,
    places: "Where do we observe it?", placesHint: "The agent needs observations from school and home to compare them.", schoolPlace: "At school", homePlace: "At home", schoolHints: ["Play corner", "Classroom", "Playground"], homeHints: ["Living room", "Child's room", "Kitchen"],
    replaces: "The new skill starts with a new measurement, and any open question or draft is closed. Earlier observations are kept.", openPlan: "The family has a plan for this skill. Finish or stop it first. You can still change the goal and places.", save: "Save",
  },
  demo: {
    title: "Skill Generalization Agent", tagline: "Helps your child use at home what they've mastered at school", cta: "Try the Skill Agent",
    intro: "A child asks for help on their own at school, but not at home. The agent notices the gap, asks the family, and suggests one change. Nothing starts until both sides approve.",
    teacher: "Enter as teacher", parent: "Enter as family", entering: "Signing in…", note: "All names and numbers here are fictional.",
    restart: "Restart demo", restarting: "Restarting the demo…", restarted: "The demo is back at the start.", midway: "This is a shared demo. Press \"Restart demo\".",
    wait: n => `The demo was restarted a moment ago. You can restart it again in ${s(n, "second")}.`, restartFailed: "Could not restart the demo. Please try again.",
    signInFailed: "Could not sign in to the demo. Please try again.",
  },
  status: { draft: "Waiting for the teacher", teacher_approved: "Waiting for the family", family_accepted: "Both sides approved", active: "Trial running", rejected: "Rejected", revision_requested: "Family asked for a change", completed: "Completed" },
  run: {
    title: "Agent steps", live: "Working now", trigger: "Trigger", decision: "Decision", empty: "The agent has not run for this skill yet.", history: "Earlier runs",
    triggers: { observation: "New observation", teacher_request: "Teacher's request", family_answer: "Family's answer", no_reply: "Family did not reply", plan_rejected: "Suggestion rejected", review_due: "Review date reached", trial_ended: "Trial time ended", scheduled: "Scheduled check" },
    statuses: { running: "Running", question: "Waiting for the family", answered: "Family answered", drafted: "Waiting for approval", no_action: "No action", handed: "Handed to the teacher", reviewed: "Review done", closed: "Closed", failed: "Stopped" },
    sources: { gemini: "Gemini", mock: "Simulated model", fallback: "Rule-based fallback", rules: "Rules" },
    tools: { read_totals: "Read measurements", load_memory: "Recall memory", calculate_gap: "Calculate the gap", scan_note: "Scan notes", search_knowledge: "Search knowledge", ask_model: "Consult the model", check_output: "Check the suggested text", compare_trial: "Compare the trial", decide: "Decide" },
    total: (ms, calls) => `${(ms / 1000).toFixed(1)} s · ${s(calls, "model call")}`,
    ms: n => (n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${n} ms`), stepText,
  },
  gap: {
    title: "Independent use this week", trialTitle: "Independent use during the trial", none: "Not measured", of: (a, b) => `${a} of ${b}`,
    need: (where, n, d) => `More observations needed from ${where} (at least ${n} opportunities over ${d} days in each place).`, and: " and ",
    equal: "Same level in both places", points: (n, e) => `${n}-point gap, stronger ${at[e]}`,
    forecast: list => `Estimate for next week if conditions stay the same: ${list}.`, twoWeeks: "over two weeks",
  },
  outcome: {
    title: "Trial result", before: "Before the trial", after: "During the trial", period: (a, b) => `Follow-up from ${a} to ${b}`,
    text: (r: OutcomeReason, e: ObservationEnvironment) => {
      const other = e === "home" ? "in class" : "at home";
      return ({
        target_rose: `Independence rose ${at[e]} during the trial. We suggest keeping the change and following up. Other factors may also have contributed.`,
        other_dropped: `Independence dropped in the other place. Review what changed ${other} before any new step.`,
        other_dropped_target_rose: `Independence rose ${at[e]} but dropped in the other place. Review what changed ${other} before any new step.`,
        no_clear_rise: `No clear rise ${at[e]}. Review the plan together and choose another change.`,
      })[r];
    },
  },
  plan: {
    change: "One change", step: "What to do", hypothesis: "What we are testing", review: "Review date", reviewAfter: n => `${n} days after the trial starts`, references: "References (in Arabic)",
    evidence: "Measured", question: "Question to the family", answer: "Answer", noReply: "The family did not reply", familyNote: "Family's note",
    stop: "Stop the trial", confirmStop: "Confirm stop", approve: "Approve and send to family", reject: "Reject", edit: "Edit", start: "Start the trial", save: "Save changes", confirmReject: "Confirm rejection", reason: "Reason", rejectHint: "The agent reads the reason and looks for an alternative.",
    editHint: "Saving returns the plan to draft. Both sides must approve again.", requested: n => `The family asked: ${n ?? "no details"}. Edit the plan, then approve it again.`,
    waitingFamily: "The plan has been sent to the family. The trial cannot start before they agree.",
  },
  teacher: {
    title: "What the agent did today", none: "The agent has not run today. It starts by itself when an observation is saved.", approvals: "Approval inbox", noApprovals: "Nothing is waiting for you.",
    attention: "Needs your attention", students: "Students and skills", open: "Open", runs: "Runs", questions: "Family questions", pending: "Waiting for you", runsList: "Today's runs", noStudents: "Add your students first.",
    agent: "Skill Generalization Agent", waiting: "The question has been sent to the family. The agent continues by itself after they answer.", analyze: "Run the agent now", reviewed: "I reviewed the note, continue", working: "The agent is working…",
    idle: "The agent runs by itself after every observation.", stopped: "The agent stopped before it finished. Nothing you recorded was lost.", handed: hands, waits,
    demo: "Demo mode", scan: "Run the scheduled check", scanHint: "It runs by itself once a day, with no page open.", scanned: (n, ran) => `${s(n, "skill")} checked, the agent ran for ${ran}.`,
    due: { family_answer: "An answer is waiting", no_reply: "No reply from the family for three days", review_due: "Review date reached", trial_ended: "Trial time ended" }, dueNote: d => `${d}. The next scheduled check will handle it.`, silence: "Three days without a reply",
    advance: "Demo mode · move time ahead", improved: "Next week: home improves", dropped: "Next week: school drops",
    link: "Skill Generalization Agent", linkHint: "Runs and approvals", record: "Record today's observation",
  },
  family: {
    title: "A skill we follow together", hello: n => `Hello ${n}`, question: "One question for you", note: "Anything you want to add", noteHint: "The teacher and the agent will read it.", thanks: "Thank you. The teacher has your answer. The next step will appear here.",
    yourAnswer: "Your answer", plan: "A small trial for this week", accept: "We agree to the trial", revise: "Ask for a change", reject: "We do not agree", reviseLabel: "What would you like to change?", send: "Send request", confirmReject: "Confirm",
    statuses: { teacher_approved: "Waiting for your approval", family_accepted: "You agreed · waiting for the teacher to start", active: "Trial running", revision_requested: "Your request was sent to the teacher" },
    none: "There is no skill to follow right now.", link: "A skill we follow together", linkQuestion: "The teacher has one question for you", linkPlan: "A plan is waiting for your approval", linkOpen: "Record an observation and follow progress", children: "Choose a child",
  },
  observe: {
    last: d => `Your last observation · ${d}`, context: "Activity", contextHint: "Example: playing with blocks", note: "Private note for yourself (optional)", save: "Save observation", saving: "Saving…",
    prompt: "Type of prompt", notFailure: "This does not count as a failure.", homeTitle: "Was there a chance to use the skill today?", schoolTitle: "Today's observation",
    homeHint: "Add each moment as it happened. Never delay help in order to record.", invalid: "Enter whole numbers with at least one opportunity. Independent plus prompted cannot exceed opportunities.",
    summary: (o, i, p) => `Opportunities ${o} · independent ${i} · prompted ${p} · skill not used ${o - i - p}`, remove: (n, a) => `Remove moment ${n}: ${a}`,
    statuses: { observed: "There were opportunities", no_opportunity: "No opportunity", unobserved: "Could not observe" },
    prompts: { verbal: "Verbal reminder", gesture: "Gesture from a person", model: "Showing an example", other: "Other" },
    counts: { opportunities: "Opportunities", independent: "Independent", prompted: "Prompted" }, attempts: { independent: "Used it alone", prompted: "Used it after a prompt", none: "Did not use it" },
  },
  messages: {
    saved: "Observation saved.", off: "This feature is not available.", failed: "Could not save. Your input is kept, please try again.", stale: "This changed since you opened the page. Check the current version.",
    limited: "Too many requests in one minute. Wait a moment and try again.", invalid: "Check your input.", conflict: "An earlier request was saved with different data. Review before saving a new one.", network: "Connection failed. Your input is kept, please try again.",
    scanFailed: "The check could not run. Please try again.", agentIdle: "Your entry was saved, but the agent did not start. Please try again.", slow: "This is taking longer than usual. Wait a moment or try again.", offline: "Live updates stopped. Try again to see the latest state.",
  },
  loadError: "Could not load the data.", pageError: "Something went wrong while opening the page.", retry: "Try again",
};
