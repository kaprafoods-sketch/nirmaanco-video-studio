// Niche select + question suggestions. Shared by the web UI (step 1) and
// the MCP tools (list_niches / suggest_questions) so both always agree.

export const NICHES: Record<string, string[]> = {
  Science: [
    "Why do many Indian trains have a big X on the last coach?",
    "How does a pressure cooker know when to whistle?",
    "Why do we see lightning before we hear thunder?",
    "Why does the Moon look bigger near the horizon?",
    "Why do we yawn when someone else yawns?",
    "How does a microwave heat food from the inside?",
  ],
  "Tech & AI": [
    "How does ChatGPT actually write an answer?",
    "Why does my phone get slow after two years?",
    "What is the cloud, and where is my photo really stored?",
    "Why do apps ask for so many permissions?",
    "How does face unlock tell you apart from your photo?",
    "What happens when you delete a photo — is it really gone?",
  ],
  "Money & Business": [
    "What is compounding, and why does everyone say start early?",
    "Why do companies give free trials?",
    "Why does the price of gold keep going up and down?",
    "How do credit cards make money if you pay on time?",
    "Why do shops offer discounts during festivals?",
    "What is inflation, in one simple example?",
  ],
  "Health & Body": [
    "Why does cutting an onion make you cry?",
    "Why does exercise make you feel happy?",
    "Why do we get goosebumps when we are scared?",
    "Why do we feel sleepy after eating lunch?",
    "How does your body know when to wake up?",
    "Why does cold water feel colder than cold air?",
  ],
  Space: [
    "Why is the Moon sometimes visible in daytime?",
    "Why do stars twinkle but planets don't?",
    "Why is the sky blue?",
    "Why does the Sun look red at sunset?",
    "How far is the Moon, really?",
    "Why is there no sound in space?",
  ],
};

export const NICHE_NAMES = Object.keys(NICHES);

/** Rotate through a niche's questions — `offset` picks the next batch. */
export function suggestQuestions(niche: string, offset = 0, count = 3): string[] {
  const list = NICHES[niche];
  if (!list) return [];
  const out: string[] = [];
  for (let i = 0; i < count; i++) out.push(list[(offset + i) % list.length]);
  return out;
}
