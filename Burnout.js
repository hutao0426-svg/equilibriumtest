import { initializeWorkplaceAr } from "./workplace-ar.js";

const thoughts = [
  "I used to finish the workday tired. Lately I feel drained before it even starts.",
  "I used to care about this project. Now I just want to get through the day.",
  "Work I used to do confidently now feels out of reach.",
  "The deadlines keep changing, and I don't know which tasks can wait."
];

const questionnaireQuestions = [
  {
    category: "Energy",
    dialogue: thoughts[0],
    question: "Which dimension of burnout is most visible in this thought?",
    options: [
      { text: "Exhaustion", correct: true },
      { text: "Mental distance from work", correct: false },
      { text: "Reduced professional efficacy", correct: false }
    ],
    explanation: "Feeling depleted before the workday begins illustrates the exhaustion dimension."
  },
  {
    category: "Connection to Work",
    dialogue: thoughts[1],
    question: "What change in the avatar's relationship to work is illustrated here?",
    options: [
      { text: "Reduced professional efficacy", correct: false },
      { text: "Mental distance from work", correct: true },
      { text: "Exhaustion", correct: false }
    ],
    explanation: "Feeling detached from work that used to matter illustrates mental distance."
  },
  {
    category: "Sense of Effectiveness",
    dialogue: thoughts[2],
    question: "Which dimension best matches the avatar's sense of no longer being effective?",
    options: [
      { text: "Mental distance from work", correct: false },
      { text: "Exhaustion", correct: false },
      { text: "Reduced professional efficacy", correct: true }
    ],
    explanation: "Feeling less capable at work illustrates reduced professional efficacy."
  }
];

const interactiveResponses = [
  {
    id: "listen-and-validate",
    category: "support",
    title: "Listen and Validate",
    icon: "💚",
    badge: "Support",
    badgeClass: "badge-support",
    styleClass: "style-support",
    userQuote: "That sounds exhausting. What part of work feels hardest right now?",
    avatarReply: "I appreciate you asking. It's hard to talk about how drained I've been.",
    safetyScore: 95,
    pressureScore: 10,
    moodStatus: "Heard",
    impactBody: "Listening gives your colleague room to share what has been building up.",
    lighting: { sky: 0xfef3c7, ground: 0x94a3b8, intensity: 1.25 }
  },
  {
    id: "review-workload",
    category: "action",
    title: "Review the Workload",
    icon: "🌱",
    badge: "Helpful",
    badgeClass: "badge-action",
    styleClass: "style-action",
    userQuote: "Would it help to work out what can wait or be reassigned?",
    avatarReply: "Yes. It would help to have a clear priority and a realistic deadline.",
    safetyScore: 92,
    pressureScore: 14,
    moodStatus: "Supported",
    impactBody: "Revisiting priorities creates a chance to address the workload behind the strain.",
    lighting: { sky: 0xf0fdf4, ground: 0x94a3b8, intensity: 1.25 }
  },
  {
    id: "minimize-the-problem",
    category: "pitfall",
    title: "Minimize the Problem",
    icon: "⚠️",
    badge: "Unhelpful",
    badgeClass: "badge-pitfall",
    styleClass: "style-pitfall",
    userQuote: "Everyone gets tired at work. You'll be fine after the weekend.",
    avatarReply: "I've felt this way for weeks. I guess I shouldn't bring it up again.",
    safetyScore: 23,
    pressureScore: 76,
    moodStatus: "Dismissed",
    impactBody: "Brushing off a pattern of exhaustion can make it harder for someone to raise the issue again.",
    lighting: { sky: 0x94a3b8, ground: 0x475569, intensity: 0.75 }
  },
  {
    id: "add-pressure",
    category: "pitfall",
    title: "Demand More",
    icon: "❄️",
    badge: "Harmful",
    badgeClass: "badge-danger",
    styleClass: "style-danger",
    userQuote: "If you cared about the team, you'd stay late and catch up.",
    avatarReply: "Now I'm worried that asking for help will make me look unreliable.",
    safetyScore: 8,
    pressureScore: 97,
    moodStatus: "Pressured",
    impactBody: "Guilt and longer hours add pressure while leaving the workload problem in place.",
    lighting: { sky: 0x475569, ground: 0x1e293b, intensity: 0.55 }
  }
];

initializeWorkplaceAr({
  name: "Burnout",
  avatarPath: "./assets/models/burnout-avatar.glb",
  thoughts,
  questionnaireQuestions,
  interactiveResponses,
  initialMood: "Drained",
  thoughtMood: "Drained",
  checkHint: "Choose the dimension shown in the avatar's thought.",
  summaryHeading: "Workplace Burnout Signs",
  summaryItems: [
    "Exhaustion from ongoing workplace demands",
    "Mental distance or cynicism about work",
    "A reduced sense of effectiveness at work"
  ],
  labPrompt: "Choose what you'd say to a colleague experiencing burnout:",
  skyColor: 0xfef3c7,
  action: {
    color: 0x34d399,
    skyColor: 0xf0fdf4,
    completedLabel: "Paused ✓",
    dialogue: "That gave me a moment to think about which task I need help with.",
    speaker: "Short Pause",
    mood: "Reflective"
  },
  orbs: {
    items: [
      { pos: [-0.24, 0.18, 0.22], color: 0xfbbf24, label: "Exhaustion", reply: thoughts[0] },
      { pos: [0.24, 0.18, 0.22], color: 0xfb923c, label: "Mental Distance", reply: thoughts[1] },
      { pos: [0, 0.35, 0.18], color: 0xfde68a, label: "Reduced Efficacy", reply: thoughts[2] }
    ],
    hint: "Tap the glowing orbs to hear examples of the three burnout dimensions.",
    completed: "All three dimensions explored. Tap ✨ to reset the orbs.",
    mood: "Reflective",
    tappedLabel: "Explored"
  }
});
