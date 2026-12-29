/* ==========================================================================
   ARTHUR.EXE — project dossier content
   --------------------------------------------------------------------------
   Edit the copy and links here. Each card's "Explore" button opens this
   dossier inside the page.

   `links` is optional. Each entry needs a short label and a full https://
   address; the dossier renders a button for every safe link. If `links` is
   omitted, a single "Visit project" button is built from `url` when it is set.

   Factual notes (checked 29 December 2026):
   - AETHER has no public repository or build yet, so only the confirmed
     personal-project description is used.
   - AETRIX copy comes from github.com/AetherRIP/Aetrix_V5.5 and the public
     application at https://aetrix.pages.dev/. Live AI marking is unverified.
   - HORIZON has no public repository or server address to publish; only the
     confirmed community direction is used.
   ========================================================================== */
window.ARTHUR_PROJECTS = {
  aether: {
    title: "AETHER",
    kicker: "Project I · Technology & engineering",
    lede: "A personal technology and engineering project.",
    text: "AETHER is where I keep my technology experiments and engineering work. It is a personal project for trying ideas out, building things properly and keeping track of what I learn along the way. There is no public build or repository yet, so the details are still being written.",
    facts: [
      ["Focus", "Technology & engineering"],
      ["Status", "Personal project · details not published yet"]
    ],
    tags: ["Technology", "Engineering", "Experiments", "Personal development"],
    image: "assets/img/project-aether-800.webp",
    alt: "A luminous lavender spiral galaxy turning in deep space.",
    url: ""
  },

  aetrix: {
    title: "AETRIX",
    kicker: "Project II · AI & education",
    lede: "A pre-release, AI-assisted mathematics marking platform.",
    text: "AETRIX is a pre-release mathematics marking platform for exam papers and mark schemes. A scheme becomes an approved, locked question blueprint, then each script is handled as a tracked job: marks are tied to a criterion, mathematics is checked symbolically where a question allows it, and anything uncertain goes to a person instead of becoming a silent zero. Teacher overrides keep the original mark, the reason and the reviewer in the audit trail. The public application uses a React and TanStack Start front end, with a FastAPI engine and PostgreSQL behind it. Live AI marking is still marked unverified, and no marking-accuracy figure is claimed.",
    facts: [
      ["Status", "Pre-release · live marking unverified"],
      ["Frontend", "aetrix.pages.dev"],
      ["Engine", "FastAPI · PostgreSQL"],
      ["Source", "AetherRIP/Aetrix_V5.5"]
    ],
    tags: ["AI", "Education", "Mathematics", "FastAPI", "React", "Human review"],
    image: "assets/img/project-aetrix-800.webp",
    alt: "A violet-lit computer workspace at night with a monitor showing abstract code and a neural constellation.",
    url: "https://aetrix.pages.dev/",
    links: [
      ["Open AETRIX", "https://aetrix.pages.dev/"],
      ["Source on GitHub", "https://github.com/AetherRIP/Aetrix_V5.5"]
    ]
  },

  horizon: {
    title: "HORIZON",
    kicker: "Project III · Minecraft & community",
    lede: "A Minecraft community and server project.",
    text: "HORIZON is my Minecraft community and server project. The aim is a shared world that stays close to vanilla: a place for building, survival, exploration and events together, with the community mattering more than extra plugins. Server details and availability are not published on this site.",
    facts: [
      ["Status", "Community project"],
      ["Platform", "Minecraft · mostly vanilla"],
      ["Focus", "Building, survival, exploration, shared events"]
    ],
    tags: ["Minecraft", "Community", "Survival", "Building", "Exploration"],
    image: "assets/img/project-horizon-800.webp",
    alt: "A violet city skyline at dusk with a tall spire and reflections on calm water.",
    url: ""
  }
};
