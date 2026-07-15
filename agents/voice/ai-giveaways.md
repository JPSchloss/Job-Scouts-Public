# AI Giveaways — Banned-List Reference

Purpose: a curated catalog of the words, phrases, punctuation, structural habits, and tonal
tells that make writing read as AI/ChatGPT-generated. It exists to help the Voice Guardian strip
these tells from personal job-search messages (cover letters, cold outreach to
recruiters/founders, professional emails) so they read as genuinely human. A recruiter who
senses a bot wrote the message rejects fast, so entries are clustered for easy pruning and
flagged by confidence. **Nothing here is a rule — these are patterns. Strip on density and
context, not on single hits** (see False-positive cautions).

> Built from an extensive, cited search (PLAN.md build step 19) across Wikipedia's crowd
> catalog, a peer-reviewed PubMed vocabulary study, a 1M+-email ZeroBounce study, recruiter/
> hiring commentary, and copywriting/editing analyses. Refresh over time — the tells drift.

Confidence key: **[strong]** = data-backed and widely corroborated · **[med]** = repeatedly
cited by practitioners · **[weak/debated]** = commonly claimed but poor or contested evidence.

---

## 1. Phrases

**Didactic / hedging filler openers** *(early-ChatGPT tics; they narrate instead of saying something) [strong]*
- "It's important to note (that)…" / "It's worth noting that…" / "It should be emphasized…" / "One must understand…"
- "Based on the information provided…" / "Remember that…" / "As previously mentioned…"
- "It is worth mentioning…" / "Keep in mind that…"

**Meta-commentary about the text itself** *(self-narration of structure — humans just write the content) [strong]*
- "In this article/letter we will explore…" / "In this section…" / "Let's dive into…" / "In conclusion…"

**Cover-letter opener clichés** *(recruiters report reading the identical letter repeatedly) [med]*
- "I am writing to express my (strong) interest in…"
- "I came across your profile/company and…" / "I was excited to see the opening for…"
- "I believe I would be a great fit…" / "I am confident that my skills…"

**Cold-email / outreach clichés** *(pattern-matched and deleted before the second sentence; ZeroBounce study of 1M+ work emails ranks these top) [strong]*
- "I hope this email/message finds you well" — linguist Naomi Baron: "the cockroach of email openers — indestructible, omnipresent, and curiously devoid of personality."
- "Just reaching out…" / "Circling back…" / "Following up…" / "Checking in…" (ZeroBounce top three)
- "Touch base," "hop on a call," "bandwidth," "low-hanging fruit," "please advise"

**Corporate "elevate the mission" phrases** *(inflated significance where a plain sentence belongs) [med]*
- "A testament to…" / "Navigating the (complex) landscape of…" / "The transformative power of…"
- "Play(s) a pivotal role in…" / "Underscore(s) the importance of…" / "In today's fast-paced world…"
- "At the intersection of…" / "Passionate about driving impact…"

**Contrast-reframe / "not just X" formulas** *(manufacture depth where none exists) [strong]*
- "It's not just X, it's Y." / "Not only… but also…" / "This isn't about X — it's about Y."
- "X isn't just a Y; it's a Z."

**"From X to Y" comprehensiveness formula** *(artificial signal of covering everything) [med]*
- "From startups to enterprises…" / "From concept to launch…"

**Dead giveaways (raw model artifacts)** *(if present, near-certain) [strong]*
- "As a large/an AI language model…" / "As of my last knowledge update / training data…" / "I don't have access to…" / "I cannot provide…" / "Certainly! Here is/are…"

---

## 2. Vocabulary

These are the highest-frequency "AI accent" words. **[strong]** as a *cluster/density* signal;
any single word is **[weak]** in isolation (see cautions). The strongest data point: an analysis
of 15M+ PubMed abstracts found a post-2022 surge in stylistic words, with **"delve" showing the
largest jump**, alongside "underscore," "meticulous," "boast," "showcase," "surpass,"
"intricate," "tapestry," "commendable."

**Verbs** *(abstract, Latinate, "consultant-speak")*
- delve / delve into, leverage, utilize, harness, streamline, underscore, embark, empower, facilitate, optimize, elevate, unlock, showcase, foster, garner, bolster, spearhead, commence, cultivate, navigate

**Adjectives** *(inflated / brochure-grade)*
- pivotal, robust, seamless, innovative, cutting-edge, groundbreaking, transformative, comprehensive, multifaceted, meticulous, intricate, vibrant, vital, exemplary, nuanced, ever-evolving, commendable, unparalleled, dynamic, results-driven, detail-oriented

**Nouns** *(filler abstractions)*
- landscape, realm, tapestry, testament, synergy, underpinnings, ecosystem, journey, framework, paradigm, beacon, cornerstone, interplay, nexus

**Recruiter-specific pet peeves** *(named directly by hiring pros)*
- "deep" understanding / "deep dive," "passionate," "strong communication skills," "proven ability to…," "proven track record"

**Transition words used at 3–5× the human rate** *(over-glued logic) [strong]*
- furthermore, moreover, additionally, consequently, thus, accordingly, subsequently, nonetheless, notably, importantly, arguably

**Latinate-over-Anglo-Saxon bias** *(AI prefers the longer word) [med]*
- "utilize" (use), "commence" (start), "facilitate" (help), "endeavor" (try), "additional" (more), "numerous" (many)

---

## 3. Punctuation & Rhythm

- **Em dash overuse — [weak/debated but famous].** The most-cited "tell," and the most contested. Claims: ChatGPT used em dashes at ~2–3× the human rate. BUT Grammar Girl (Mignon Fogarty) argues it is *not* reliable — many humans and Word's autocorrect produce them; it only signals AI "when it shows up in the writing of people who wouldn't normally use it." Treat as a soft signal, **not** a strip-on-sight rule.
- **Curly "smart" quotes and apostrophes (" " ' ) in plain-text contexts** *(pasted-from-model artifact) [med]*.
- **Metronome sentence length** *(every sentence ~15–20 words, no short punchy fragments, no long runs) [med]* — human writing varies rhythm.
- **"Short. Punchy. One-line paragraphs." for drama** *(newer LLM/LinkedIn-influencer cadence) [med]* — e.g. "And honestly? That's rare." / "Here's the kicker."
- **Excessive bold, emoji-as-bullets, and title-case headings in short messages** *(listicle formatting bleeding into prose) [med]* — a cold email should not look like a slide.
- **Suspiciously flawless mechanics** *(no typos, no fragments) [weak]* — an *absence* signal; contested.

---

## 4. Structure

- **Rule of three everywhere** *(triads in nearly every sentence: "speed, accuracy, and reliability") [strong]* — fine sparingly; a tell when relentless.
- **Excessive parallelism / symmetrical lists** *(every bullet identical length and shape) [med]* — human lists are lumpy.
- **"-ing" participle openers** *("Offering…," "Leveraging…," "Ensuring…") at 2–5× the human rate [med]* — often tacked-on hollow commentary ("…, highlighting my commitment to excellence").
- **Rigid topic-sentence → support → summary paragraph, every time [med]**.
- **The "Despite its challenges…" / balanced wrap-up [med]** — both-sides non-conclusion (RLHF politeness).
- **Restating without adding (the "treadmill")** *(400 words of paraphrase per 100 words of substance) [med]*.
- **Elegant variation / no repeated key noun** *(synonym-swapping to avoid repetition) [med]*.
- **Neat closing that restates the opening** *("In summary, I'd bring passion and dedication…") [med]*.

---

## 5. Tone / Behavior

- **Generic, says-nothing content** *(the core rejection trigger — recruiters reject "generic content that says nothing specific") [strong]*. No company-specific detail, no concrete anecdote, could be sent to any employer.
- **Relentless positivity / motivational-poster tone** *("every challenge is an opportunity") [med]* — RLHF over-optimism, no authentic tension.
- **No personal stakes / no "skin in the game"** *(no specific "I shipped X," "I lost $4k learning Y") [med]*.
- **Ghost citations / vague authority** *("studies show…," "experts agree…" with no names) [med]*.
- **Over-explaining the obvious** *(defining terms the recruiter already knows) [med]*.
- **Bland over-formality + repetitive multi-syllabic jargon** *(named directly by a recruiter) [med]*.
- **Anthropomorphizing abstractions** *("the data tells a story," "the market demands") [weak]*.
- **Flat text with no subtext, humor, or voice** *[weak]* — hard to operationalize; a human-review flag, not an auto-strip.

---

## Highest-signal for outreach (the ~12 most damning in a cover letter or cold email)

Prioritize stripping these — both common in AI drafts and specifically corrosive to a
recruiter/founder reader:

1. "I hope this email/message finds you well" — the "cockroach" opener. [strong]
2. "Just reaching out / circling back / following up / checking in." [strong]
3. "I am writing to express my (strong) interest in…" [med]
4. "It's important to note…" / "It's worth noting…" [strong]
5. "delve / delve into," "leverage," "utilize," "spearhead," "harness." [strong as cluster]
6. "passionate," "results-driven," "proven track record," "strong communication skills," "detail-oriented." [med]
7. "deep understanding / deep dive." [med — named recruiter pet peeve]
8. Contrast-reframe: "It's not just X, it's Y" / "Not only… but also…" [strong]
9. Rule-of-three triads stacked in nearly every sentence. [strong]
10. "A testament to… / navigating the landscape of… / the transformative power of…" [med]
11. Generic, company-blind content with zero specific detail (the #1 actual rejection trigger). [strong]
12. Neat both-sides / "Despite challenges…" wrap-up and a summary that restates the opener. [med]

*(Weaker but worth a soft flag: em-dash density, curly quotes in plain emails, "in today's fast-paced world," "-ing" openers.)*

---

## False-positive cautions (do NOT blindly strip)

Over-stripping is its own failure mode — it flattens good human writing, and LLMs learned these
patterns *from* humans. Guard rails:

- **The em dash is not proof of AI.** Grammar Girl calls the theory unreliable; Word autocorrects to em dashes; many strong writers love them. Reduce density if excessive; do not eradicate.
- **Single "banned" words are legitimate in context.** "Leverage" in finance; "robust" in engineering; "landscape" literally or in market analysis; "delve" is a real word. The signal is *density and out-of-placeness* — strip when several co-occur, not on first hit.
- **Rule of three, parallelism, and "not X but Y" are taught rhetorical tools.** Used sparingly they read as skilled. Thin them, don't ban them.
- **Clean grammar and no typos are not evidence of AI.** Never inject errors to "sound human."
- **Some clichés are load-bearing courtesy.** A brief warm greeting or "Thanks for your time" is fine — the problem is the *empty, universal* opener, not politeness.
- **Transitions in moderation are correct.** The tell is stacking "Furthermore… Moreover… Additionally…" back to back.
- **Domain terms of art.** "Framework," "pipeline," "ecosystem," "synergy" may be the correct word in a technical role — check the target job before stripping.
- **Confidence decays over time.** Lean on the timeless tells (genericness, no specifics, no personal stakes) over the fashion-driven ones (specific vocabulary, em dashes).

---

## Notes on evidence strength

- **Best-evidenced:** the vocabulary surge (peer-reviewed PubMed corpus study on "delve"/"underscore"/"meticulous"; Nature/arXiv corroboration) and the email-cliché ranking (ZeroBounce, 1M+ work emails). The genericness/"says nothing" trigger is the most consistently cited by actual recruiters.
- **Practitioner-corroborated but not quantified:** rule-of-three, "-ing" openers, transition-word density, contrast-reframe, motivational tone.
- **Debated / weak:** em dashes (actively disputed), curly quotes, "flawless grammar," "flat/no subtext" — real-ish tendencies but high false-positive risk; use for human review, not automatic stripping.

### Key sources
- [Wikipedia: Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) — the most comprehensive catalog.
- [Delving Into PubMed Records (Perspectives on Medical Education / PMC)](https://pmc.ncbi.nlm.nih.gov/articles/PMC12679996/) — data on "delve" and the vocabulary surge.
- [ChatGPT is changing the way we write — The Conversation](https://theconversation.com/chatgpt-is-changing-the-way-we-write-heres-how-and-why-its-a-problem-239601)
- [ZeroBounce study: "Reaching out" tops overused email buzzwords (PR Newswire)](https://www.prnewswire.com/in/news-releases/study-reaching-out-tops-the-list-of-most-overused-email-buzzwords-302663863.html)
- [Using AI to Write a Cover Letter — Forbes/Grace Foster](https://www.forbes.com/sites/gracefoster/2025/10/31/using-ai-to-write-a-cover-letter-make-sure-it-sounds-like-you/)
- [Signs of AI Writing: 27 Red Flags — vrid.ai](https://vrid.ai/blog/signs-of-ai-writing)
- [Most Overused ChatGPT Words — plusai](https://plusai.com/blog/the-most-overused-chatgpt-words/) · [Walter Writes AI](https://walterwrites.ai/most-common-chatgpt-words-to-avoid/)
- [Are em dashes really a telltale sign? — nightwater.email (Grammar Girl)](https://www.nightwater.email/em-dash-ai/)
- [Can companies tell if you use AI? — Fashion Journal recruiter interview](https://fashionjournal.com.au/life/ai-recruiter-applications/)
- [HN thread on LLM-style text](https://news.ycombinator.com/item?id=44807105) · [Proton on "I hope this finds you well"](https://proton.me/blog/i-hope-this-email-finds-you-well)
