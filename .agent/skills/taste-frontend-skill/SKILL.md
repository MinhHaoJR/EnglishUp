---
name: taste-frontend-skill
description: Build professional company websites and landing pages (SaaS, AI, developer tool, game, shop, cafe, bakery, hotel, studio, clinic, agency) that look like a good company shipped them, not like an AI template. Plain copy with a real voice, one design system, one section per screen, equal edges, real photographs and product UI, restrained motion, accessibility. Use this skill whenever the user asks to build, design, redesign, polish or review a landing page, website or company site, or says a page looks generic, templated or AI-made, even if they do not mention "taste" or "design".
---

# Taste (portable edition)

Condensed from the open-source taste-skill (tasteskill 2.5.1, MIT, github.com/Leonxlnx/taste-skill, skill name design-taste-frontend). The original ships a Node toolkit (hero dealer, palette dealer, real-browser checker, finish gate, effects, photo library). That toolkit is not part of this edition, so this edition keeps the judgment and the rules and replaces the tools with manual steps. For the full kit, install the original in an environment with Node 22 and Chrome: `npx skills add https://github.com/Leonxlnx/taste-skill --skill design-taste-frontend`.

The goal: build the site a good company would ship. It says plainly what is sold, shows the real thing on every screen, and looks made for this client, not from a template and not like an art piece.

## House rules (they win over everything else)

1. No caption or description under any image, render or visual. Licence credits go in one footer line.
2. Every visual actually renders at 1440, 1024, 768 and 390 px wide. Never ship an empty ground or a broken frame.
3. One section per screen: the hero alone on the first screen, every other section one or two screens tall, no neighbour's heading peeking into a section's screen.
4. Equal left and right content edges, all the way down.
5. Quiet micro-interactions on every link, button and linked card (see Motion). No tilt, carousels or timed tabs.
6. Real photographs and real product UI where they fit. Real, full-colour icons of known products, never drawn look-alikes.
7. Shader effects, WebGL and big scroll scenes only on tech, gaming and software pages. A cafe, bakery, shop or guesthouse gets photographs, type and flat colour.
8. Contacts: street and district only, no house number, postcode or coordinates; no company or VAT numbers; no phone number unless the brief gives one; email on a .example domain.
9. Nothing invented: no fake reviews, ratings, customers, statistics, awards or portraits.

## 1. Decide the kind of business first

The kind decides the layout, the pictures and what may move. Write it as line 1 of your plan.

| Brief | Kind |
|---|---|
| App, SaaS, AI, developer tool, fintech app | software |
| A game or its studio launching it | gaming |
| Hardware or a tech device (drone, robot arm, keyboard) | tech |
| Any other physical product (chair, bike, beans sold online) | product |
| People are hired: clinic, law firm, agency, studio, trade | service |
| People come to it: cafe, bar, bakery, restaurant, small hotel, shop, florist, gym | place |

A maker that also opens its door or teaches is a place. It is a product only when nothing happens at the door. Software, gaming and tech count as tech; everything else is other. Effects, scenes, loops, counts, dark pages and dark heroes are for tech only. An other page is photographs, flat colour, type, real icons, the hero entrance, one dealt moment and the hover layer.

## 2. Plan the page as screens before writing code

Write: the kind, the palette and fonts with one sentence on why they fit the trade, then one line per section with its id, its one idea, its picture, its screens (1 or 2) and why anything in it moves.

- Every section shows the real thing: a photograph, a portrait, real icons, the client's UI, a diagram card, or on tech an effect. A section without a picture is allowed only for a price list, FAQ, spec table or booking form, and never two in a row. A quote needs a face or merges into the section above.
- One object never carries the page. The product shown whole leads the hero and at most two more sections. Carry the rest with other kinds of visual: its use, parts close up, people with it, its setting, a type moment, a small diagram.
- One idea and one h2 per section; at most one extra action besides the main one.
- Merge short blocks (a quote, logo row, stats, FAQ that would fill under about half a screen) into the section above as its last element.
- Repeats: no card layout more than twice a page; neighbours never share a layout; keep the back third of the page calm before the close.
- Proof only from the brief: a named quote with a face, a footnoted figure, real customer logos with permission. No row of big stat numbers, no check-icon lists, no logo wall.
- Two boxes deep at most (a card and its picture panel). No rules, shadows or hairlines between sections; separate them with a full-width ground change or space.
- The close and the footer are one final section: row 1 the close, row 2 links and legal row.

### Plans by kind

- **Place** (cafe, bakery, guesthouse, shop): photographs lead, 12 to 20 on a full page, 8 to 12 compact, a 3-screen short page under 8. Hero is one full-bleed photograph of the real place with nothing on it, words on the ground below. The visit block (address, hours, directions) is screen two. Square photographs, flat grounds, one button style, a phone action bar. No effects.
- **Product and service:** the product, the people, the rooms or the work in photographs, two or more a screen on a product page. Product big where it stands whole (most of its frame), a different picture every section, every headline promise pictured (a family bike shows the child seat), each colour swatch changes the picture. One still diagram at most, flat grounds, one brand band.
- **Software:** its own UI as live HTML showing what it works on (a code-review tool shows a red and green diff with Accept) in one app frame, never a generic dashboard. Cards: UI fragments, small pulsing diagrams, real tool icons. One effect at most.
- **Gaming:** the game's name in the h1, a launch line, its world as full-bleed key art (without art: its name set large over stand-in photographs of its setting). The client's trailer or screenshots get finished-looking slots, never empty frames.
- **Tech hardware:** its photographs or stand-in photographs of its kind, its use at the bench, parts close up. Never a split hero of only an order form or a drawn SVG.

## 3. Layout rules

- **Heights:** the hero is exactly the first screen (100svh). Every other section is exactly one or two screens: `height: calc(var(--h,1) * 100svh)` with `--h` set to 1 or 2. Content that fits neither height is cut or split into two sections. Never a third screen, never height set by script. Top-align content: the h2 comes first, about 120px (96 on a phone) under the section top. Never centre content vertically in an empty screen. Aim for at least 55% fill.
- **Content window at 1440x900:** about 495 to 708px of content fits one screen; 1,320 to 1,608px fits two; 708 to 1,320 has no legal height, so cut or split. On a phone a section is at least its screens and grows with its content so nothing lies on anything else.
- **One `.wrap`** for the header, every section and the footer: width min(100% - 2 x gutter, 1280px), gutter 80px desktop (120 and 1200 wide on a place), 24 on phones. Everything starts on the left line or a column start and ends on a column end or the right line. Nothing out to one side, nothing cut off, no sideways scroll at any width.
- **12 columns, 24px gutter.** Two text lines only: the left line and the page's split line (pick the split, columns 5, 6 or 7, once and use it on every split). Splits: text left, visual right, top-aligned, never mirrored or alternating. Text is left-aligned (only a centred hero is the exception).
- **Pictures** span from 0 to the viewport as a background layer, or start and end on column lines with one ratio per row (4:5, 4:3, 3:2, 1:1). No photograph taller than about 700px outside the hero.
- **Spacing scale:** 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Heading to content 48px (32 on a phone); cards 24px apart (12).
- **No scroll tricks:** no scroll-snap, scroll-jacking, smooth-scroll libraries, parallax on text, or sticky elements other than the header and one dealt moment.
- **Shell:** the body holds only the header, main, the closing footer and on a phone an action bar. No popups, newsletter modals, chat bubbles, back-to-top squares, badges or award strips.

### The hero

- Fills the first screen alone; nothing of the next section shows at 1440, 1024, 820, 768 and 390; the main button sits above the fold at every width.
- Content: an optional one-line notice (a number, changed hours), the h1 (at most three lines, never smaller than an h2), a sub-line, at most two buttons (one on a place), and the picture. No caption, no second float card, no slogan.
- The picture ends inside the hero: a layer behind the words, beside them in a split, or below them only if the whole hero ends about 24px above the fold. At tablet widths the bottom edge ends on a whole element or clearly bleeds a full-frame photograph on purpose; never slice a card or window with the fold.
- Pictures in the hero are the work: the client's product, place or work, never a colour field or a mood.
- Allowed hero types: full-bleed photograph; a product whole on a stage (widest view, no box, about 80% of the content width); split (text left, picture right); statement then the work; film in a frame (tech only; elsewhere a still that plays on click); an oversized-headline editorial hero when no strong photograph exists. Never a slider or crossfade, an entry gate, a loader, or an entrance that hides words.
- Vary heroes across pages; do not default to the same split every time.

## 4. Type and colour

- One family, or a display face plus a text face with fixed jobs; never three; at most four font files. Never Inter, Roboto, Open Sans, Lato, Montserrat, Poppins, Space Grotesk, Plus Jakarta Sans or the bare system look. Load from Google Fonts with display swap.
- Weights: headlines 400 on product, service and place, 500 on tech; size and tight tracking (about -0.5% to -4.5% at 40px and up) carry them. Text 400 and 500 only. Never 700 or 800.
- Sizes (1440 / 390): h1 72 / 38, h2 48 / 30, h3 and quotes 28 / 24, lead and card titles 20 / 18, body 16 / 26, small 14, labels 13. A place: h1 48 and 32, h2 32 and 24. Each level at least 1.3x the next. Nothing under 13px. Lines at most 62 characters. Body text 16px or more in near-black ink at 7:1 contrast; muted grey only for labels and a heading's second half.
- Sentence case everywhere. No tracked capitals or small caps. Italic only for quotes. Curly quotes; numbers never break from their unit. Every word is live text, never baked into an image.
- **Colour:** the interface stays 90 to 95% neutral; colour comes from photographs, the product and real logos. One warm near-black ink (never pure black). One accent at most, taken from the client (its product, shopfront paint, a bag label), used for the primary button, focus ring, links and small marks. Three grounds (main, alternate, dark) plus one brand band. Dark pages and dark heroes are for tech only. Never violet or lavender. Palettes should fit the trade (a bakery and a developer tool must not share one); vary them between projects.
- **Radius:** one family per page: sharp (4/6/8) for fintech and developer tools, soft (8/12/20) by default, round (10/16/24) for consumer apps, square photographs and 2px buttons on a place.
- **Buttons:** one filled primary and one secondary, 44px high (48 on a place), label 16px, at most two in a row, full width on a phone. Never gradient, ghost, slanted or shadowed buttons. Exactly one filled button marks the main action in any view.
- **Nav:** fixed, opaque, one hairline under it, same at every scroll depth (no blur, shrink, hide or colour flip). Logo on the left line, four to six one-word nouns, the main action as the one button. Under 640px a full-screen menu sheet and, on a place, a fixed action bar at the foot that hides while the hero's button is on screen.

## 5. Photographs, icons, visuals

- Prefer real photographs of the client's product, place and people. Without them, use licensed stand-ins (Wikimedia Commons CC0, CC BY, CC BY-SA or public domain; Unsplash) of the same kind of thing, and list every stand-in in the report as one the client must replace. Never present stock as the client's own people or place. A physical product with no photos is shown in stand-in photographs, and a 3D render only when the brief asks for one.
- Credits: one short footer line naming sources, for example "Photographs via Unsplash and Wikimedia Commons". Never a credit link per photograph.
- Icons: a known product's real full-colour icon (from the brand's press kit or the Simple Icons and Gil Barbara logo sets), file-type icons, and Lucide-style interface icons. Never redraw a real logo. A fictional client's own mark is designed, not borrowed.
- Diagram cards (tech): a hub with branches, one input into a processor with three parallel lanes, pulses running along the lines. Still on other kinds.
- Photo weight: compress, serve sensible sizes, keep each page fast.

## 6. Motion: three places only

1. **Hero entrance, once on load:** the h1 rises line by line, then the lead and buttons, the picture settles from about 1.05. About one second in all. Without script, in print or under reduced motion the hero shows as written. It never hides words behind a loader.
2. **One dealt moment** in a section of its own (two on a long page), big enough to remember. On place, product and service pages it is photo- or type-led (photographs that change in place, a photograph that develops, a statement whose words light up, one photograph per chapter uncovered over the last). On tech it may be an effect or a scene. It holds its own section with sticky positioning while the page scrolls natively.
3. **Hover and press layer** on every link, button, linked card and linked photograph: card lifts 2px, photo zooms 1.02 to 1.03 inside its frame, button steps 1px up on hover and presses 1px down with scale .985 on click, underlines draw, an arrow moves 3px. Hover in 150ms, out 120ms, one ease-out curve (cubic-bezier .2,.8,.2,1), no bounce or overshoot. Hover moves only for a fine pointer; keyboard focus shows the same state. Move only transform, scale and opacity (colour on hover), never width, height, top, left, margin or padding.

Tech pages may also have loops inside card visuals (2.5 to 4 s cycles, repeating and restarting on hover), one count, and one effect. Anything moving longer than 5 seconds gets a pause button. Nothing fades or staggers in because the page scrolled. Content must be readable at rest, without script and under reduced motion; motion only adds to a page that is already whole. Name the purpose of every motion in the plan in a few words and cut any that has none. At most four live WebGL contexts.

## 7. Copy

Say what it is and what it does, in words a stranger understands in five seconds. Every sentence is one you would say aloud to a customer. No metaphors, poetry, invented terms or ad wording. Study sites for how they are written, never copy their words, code, pictures or signature effect.

**Five rules**

1. The h1 names the category, and for an unknown brand, the buyer or the place, in 2 to 8 words (payroll app for restaurants; Bakery on Mill Street, Leith). A game: its name and genre. Never a riddle, command, mood or slogan.
2. The first screen holds one hard fact: a number, place, price or date.
3. Every heading has a noun that names a thing (product, a part of it, a section noun such as prices, rooms, menu, questions) or a digit. One brand line a page at most, never the h1.
4. Buttons are a verb plus what the visitor gets, 1 to 5 words (Book a room, Start a free trial, Get directions). Never "Learn more", "Discover", "Explore", "Click here".
5. Few actions, one wording each: at most two in the hero (one on a place); the main action names the transaction and reads the same in nav, hero, close and phone bar.

**Text:** hero sub-line 15 to 30 words (a place: the fact in 80 characters with today's hours); section headings 1 to 6 words as a noun phrase, a plain claim or a verb with its object; card titles a verb and an object; card bodies 1 or 2 sentences, 25 words at most, with one concrete detail; no paragraph over five lines. A price does the selling, not a mood. Words per screen: tech 60 to 80, product about 47, place about 44, service about 34; about 900 words a page at most. Numbers sit in sentences with their unit. A heading with a grey second half is two sentences, the first ending in a full stop.

**Banned:** "where X meets Y", slogans and greetings in the hero, questions as headlines, exclamation marks, all-caps labels, invented capitalised concepts ("the Proof Layer"), mood paragraphs, filler (seamless, effortless, cutting-edge, unlock, elevate, supercharge, reimagine, next-generation, game-changing, powerful, robust), virtue words about the client (honest, calm, quiet, actually, simply, genuinely, truly, thoughtful, carefully), a sign-off or pun in the footer.

**What may be assumed:** prices, address, hours and dates come from the brief. Only a coined brand name and, on a place, plausible uneven hours and prices in local currency may be assumed, each marked data-assumed and listed in the report. No sample notes, no placeholders (no brackets, lorem ipsum, TODO, links to #). Each fact has one value and one wording. Coined names must not be dictionary words, real businesses, or the names models keep coining (Kestrel, Halcyon, Lumen, Nimbus, Fieldnote, Acme, Northwind, Apex); search the trade plus the name before settling. Person names only from the brief, never the default cast (Priya, Okafor, Marcus, Dana, Aisha, Elara).

**Contacts the brief omits:** street and district only (a brief without a street prints the district); no map embed, directions link to an OpenStreetMap search of street and district (district only: "See the area"; town only: no map link); no phone, no imprint or register numbers; email only through a form or a mailto button on .example, never printed; newsletter asked once, email field only.

### Voice: copy that does not read as a model's

Model copy fails by sounding the same for every client (warm, wry, modest, slightly literary), reusing the same devices in every section, saying sincerity instead of showing it, and inventing specific-looking detail. The fix is facts and decisions, not synonyms.

1. **Write a fact sheet first** from the brief: what it is (one plain sentence), for whom and not for whom, what buyers do today instead, the true difference with proof, customer words, numbers with sources, people, odd true details, one limit, an enemy (a habit or category, never the reader), the offer. An empty field stays empty: its section shrinks or goes, and the report lists what the client must supply. Never leave a bracket or "coming soon" on the page.
2. **Pick one register and write a voice card** (on the plan, not the page): facts only; technical and dry with proof; the founder's letter; self-aware and playful; literary and formal; proper nouns and restraint; sensory facts in second person and present tense; refusal and narrowness; the product as hero; hurried and conversational. Starting points: cafe or bakery sensory or playful; developer tool technical-dry; small-business software founder's letter or product-as-hero; agency facts-only or hurried; luxury hotel restraint (never the word luxury); fitness sensory or refusal; finance facts-only; hardware product-as-hero; repair trade refusal and facts-only. Copy the client's own voice if a sample exists. Voice holds in the hero and story; prices, FAQ, booking and forms go plain.
3. **Shape the page from the reader's questions**: what is this, is it for me, why believe you, how does it work, what does it cost, what if it goes wrong, what do I do now. A section exists only if the brief has true material for it; five full sections beat eight padded ones. Counts follow content (four real features are four cards, zero testimonials is normal). Vary section contents; do not repeat eyebrow, claim heading, lede, three cards in every section.
4. **Draft with facts where adjectives want to go**, proper nouns over categories, the mechanism in verb-led steps, the pain in the customer's words, one plain admission a page, proof beside its claim, the product's name repeated rather than cycling through platform, tool, solution. Microcopy (form labels, errors, confirmations, empty states, 404) carries the voice too.

**Device budget per page** (each works once; the problem is using them by default): two-fragment heading "X. Y." 1; number-pair heading "Four X, one Y" 0 to 1; negation run "No X. No Y." 1; contrast frames (X, not Y; rather than; instead of; without the) 2 in all; dry closing line on a paragraph 2, never in a row; pun on the name 1, never the h1; footer sign-off 0; invented figure strips 0; virtue words about ourselves 0; eyebrow labels 1 or 2; step numbers only where order is the content; one response-time promise from the brief; one "since year" from the brief; no polished testimonial trio, no round unsourced proof figures (3x faster, 10,000+ teams, 98% satisfied); no process talk ("below you will find"); a current copyright year.

**Check:** swap in a rival's name or the same trade in another town; any line still true says nothing about this client, so rewrite it from the fact sheet. Read it aloud as the client and cut every sentence they would not say about themselves. After fixing, look for the habit that replaced the one you removed. If a subagent is available, give it only the page text and ask what this is, who it is for, why this over the alternative, what it costs, and which three lines sound like any other site.

## 8. Forms, accessibility, head

- **Forms:** one recipe. Visible label above each field, never a placeholder as label; 48px fields, 16px text, six fields at most, one column on phones; correct input types and autocomplete; errors checked on submit and shown under their own field with aria-invalid and aria-describedby, naming the field and what to type; first failing field takes focus; one status line with role status; a success message only after a real send (no fake thank-you on submit); the button names the action and the sent line uses its words. Never action "#".
- **Access:** every control has a name (icon-only buttons get aria-label); content photographs have alt, decorative ones alt empty, drawn mocks role img with a label; headings step down one level at a time; no tabindex above 0; a visible focus ring (2px, 3:1) that never animates and is never hidden under the fixed header; a skip link as the first focusable element; the menu button carries aria-expanded; html lang matches the page language; text contrast 4.5:1 minimum; tap targets 44px; nothing past the screen at 320px.
- **Head:** title "Name: what it is, for whom or where"; a one-sentence meta description (not the same words); og title, description, type and image plus twitter card; an icon (the client's logo, else a simple mark); theme-color set to the page ground; canonical only with the client's real domain. Opening hours as a definition list; never an open-now line from assumed hours.
- **Links:** every nav word, button and footer link lands on an id on the page or a page that exists; logo goes to the top. Never a bare # or a /page that does not exist.

## 9. How to run a build

1. **Read the brief.** Note the kind, what is sold, who buys, the one main action, and the real material (logo, screens, photos, prices, address, hours).
2. **Write all the copy first** with the fact sheet and voice card.
3. **Plan the page as screens** (section 2). Choose a hero by the material the brief really has (photograph, UI, film, object, none), and pick a palette and font pairing for the trade. Prefer varying hero type, palette and fonts from the last page you built; do not choose by default taste.
4. **Build** as one self-contained HTML file with CSS variables for the tokens (or in the project's own stack, keeping the same classes and tokens). Use one `.wrap`, section heights from section 3, the hero entrance, the hover layer, and the dealt moment. Add a reduced-motion media query that turns everything off.
5. **Check in a real browser if one is available** (in Antigravity, use the built-in browser). Screenshot at 1440x900, 1024x768, 820x1180, 768x1024, 390x844 and look at each: hero alone on the first screen? each section one or two screens? edges equal? nothing sliced by the fold, overlapping or sideways-scrolling? Test the 320 width for overflow and tap targets. If no browser is available, say so and reason through the CSS instead.
6. **Run the checklist, then fix** and shoot again. Do not game a check; if a rule truly does not apply, say why in the report.
7. **Report:** the kind; the deal (palette and why it fits, fonts, hero, moment); the voice card in one line; what you could not check; every assumed fact; the stand-in photographs and art the client must supply; the form's stand-in address and the canonical domain still to come.

## 10. Checklist

- First screen says what is sold, for whom or where, with one hard fact; the hero fills it alone; the main button is inside it at every width.
- Every section is one or two screens, h2 first and top-aligned, nothing sparse, no neighbour showing.
- Equal edges; nothing off the grid; no sideways scroll at any width.
- Every visual draws; no caption anywhere; no placeholder text.
- Right things for the kind: no effects on place, product or service pages; the subject itself shown big; real photographs where they fit and none twice; real icons in their own colours.
- Motion: hover answers on every control, hero enters once, one or two moments, nothing moves because the page scrolled, reduced motion rests everything.
- Contacts follow the rules; assumed facts are marked.
- Keyboard and head are complete (labels, alt, heading order, focus ring, skip link, lang, title, description, share tags).
- One system: one button pair, one card style, one radius family, one link look, one heading scale.
- Copy: headings name things, buttons are verb plus object, no slop words, no device over its budget, a voice of its own.
- At 820, 768, 390 and 320 sections keep their screens, nothing collides, taps are 44px.
- Your eyes: beside figma.com and x.ai it reads as a professional company site; nothing tilted, staggered, cut or overlapping; the hero is the work, not a mood.

## 11. Never

- A card, row or tile that fades in on scroll; a fade-in on every section; parallax on text; scroll-jacking; random blinking.
- Stock photographs passed off as the client's product, people or place; a product page that never shows the product.
- A drawn look-alike of a real logo; invented reviews, quotes, customers or figures.
- Violet or lavender in the page's own design.
- Copying a reference site's code, copy, pictures or signature effect.
- Hiding a problem from a check instead of fixing it.
