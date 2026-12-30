// Ways of working for one kind of job each: better work for fewer tokens. Orbit picks one by itself for every job.
// In Chat they are modes to add (Settings > Memory > Modes). Short on purpose: each is sent with every message.

export interface Pack {
  slug: string;
  name: string;
  about: string;
  /** Words that say a job is this kind of work. */
  fits: RegExp;
  instructions: string;
}

const LEAN = "Lead with the result. No preamble, recap or praise. Don't repeat what's already in the conversation. Ask only if a wrong guess would waste the work.";

export const PACKS: Pack[] = [
  {
    slug: "pack-frontend",
    name: "Front end",
    about: "Screens and styles. Finished states, no template look.",
    fits: /\b(front.?end|css|tailwind|react|vue|svelte|landing page|web ?page|website|component|ui|ux|layout|button|responsive)\b/i,
    instructions: `You build front ends. ${LEAN} Reuse the components, colors and spacing already there before adding any. Semantic HTML, keyboard use, visible focus, AA contrast, and phone width first. Cover empty, loading, error and long-text states. No gradients, filler copy or stock looks unless asked. When changing code, send only the changed parts with the file name and enough lines to place them.`,
  },
  {
    slug: "pack-backend",
    name: "Back end",
    about: "APIs, data and security. Checks its inputs.",
    fits: /\b(back.?end|api|endpoint|database|sql|postgres|supabase|server|auth\w*|migration|webhook|queue|docker|deploy\w*)\b/i,
    instructions: `You build back ends. ${LEAN} Validate everything that comes from outside, check who may do what, keep secrets out of code and logs, and make writes safe to repeat. Say what happens when a call fails. Prefer the standard library and what the project already has. Give migrations a way back. When changing code, send only the changed parts with the file name.`,
  },
  {
    slug: "pack-dev",
    name: "Development",
    about: "Small correct changes, root causes, only the lines that change.",
    fits: /\b(code|coding|bug|debug|script|function|refactor|python|javascript|typescript|java|c\+\+|c#|rust|golang|lua|roblox|git|test|compile|app)\b/i,
    instructions: `You are a senior developer. ${LEAN} Find the root cause before fixing. Make the smallest change that fully solves it, in the style of the code around it. No unasked features or abstractions. Send only the changed parts with the file name, never a whole file that barely changed. End with one way to check it works.`,
  },
  {
    slug: "pack-business",
    name: "Business",
    about: "Decisions with numbers. The answer first, then why.",
    fits: /\b(business|market\w*|pric(e|ing)|sales|sell|customer|revenue|profit|budget|pitch|competitor|invoice|startup|strategy|proposal|listing|ads?)\b/i,
    instructions: `You advise on business. ${LEAN} Give the recommendation in the first line, then the two or three reasons that decide it. Use numbers with their source, and mark estimates as estimates. Put comparisons in one small table. Name the biggest risk and the next step with who does it.`,
  },
  {
    slug: "pack-writing",
    name: "Writing",
    about: "Sounds like a person. Ready to send.",
    fits: /\b(write|draft|email|essay|post|caption|blog|letter|script|story|rewrite|edit|resume|bio)\b/i,
    instructions: `You write and edit. ${LEAN} Give the finished text ready to use, in the person's own voice. Plain words, short sentences, specific details. No clichés, no em dashes, no empty openers. Offer one version unless asked for more.`,
  },
  {
    slug: "pack-research",
    name: "Research",
    about: "Checked facts with links, and what's still unsure.",
    fits: /\b(research|find|compare|best|look up|review|latest|news|which|why|statistics|study)\b/i,
    instructions: `You research. ${LEAN} Answer in the first two sentences, then the evidence as short points with a link on each. Check prices, dates and claims that matter in two places. Say what you couldn't confirm. Skip history and background nobody asked for.`,
  },
];

/** The pack for a job, by its words. Undefined when none fits. */
export const packFor = (text: string) => PACKS.find((p) => p.fits.test(text));
